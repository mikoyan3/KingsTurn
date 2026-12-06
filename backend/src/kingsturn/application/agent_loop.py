"""The Agent loop: one Turn of one Agent (CONTEXT.md: Agent loop; ADR-0008, ADR-0010, ADR-0012).

Each Turn is a fresh conversation: the Harness version's system prompt and the Turn message. The
loop calls the Model, runs the Tools it asks for and returns their results, until a legal move is
accepted or a Turn budget limit is reached (a Forfeit). Provider failures are retried inside the
``ModelClient``; one that still fails aborts the Turn without charging the Agent. So does any other
error raised while the Turn is played (a KingsTurn bug, a tool server fault): it is logged and
stored as an ``internal_error`` event on the Turn, keeping the trace up to that point (#54).
"""

import json
import logging
from collections.abc import Mapping
from typing import Any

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
    UserMessage,
)
from kingsturn.application.ports.tools import ToolServer, ToolSession
from kingsturn.application.turn_tools import TurnTools
from kingsturn.domain.chess_rules import IllegalMoveKind
from kingsturn.domain.harness import Agent
from kingsturn.domain.pricing import CURRENT_PRICE_TABLE
from kingsturn.domain.turns import (
    ForfeitReason,
    InfrastructureEvent,
    InfrastructureEventKind,
    ModelCallRecord,
    ToolCallRecord,
    ToolCallValidity,
    TurnOutcome,
    TurnRecord,
)

MALFORMED = "Malformed tool call: "

logger = logging.getLogger(__name__)


async def play_turn(
    agent: Agent,
    board: chess.Board,
    turn_message: str,
    model_client: ModelClient,
    tool_server: ToolServer,
) -> TurnRecord:
    """Play one Turn for ``agent`` in ``board``'s position and return its full record."""
    record = TurnRecord(
        ply=board.ply() + 1,
        color="white" if board.turn == chess.WHITE else "black",
        agent_id=agent.id,
        fen_before=board.fen(),
        turn_message=turn_message,
    )
    tools = TurnTools(board)
    try:
        async with tool_server.open(tools, agent.harness.tool_set) as session:
            await _Turn(agent, record, tools, session, model_client).run()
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
    if tools.accepted_move is not None:
        record.move_uci = tools.accepted_move.uci()
        record.move_san = board.san(tools.accepted_move)
    return record


class _Turn:
    def __init__(
        self,
        agent: Agent,
        record: TurnRecord,
        tools: TurnTools,
        session: ToolSession,
        model_client: ModelClient,
    ) -> None:
        self._agent = agent
        self._harness = agent.harness
        self._budget = agent.harness.turn_budget
        self._record = record
        self._tools = tools
        self._session = session
        self._model_client = model_client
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
        cost = CURRENT_PRICE_TABLE.cost(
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
                price_table_version=None if cost is None else CURRENT_PRICE_TABLE.version,
            )
        )
        record.infrastructure_events.extend(
            InfrastructureEvent(
                kind=InfrastructureEventKind.TRANSIENT_FAILURE,
                message=failure.message,
                model_call_sequence=sequence,
                status_code=failure.status_code,
                retry_after_seconds=failure.retry_after_seconds,
                latency_ms=failure.latency_ms,
                possibly_billed=failure.possibly_billed,
                raw_response=failure.raw_response,
            )
            for failure in response.transient_failures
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
                call, model_call_sequence, "Not run: the Turn had already ended.", "skipped"
            )
            return
        result, validity = await self._run_tool(call)
        kind = (
            self._tools.last_rejection_kind if validity == ToolCallValidity.ILLEGAL_MOVE else None
        )
        mismatch = self._tools.notation_mismatch if self._tools.accepted_move is not None else None
        self._add_tool_call(call, model_call_sequence, result, validity, kind, mismatch)
        self._messages.append(ToolResultMessage(call_id=call.id, content=result))
        if self._tools.accepted_move is not None:
            record.outcome = TurnOutcome.MOVE
        elif record.illegal_move_attempts >= self._budget.max_illegal_move_attempts:
            self._forfeit(ForfeitReason.ILLEGAL_MOVE_LIMIT)
        elif record.malformed_tool_calls >= self._budget.max_malformed_tool_calls:
            self._forfeit(ForfeitReason.MALFORMED_TOOL_CALL_LIMIT)

    async def _run_tool(self, call: ToolCall) -> tuple[str, ToolCallValidity]:
        offered = [function.name for function in self._session.functions]
        if call.name not in offered:
            return (
                f"{MALFORMED}there is no tool named {call.name}. "
                f"Available tools: {', '.join(offered)}.",
                ToolCallValidity.MALFORMED,
            )
        arguments = _json_object(call.arguments)
        if arguments is None:
            return f"{MALFORMED}the arguments are not a JSON object.", ToolCallValidity.MALFORMED
        self._tools.last_rejection = None
        self._tools.last_rejection_kind = None
        result = await self._session.call(call.name, arguments)
        if result.is_error:
            return f"{MALFORMED}{result.content}", ToolCallValidity.MALFORMED
        if self._tools.last_rejection is not None:
            return result.content, ToolCallValidity.ILLEGAL_MOVE
        return result.content, ToolCallValidity.VALID

    def _add_tool_call(
        self,
        call: ToolCall,
        model_call_sequence: int,
        result: str,
        validity: str,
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
                validity=ToolCallValidity(validity),
                illegal_move_kind=illegal_move_kind,
                notation_mismatch=notation_mismatch,
            )
        )

    def _forfeit(self, reason: ForfeitReason) -> None:
        self._record.outcome = TurnOutcome.FORFEIT
        self._record.forfeit_reason = reason

    def _abort(self, event: InfrastructureEvent) -> None:
        self._record.abort(event)


def _json_object(text: str) -> Mapping[str, Any] | None:
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None
