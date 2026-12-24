"""The Agent loop: one Turn of one Agent (CONTEXT.md: Agent loop; ADR-0008, ADR-0010, ADR-0012).

Each Turn is a fresh conversation: the Harness version's system prompt and the Turn message. The
loop calls the Model, runs the Tools it asks for and returns their results, until a legal move is
accepted or a Turn budget limit is reached (a Forfeit). Provider failures are retried inside the
``ModelClient``; one that still fails aborts the Turn without charging the Agent. So does any other
error raised while the Turn is played (a KingsTurn bug, a tool server fault): it is logged and
stored as an ``internal_error`` event on the Turn, keeping the trace up to that point (#54). An
error after the Turn is decided changes nothing but adds its event (#58, #370).
The Turn's rules and the conversation they drive change together, so both stay in this module.

Under the ``text`` Tool-call protocol (#24, ADR-0007) no function definitions are sent: the Tools
are described after the system prompt, generation stops at ``</tool_call>``, and the one block of
each reply is read by the strict parser in ``domain/text_tool_calls.py``. A Malformed block counts
toward the Turn budget like any Malformed tool call; a reply without a finished block is treated
as a ``native`` reply without a tool call (the reminder, nothing counted).

After every model call and tool call the loop hands the Turn as it stands to ``on_progress``, so a
reader can follow the Turn in progress before it ends (#123).
"""

import logging
from collections.abc import Callable

import chess

from kingsturn.application.model_call_recording import ModelCallRecording, record_model_call
from kingsturn.application.ports.model_client import (
    AssistantMessage,
    FinishReason,
    Message,
    ModelCallFailure,
    ModelClient,
    ModelRequest,
    ModelResponse,
    SystemMessage,
    ToolCall,
    ToolResultMessage,
    UserMessage,
)
from kingsturn.application.ports.tools import ToolServer, ToolSession
from kingsturn.application.text_protocol import (
    STOP_SEQUENCES,
    text_system_prompt,
    tool_result_message,
)
from kingsturn.application.tool_call_outcome import (
    AcceptedMove,
    IllegalMoveAttempt,
    MalformedToolCall,
    NoteWritten,
    ToolCallOutcome,
    ValidToolCall,
)
from kingsturn.application.turn_tools import MALFORMED, BoardTurnTools, run_tool_call
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.harness import Agent, ToolCallProtocol, system_prompt_of
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE, PriceTable
from kingsturn.domain.text_tool_calls import (
    MalformedBlock,
    NoToolCall,
    TextToolCall,
    parse_reply,
)
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
    start_turn,
)

logger = logging.getLogger(__name__)

type TurnProgress = Callable[[TurnRecord], None]
"""Told the Turn as it stands after each model call and tool call. Must not raise."""


def _no_progress(turn: TurnRecord) -> None:
    pass


async def play_turn(
    agent: Agent,
    board: chess.Board,
    turn_message: str,
    model_client: ModelClient,
    tool_server: ToolServer,
    price_table: PriceTable = CURRENT_PRICE_TABLE,
    on_progress: TurnProgress = _no_progress,
    note_received: str | None = None,
    seed: int | None = None,
) -> TurnRecord:
    """Play one Turn for ``agent`` in ``board``'s position and return its full record.

    Model calls are priced with ``price_table``; production uses the current table by default.
    ``on_progress`` is told the record after each model call and tool call (#123).
    ``note_received`` is the Note shown in ``turn_message``, recorded on the Turn (#23).
    ``seed`` is the Game's sampling seed, put on every model request (#26).
    """
    record = start_turn(agent, board, turn_message, note_received)
    try:
        async with tool_server.open(
            BoardTurnTools(board, agent.harness.turn_budget.max_note_chars), agent.harness.tools
        ) as session:
            await _Turn(agent, record, session, model_client, price_table, on_progress, seed).run()
    except Exception as error:
        event = InfrastructureEvent.internal_error(error)
        if record.outcome is None:
            logger.exception("Turn %d (%s) aborted by an internal error", record.ply, record.color)
            record.abort(event)
            return record
        # The Turn was already decided (e.g. the tool session failed to close): an accepted move
        # (#58) or a Forfeit (#370) stands, and the failure is only recorded.
        logger.exception(
            "Turn %d (%s) kept its outcome (%s) despite an internal error",
            record.ply,
            record.color,
            record.outcome,
        )
        record.infrastructure_events.append(event)
    return record


class _Turn:
    def __init__(
        self,
        agent: Agent,
        record: TurnRecord,
        session: ToolSession,
        model_client: ModelClient,
        price_table: PriceTable,
        on_progress: TurnProgress,
        seed: int | None,
    ) -> None:
        self._agent = agent
        self._seed = seed
        self._harness = agent.harness
        self._budget = agent.harness.turn_budget
        self._record = record
        self._session = session
        self._model_client = model_client
        self._price_table = price_table
        self._on_progress = on_progress
        self._is_text_protocol = agent.harness.tool_call_protocol is ToolCallProtocol.TEXT
        system_prompt = system_prompt_of(agent.harness)
        if self._is_text_protocol:
            system_prompt = text_system_prompt(system_prompt, session.functions)
        self._messages: list[Message] = [
            SystemMessage(system_prompt),
            UserMessage(record.turn_message),
        ]

    async def run(self) -> None:
        record = self._record
        while record.outcome is None:
            if len(record.model_calls) >= self._budget.max_model_calls:
                self._forfeit(ForfeitReason.MODEL_CALL_LIMIT)
                return
            await self._model_call()

    async def _model_call(self) -> None:
        record = self._record
        sequence = len(record.model_calls) + 1
        request = ModelRequest(
            model=self._agent.model,
            messages=tuple(self._messages),
            functions=() if self._is_text_protocol else self._session.functions,
            temperature=self._harness.temperature,
            reasoning_effort=self._harness.reasoning_effort,
            max_output_tokens=self._budget.max_output_tokens,
            stop=STOP_SEQUENCES if self._is_text_protocol else (),
            seed=self._seed,
        )
        try:
            response = await self._model_client.complete(request)
        except ModelCallFailure as failure:
            self._store(record_model_call(sequence, request.model, failure, self._price_table))
            return
        self._store(record_model_call(sequence, request.model, response, self._price_table))
        if self._is_text_protocol:
            await self._text_reply(response, sequence)
            return
        if response.content or response.tool_calls:
            self._messages.append(response.as_message())
        # An empty reply (e.g. cut off at the output-token limit while reasoning) is not sent back:
        # an assistant message with neither content nor tool calls may be rejected by the Provider,
        # which would abort the Game for a call the Turn budget treats as merely wasted (#55).
        if not response.tool_calls:
            self._messages.append(UserMessage(self._harness.no_tool_call_reminder))
            return
        for call in response.tool_calls:
            await self._tool_call(call, sequence)

    async def _text_reply(self, response: ModelResponse, sequence: int) -> None:
        """Read the one tool call block of a reply under the ``text`` protocol (ADR-0007)."""
        offered = [function.name for function in self._session.functions]
        # Only a reply that stopped (at the stop sequence or naturally) may end inside its block;
        # one cut off for any other reason (token limit, content filter) did not finish it.
        stopped = response.finish_reason == FinishReason.STOP
        parsed = parse_reply(response.content or "", offered, stopped=stopped)
        if isinstance(parsed, NoToolCall):
            # As under ``native``: a wasted model call and the reminder, not a Malformed tool call.
            if parsed.reply:
                self._messages.append(
                    AssistantMessage(parsed.reply, reasoning_content=response.reasoning_content)
                )
            self._messages.append(UserMessage(self._harness.no_tool_call_reminder))
            return
        if parsed.trailing:
            # The raw response keeps it; the conversation must not (ADR-0007).
            logger.info(
                "Turn %d (%s): text after the tool call block was cut off: %r",
                self._record.ply,
                self._record.color,
                parsed.trailing,
            )
        self._messages.append(
            AssistantMessage(content=parsed.reply, reasoning_content=response.reasoning_content)
        )
        call_id = f"text_{sequence}"
        match parsed:
            case TextToolCall(name=name, arguments=arguments):
                await self._tool_call(ToolCall(call_id, name, arguments), sequence)
            case MalformedBlock(name=name, body=body, reason=reason):
                # Never reaches a Tool; stored with the raw block as its arguments.
                malformed = MalformedToolCall(result=f"{MALFORMED}{reason}")
                self._apply(ToolCall(call_id, name, body), sequence, malformed)

    async def _tool_call(self, call: ToolCall, model_call_sequence: int) -> None:
        record = self._record
        if record.outcome is not None:
            self._add_tool_call(
                call,
                model_call_sequence,
                "Not run: the Turn had already ended.",
                ToolCallValidity.SKIPPED,
            )
            return
        outcome = await run_tool_call(self._session, call.name, call.arguments)
        self._apply(call, model_call_sequence, outcome)

    def _apply(self, call: ToolCall, model_call_sequence: int, outcome: ToolCallOutcome) -> None:
        """Record one classified tool call, answer it, and apply the Turn budget rules."""
        record = self._record
        self._record_outcome(call, model_call_sequence, outcome)
        self._on_progress(record)
        self._messages.append(self._result_message(call, outcome.result))
        if record.outcome is not None:
            return
        if record.illegal_move_attempts >= self._budget.max_illegal_move_attempts:
            self._forfeit(ForfeitReason.ILLEGAL_MOVE_LIMIT)
        elif record.malformed_tool_calls >= self._budget.max_malformed_tool_calls:
            self._forfeit(ForfeitReason.MALFORMED_TOOL_CALL_LIMIT)

    def _result_message(self, call: ToolCall, result: str) -> Message:
        if self._is_text_protocol:
            return UserMessage(tool_result_message(result))
        return ToolResultMessage(call_id=call.id, content=result)

    def _record_outcome(
        self, call: ToolCall, model_call_sequence: int, outcome: ToolCallOutcome
    ) -> None:
        """Store one classified tool call; an accepted move also ends the Turn with its move."""
        match outcome:
            case AcceptedMove(result=result, move=move, san=san, notation_mismatch=mismatch):
                self._record.move_uci = move.uci()
                self._record.move_san = san
                self._record.outcome = TurnOutcome.MOVE
                self._add_tool_call(
                    call,
                    model_call_sequence,
                    result,
                    ToolCallValidity.VALID,
                    notation_mismatch=mismatch,
                )
            case IllegalMoveAttempt(result=result, kind=kind):
                self._add_tool_call(
                    call, model_call_sequence, result, ToolCallValidity.ILLEGAL_MOVE, kind
                )
            case ValidToolCall(result=result):
                self._add_tool_call(call, model_call_sequence, result, ToolCallValidity.VALID)
            case NoteWritten(result=result, note=note, truncated=truncated):
                # A later Note in the same Turn replaces an earlier one (#23).
                self._record.note_written = note
                self._record.note_truncated = truncated
                self._add_tool_call(call, model_call_sequence, result, ToolCallValidity.VALID)
            case MalformedToolCall(result=result):
                self._add_tool_call(call, model_call_sequence, result, ToolCallValidity.MALFORMED)

    def _add_tool_call(
        self,
        call: ToolCall,
        model_call_sequence: int,
        result: str,
        validity: ToolCallValidity,
        illegal_move_kind: IllegalMoveKind | None = None,
        *,
        notation_mismatch: bool | None = None,
    ) -> None:
        self._record.tool_calls.append(
            ToolCallRecord(
                sequence=len(self._record.tool_calls) + 1,
                model_call_sequence=model_call_sequence,
                call_id=call.id,
                name=call.name,
                arguments=call.arguments,
                result=result,
                validity=validity,
                illegal_move_kind=illegal_move_kind,
                notation_mismatch=notation_mismatch,
            )
        )

    def _forfeit(self, reason: ForfeitReason) -> None:
        self._record.outcome = TurnOutcome.FORFEIT
        self._record.forfeit_reason = reason

    def _store(self, recording: ModelCallRecording) -> None:
        """Keep what one model call recorded; a final failure aborts the Turn (ADR-0016)."""
        record = self._record
        if recording.model_call is not None:
            record.model_calls.append(recording.model_call)
        record.infrastructure_events.extend(recording.transient_failures)
        if recording.final_failure is not None:
            record.abort(recording.final_failure)
        self._on_progress(record)
