"""The Agent loop: one Turn of one Agent (CONTEXT.md: Agent loop; ADR-0008, ADR-0010, ADR-0012).

Each Turn is a fresh conversation: the Harness version's system prompt and the Turn message. The
loop calls the Model, runs the Tools it asks for and returns their results, until a legal move is
accepted or a Turn budget limit is reached (a Forfeit). Provider failures are retried inside the
``ModelClient``; one that still fails aborts the Turn without charging the Agent. So does any other
error raised while the Turn is played (a KingsTurn bug, a tool server fault): it is logged and
stored as an ``internal_error`` event on the Turn, keeping the trace up to that point (#54).
"""

import logging

import chess

from kingsturn.application.ports.model_client import (
    Message,
    ModelClient,
    ModelClientNotConfigured,
    ModelRequest,
    ModelRequestRejected,
    ProviderUnavailable,
    SystemMessage,
    ToolCall,
    ToolResultMessage,
    TransientFailure,
    UserMessage,
)
from kingsturn.application.ports.tools import ToolServer, ToolSession
from kingsturn.application.tool_call_outcome import (
    AcceptedMove,
    IllegalMoveAttempt,
    MalformedToolCall,
    ToolCallOutcome,
    ValidToolCall,
)
from kingsturn.application.turn_tools import TurnTools, run_tool_call
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.harness import Agent
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE, PriceTable
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    InfrastructureEventKind,
    ModelCallRecord,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
    start_turn,
)

logger = logging.getLogger(__name__)


async def play_turn(
    agent: Agent,
    board: chess.Board,
    turn_message: str,
    model_client: ModelClient,
    tool_server: ToolServer,
    price_table: PriceTable = CURRENT_PRICE_TABLE,
) -> TurnRecord:
    """Play one Turn for ``agent`` in ``board``'s position and return its full record.

    Model calls are priced with ``price_table``; production uses the current table by default.
    """
    record = start_turn(agent, board, turn_message)
    try:
        async with tool_server.open(TurnTools(board), agent.harness.tool_set) as session:
            await _Turn(agent, record, session, model_client, price_table).run()
    except Exception as error:
        event = InfrastructureEvent.internal_error(error)
        if record.outcome != TurnOutcome.MOVE:
            logger.exception("Turn %d (%s) aborted by an internal error", record.ply, record.color)
            record.abort(event)
            return record
        # The move was already accepted (e.g. the tool session failed to close): the Agent did
        # its part, so the move stands and the failure is only recorded (#58).
        logger.exception(
            "Turn %d (%s) kept its move despite an internal error", record.ply, record.color
        )
        record.infrastructure_events.append(event)
    return record


def _transient_failure_events(
    failures: tuple[TransientFailure, ...], model_call_sequence: int
) -> list[InfrastructureEvent]:
    """One ``transient_failure`` event per failed attempt, in the order they happened."""
    return [
        InfrastructureEvent(
            kind=InfrastructureEventKind.TRANSIENT_FAILURE,
            message=failure.message,
            model_call_sequence=model_call_sequence,
            status_code=failure.status_code,
            retry_after_seconds=failure.retry_after_seconds,
            latency_ms=failure.latency_ms,
            possibly_billed=failure.possibly_billed,
            raw_response=failure.raw_response,
        )
        for failure in failures
    ]


class _Turn:
    def __init__(
        self,
        agent: Agent,
        record: TurnRecord,
        session: ToolSession,
        model_client: ModelClient,
        price_table: PriceTable,
    ) -> None:
        self._agent = agent
        self._harness = agent.harness
        self._budget = agent.harness.turn_budget
        self._record = record
        self._session = session
        self._model_client = model_client
        self._price_table = price_table
        self._messages: list[Message] = [
            SystemMessage(agent.harness.system_prompt),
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
            functions=self._session.functions,
            temperature=self._harness.temperature,
            reasoning_effort=self._harness.reasoning_effort,
            max_output_tokens=self._budget.max_output_tokens,
        )
        try:
            response = await self._model_client.complete(request)
        except ProviderUnavailable as error:
            # The attempts before the final failure may have been billed: they are kept too, linked
            # to the sequence this call would have had (#98, docs/thesis/experiments.md).
            self._record.infrastructure_events.extend(
                _transient_failure_events(error.earlier_failures, sequence)
            )
            self._abort(
                InfrastructureEvent(
                    kind=InfrastructureEventKind.PROVIDER_UNAVAILABLE,
                    message=str(error),
                    status_code=error.status_code,
                    retry_after_seconds=error.retry_after_seconds,
                    latency_ms=error.latency_ms,
                    possibly_billed=error.possibly_billed,
                    raw_request=error.raw_request,
                    raw_response=error.raw_response,
                )
            )
            return
        except ModelRequestRejected as error:
            self._abort(
                InfrastructureEvent(
                    kind=InfrastructureEventKind.REQUEST_REJECTED,
                    message=str(error),
                    status_code=error.status_code,
                    raw_request=error.raw_request,
                    raw_response=error.raw_response,
                )
            )
            return
        except ModelClientNotConfigured as error:
            self._abort(
                InfrastructureEvent(
                    kind=InfrastructureEventKind.NOT_CONFIGURED,
                    message=str(error),
                    status_code=error.status_code,
                    raw_response=error.raw_response,
                )
            )
            return

        usage = response.usage
        cost = self._price_table.cost(
            self._agent.model, usage.input_tokens, usage.output_tokens, usage.reasoning_tokens
        )
        record.model_calls.append(
            ModelCallRecord(
                sequence=sequence,
                raw_request=response.raw_request,
                raw_response=response.raw_response,
                input_tokens=response.usage.input_tokens,
                output_tokens=response.usage.output_tokens,
                reasoning_tokens=response.usage.reasoning_tokens,
                latency_ms=response.latency_ms,
                retries=response.retries,
                finish_reason=response.finish_reason,
                cost_usd=cost,
                price_table_version=None if cost is None else self._price_table.version,
            )
        )
        record.infrastructure_events.extend(
            _transient_failure_events(response.transient_failures, sequence)
        )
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
        self._record_outcome(call, model_call_sequence, outcome)
        self._messages.append(ToolResultMessage(call_id=call.id, content=outcome.result))
        if record.outcome is not None:
            return
        if record.illegal_move_attempts >= self._budget.max_illegal_move_attempts:
            self._forfeit(ForfeitReason.ILLEGAL_MOVE_LIMIT)
        elif record.malformed_tool_calls >= self._budget.max_malformed_tool_calls:
            self._forfeit(ForfeitReason.MALFORMED_TOOL_CALL_LIMIT)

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
            case MalformedToolCall(result=result):
                self._add_tool_call(call, model_call_sequence, result, ToolCallValidity.MALFORMED)

    def _add_tool_call(
        self,
        call: ToolCall,
        model_call_sequence: int,
        result: str,
        validity: ToolCallValidity,
        illegal_move_kind: IllegalMoveKind | None = None,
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

    def _abort(self, event: InfrastructureEvent) -> None:
        self._record.abort(event)
