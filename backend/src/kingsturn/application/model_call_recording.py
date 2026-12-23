"""Model-call recording: the trace records of one model call (ADR-0010, ADR-0016).

One model call ends in a response or in a ``ModelCallFailure`` (``ports/model_client.py``). This
module turns that outcome into the trace of its Turn: the model-call record, priced with a Price
table (``domain/pricing.py``), and the Infrastructure events, linked to the call's sequence. It also
names the event that aborts the Turn. The Agent loop keeps the Turn rules and the conversation.

To add a port failure kind: add a ``ModelCallFailure`` subclass to the port, a value to
``InfrastructureEventKind`` (``domain/turns.py``), and one case in ``_failure`` below. Nothing else
changes, and the Agent loop does not see the kind.
"""

from dataclasses import dataclass

from kingsturn.application.ports.model_client import (
    ModelCallFailure,
    ModelClientNotConfigured,
    ModelRequestRejected,
    ModelResponse,
    ProviderUnavailable,
    TransientFailure,
)
from kingsturn.domain.pricing import PriceTable
from kingsturn.domain.turns import InfrastructureEvent, InfrastructureEventKind, ModelCallRecord


@dataclass(frozen=True)
class ModelCallRecording:
    """What one model call adds to the trace of its Turn."""

    model_call: ModelCallRecord | None
    """The model-call record; ``None`` when the call failed, as it got no response to record."""
    transient_failures: tuple[InfrastructureEvent, ...]
    """One ``transient_failure`` event per attempt that was retried and failed, in order."""
    final_failure: InfrastructureEvent | None
    """The event of the failure that ends the call; ``None`` when the call got a response. When it
    is set the Turn aborts (ADR-0016)."""


def record_model_call(
    sequence: int,
    model: str,
    outcome: ModelResponse | ModelCallFailure,
    price_table: PriceTable,
) -> ModelCallRecording:
    """The trace records of model call number ``sequence`` of a Turn, given its ``outcome``.

    ``model`` is the Model the call was made to; its cost comes from ``price_table``.
    """
    if isinstance(outcome, ModelCallFailure):
        earlier_failures, final_failure = _failure(outcome)
        return ModelCallRecording(
            model_call=None,
            transient_failures=_transient_failure_events(earlier_failures, sequence),
            final_failure=final_failure,
        )
    usage = outcome.usage
    cost = price_table.cost(model, usage.input_tokens, usage.output_tokens, usage.reasoning_tokens)
    return ModelCallRecording(
        model_call=ModelCallRecord(
            sequence=sequence,
            raw_request=outcome.raw_request,
            raw_response=outcome.raw_response,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            reasoning_tokens=usage.reasoning_tokens,
            latency_ms=outcome.latency_ms,
            retries=outcome.retries,
            finish_reason=outcome.finish_reason,
            cost_usd=cost,
            price_table_version=None if cost is None else price_table.version,
        ),
        transient_failures=_transient_failure_events(outcome.transient_failures, sequence),
        final_failure=None,
    )


def _failure(
    error: ModelCallFailure,
) -> tuple[tuple[TransientFailure, ...], InfrastructureEvent]:
    """The failed attempts before the final failure, and the event of the final failure itself.

    The one translation from a port failure to an Infrastructure event kind.
    """
    match error:
        case ProviderUnavailable():
            return error.earlier_failures, InfrastructureEvent(
                kind=InfrastructureEventKind.PROVIDER_UNAVAILABLE,
                message=str(error),
                status_code=error.status_code,
                retry_after_seconds=error.retry_after_seconds,
                latency_ms=error.latency_ms,
                possibly_billed=error.possibly_billed,
                raw_request=error.raw_request,
                raw_response=error.raw_response,
            )
        case ModelRequestRejected():
            return (), InfrastructureEvent(
                kind=InfrastructureEventKind.REQUEST_REJECTED,
                message=str(error),
                status_code=error.status_code,
                raw_request=error.raw_request,
                raw_response=error.raw_response,
            )
        case ModelClientNotConfigured():
            return (), InfrastructureEvent(
                kind=InfrastructureEventKind.NOT_CONFIGURED,
                message=str(error),
                status_code=error.status_code,
                raw_response=error.raw_response,
            )
        case _:
            raise TypeError(f"no Infrastructure event kind for {type(error).__name__}")


def _transient_failure_events(
    failures: tuple[TransientFailure, ...], model_call_sequence: int
) -> tuple[InfrastructureEvent, ...]:
    """One ``transient_failure`` event per failed attempt, linked to the call they belong to."""
    return tuple(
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
    )
