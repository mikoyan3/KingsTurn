"""Every API error as RFC 9457 Problem Details with a stable ``code`` (#151, ADR-0029).

The one place that turns an exception into an HTTP error. Routes and dependencies raise the
application's own exceptions (``NoSuchExperiment``, ``CannotSchedule``, ...) or the adapter's
(``NoDatabase``, ...); the handlers installed here answer each with its ``ProblemType``: the status,
a short ``title``, a ``detail`` sentence and the ``code`` a client branches on. A request FastAPI
refuses before the route runs answers ``validation_failed`` with the field list in ``errors``.

A new error gets a ``ProblemType`` here, a row in ADR-0029's code list, and a sentence in the
frontend's ``shared/api/client.ts``.
"""

import logging
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from pydantic.json_schema import models_json_schema
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from kingsturn.adapters.http.dependencies import NoDatabase, NoModelClient, NoReferee
from kingsturn.application.experiments import InvalidExperiment
from kingsturn.application.game_evaluation import GameNotEvaluable
from kingsturn.application.game_queue import (
    AgentNotInExperiment,
    CannotSchedule,
    NoSuchAgent,
)
from kingsturn.application.harness_versions import InvalidHarnessVersion, UnknownHarnessVersion
from kingsturn.application.ports.experiments import ExperimentNameTaken, NoSuchExperiment
from kingsturn.application.ports.games import IdempotencyKeyReused, NoSuchGame
from kingsturn.application.ports.harness_versions import HarnessVersionNameTaken
from kingsturn.application.ports.pages import UnknownCursor

PROBLEM_JSON = "application/problem+json"
_SCHEMAS = "#/components/schemas/"

logger = logging.getLogger(__name__)

# Not a ``type`` statement: Pydantic would publish it as a named schema, changing the API.
ProblemCode = Literal[
    "no_database",
    "no_model_client",
    "no_referee",
    "no_such_experiment",
    "no_such_agent",
    "no_such_game",
    "no_such_harness_version",
    "agent_not_in_experiment",
    "cannot_schedule",
    "invalid_harness_version",
    "game_not_finished",
    "harness_version_name_taken",
    "invalid_experiment",
    "experiment_name_taken",
    "idempotency_key_reused",
    "invalid_cursor",
    "validation_failed",
    "not_found",
    "method_not_allowed",
    "http_error",
    "internal_error",
]


@dataclass(frozen=True)
class ProblemType:
    """One kind of API error.

    ``detail`` is the sentence every such error carries, or ``None`` to use the exception's message.
    """

    code: ProblemCode
    status: int
    title: str
    detail: str | None = None

    @property
    def type(self) -> str:
        """The problem type URI: stable, not dereferenceable (RFC 9457 §3.1.1)."""
        return f"urn:kingsturn:problem:{self.code}"


NO_DATABASE = ProblemType("no_database", 503, "No database", "No database is configured.")
NO_MODEL_CLIENT = ProblemType(
    "no_model_client", 503, "No Model client", "No Model client is configured."
)
NO_REFEREE = ProblemType("no_referee", 503, "No Referee", "No Referee is configured.")
NO_SUCH_EXPERIMENT = ProblemType(
    "no_such_experiment", 404, "No such Experiment", "No Experiment has this id."
)
NO_SUCH_AGENT = ProblemType("no_such_agent", 404, "No such Agent", "No Agent has this id.")
NO_SUCH_GAME = ProblemType("no_such_game", 404, "No such Game", "No Game has this id.")
NO_SUCH_HARNESS_VERSION = ProblemType(
    "no_such_harness_version", 404, "No such Harness version", "No Harness version has this id."
)
AGENT_NOT_IN_EXPERIMENT = ProblemType(
    "agent_not_in_experiment",
    422,
    "Agent not in the Experiment",
    "Every Agent must belong to the Experiment.",
)
CANNOT_SCHEDULE = ProblemType("cannot_schedule", 422, "Cannot schedule these Games")
INVALID_HARNESS_VERSION = ProblemType("invalid_harness_version", 422, "Invalid Harness version")
GAME_NOT_FINISHED = ProblemType(
    "game_not_finished", 409, "Game not finished", "Only a finished Game is evaluated."
)
HARNESS_VERSION_NAME_TAKEN = ProblemType(
    "harness_version_name_taken", 409, "Harness version name taken"
)
INVALID_EXPERIMENT = ProblemType("invalid_experiment", 422, "Invalid Experiment")
EXPERIMENT_NAME_TAKEN = ProblemType("experiment_name_taken", 409, "Experiment name taken")
IDEMPOTENCY_KEY_REUSED = ProblemType(
    "idempotency_key_reused",
    422,
    "Idempotency key reused",
    "This Idempotency-Key was first sent with a different request; send a new key.",
)
INVALID_CURSOR = ProblemType(
    "invalid_cursor",
    422,
    "Invalid cursor",
    "The cursor names no item of this list; start again from the first page.",
)
VALIDATION_FAILED = ProblemType("validation_failed", 422, "Invalid request")
NOT_FOUND = ProblemType("not_found", 404, "Not found", "There is nothing at this URL.")
METHOD_NOT_ALLOWED = ProblemType(
    "method_not_allowed", 405, "Method not allowed", "This URL does not accept this method."
)
INTERNAL_ERROR = ProblemType(
    "internal_error",
    500,
    "Internal error",
    "Something went wrong on the server; its log has the details.",
)

# Each exception the routes and dependencies raise, with what it answers. A subclass listed before
# its base (``AgentNotInExperiment`` before ``CannotSchedule``) gets its own code: Starlette picks
# the handler of the nearest class in the exception's MRO.
_EXCEPTIONS: dict[type[Exception], ProblemType] = {
    NoDatabase: NO_DATABASE,
    NoModelClient: NO_MODEL_CLIENT,
    NoReferee: NO_REFEREE,
    NoSuchExperiment: NO_SUCH_EXPERIMENT,
    NoSuchAgent: NO_SUCH_AGENT,
    NoSuchGame: NO_SUCH_GAME,
    UnknownHarnessVersion: NO_SUCH_HARNESS_VERSION,
    AgentNotInExperiment: AGENT_NOT_IN_EXPERIMENT,
    CannotSchedule: CANNOT_SCHEDULE,
    InvalidHarnessVersion: INVALID_HARNESS_VERSION,
    GameNotEvaluable: GAME_NOT_FINISHED,
    HarnessVersionNameTaken: HARNESS_VERSION_NAME_TAKEN,
    InvalidExperiment: INVALID_EXPERIMENT,
    ExperimentNameTaken: EXPERIMENT_NAME_TAKEN,
    IdempotencyKeyReused: IDEMPOTENCY_KEY_REUSED,
    UnknownCursor: INVALID_CURSOR,
}


class Problem(BaseModel):
    """An API error (RFC 9457 Problem Details), served as ``application/problem+json``."""

    type: str = Field(description="`urn:kingsturn:problem:<code>`.")
    title: str = Field(description="A short summary of the kind of error; the same for every one.")
    status: int = Field(description="The HTTP status code.")
    detail: str = Field(description="What went wrong with this request, as one sentence.")
    code: ProblemCode = Field(
        description="What a client branches on; stable. The list and meaning: ADR-0029."
    )


class FieldError(BaseModel):
    """One field the request got wrong."""

    loc: list[str | int] = Field(
        description="Where the field is: `body`, `path` or `query`, then its path."
    )
    msg: str = Field(description="What is wrong with it.")
    type: str = Field(description="Pydantic's error type, e.g. `greater_than_equal`.")


class ValidationProblem(Problem):
    """A request refused before it was handled (`validation_failed`), with each wrong field."""

    errors: list[FieldError] = Field(description="Every field the request got wrong.")


def problem_responses(*types: ProblemType) -> dict[int | str, dict[str, Any]]:
    """The ``responses=`` of a route that can answer ``types``, for the OpenAPI document."""
    responses: dict[int | str, dict[str, Any]] = {}
    for status in sorted({problem.status for problem in types}):
        codes = ", ".join(f"`{problem.code}`" for problem in types if problem.status == status)
        responses[status] = {
            "description": f"Problem Details with `code` {codes}.",
            "content": {PROBLEM_JSON: {"schema": {"$ref": f"{_SCHEMAS}Problem"}}},
        }
    return responses


def _response(
    problem: ProblemType,
    detail: str,
    *,
    errors: Sequence[FieldError] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    body = Problem(
        type=problem.type,
        title=problem.title,
        status=problem.status,
        detail=detail,
        code=problem.code,
    )
    content = (
        body.model_dump()
        if errors is None
        else ValidationProblem(**body.model_dump(), errors=list(errors)).model_dump()
    )
    return JSONResponse(content, problem.status, headers=headers, media_type=PROBLEM_JSON)


def _handler(problem: ProblemType) -> Callable[[Request, Exception], Awaitable[Response]]:
    async def handle(_: Request, error: Exception) -> Response:
        return _response(problem, problem.detail or str(error))

    return handle


async def _validation_failed(_: Request, error: Exception) -> Response:
    if not isinstance(error, RequestValidationError):  # registered for this class only
        raise error
    errors = [
        FieldError(loc=list(entry["loc"]), msg=entry["msg"], type=entry["type"])
        for entry in error.errors()
    ]
    fields = "field is" if len(errors) == 1 else "fields are"
    detail = f"{len(errors)} {fields} not valid."
    return _response(VALIDATION_FAILED, detail, errors=errors)


async def _http_error(_: Request, error: Exception) -> Response:
    """Starlette's own errors: an unknown URL, a method the URL does not take."""
    if not isinstance(error, StarletteHTTPException):  # registered for this class only
        raise error
    known = {404: NOT_FOUND, 405: METHOD_NOT_ALLOWED}.get(error.status_code)
    problem = known or ProblemType("http_error", error.status_code, "HTTP error")
    return _response(problem, problem.detail or str(error.detail), headers=error.headers)


class InternalErrorMiddleware:
    """Answers an error nobody handled with ``internal_error`` and logs its traceback, then raises
    it on to the server; the client gets no internal detail (ERR-2).

    A middleware and not an exception handler: Starlette runs the handler for ``Exception`` outside
    every middleware of the app, where the answer would miss its request ID and CORS headers (#349).
    """

    def __init__(self, app: ASGIApp) -> None:
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return
        answer_started = False

        async def send_and_note(message: Message) -> None:
            nonlocal answer_started
            answer_started = answer_started or message["type"] == "http.response.start"
            await send(message)

        try:
            await self._app(scope, receive, send_and_note)
        except Exception as error:
            logger.exception(
                "Unhandled %s while handling a request",
                type(error).__name__,
                extra={"method": scope["method"], "path": scope["path"]},
            )
            if not answer_started:
                await _response(INTERNAL_ERROR, INTERNAL_ERROR.detail or "")(scope, receive, send)
            raise


def install_problem_details(app: FastAPI) -> None:
    """Answer every error of ``app`` as Problem Details, and document the shape in its OpenAPI.

    Call it before adding middleware: an unhandled error is answered inside what is added later.
    """
    for exception, problem in _EXCEPTIONS.items():
        app.add_exception_handler(exception, _handler(problem))
    app.add_exception_handler(RequestValidationError, _validation_failed)
    app.add_exception_handler(StarletteHTTPException, _http_error)
    app.add_middleware(InternalErrorMiddleware)

    generate = app.openapi

    def openapi() -> dict[str, Any]:
        if app.openapi_schema is None:
            _document_problems(generate())
        return generate()

    # FastAPI's documented way to extend the generated schema.
    app.openapi = openapi  # type: ignore[method-assign]  # replaces the bound method on purpose


def _document_problems(schema: dict[str, Any]) -> None:
    """Add the Problem schemas, and answer every route's 422 with ``ValidationProblem``."""
    _, definitions = models_json_schema(
        [(Problem, "validation"), (ValidationProblem, "validation")],
        ref_template=_SCHEMAS + "{model}",
    )
    schemas: dict[str, Any] = schema.setdefault("components", {}).setdefault("schemas", {})
    schemas.update(definitions["$defs"])
    for name in ("HTTPValidationError", "ValidationError"):
        schemas.pop(name, None)
    validation = "Problem Details with `code` `validation_failed` and the wrong fields."
    for operations in schema.get("paths", {}).values():
        for operation in operations.values():
            responses = operation.get("responses", {})
            if "422" not in responses:
                continue
            declared = responses["422"]
            if PROBLEM_JSON in declared.get("content", {}):
                # The route's own 422s (``cannot_schedule``, ...), or a field the request got wrong.
                # New dicts: the declared ones are shared with the route's ``responses=``.
                either = [{"$ref": f"{_SCHEMAS}Problem"}, {"$ref": f"{_SCHEMAS}ValidationProblem"}]
                responses["422"] = {
                    "description": f"{declared['description']} Or `validation_failed` with the "
                    "wrong fields.",
                    "content": {PROBLEM_JSON: {"schema": {"anyOf": either}}},
                }
            else:
                responses["422"] = {
                    "description": validation,
                    "content": {PROBLEM_JSON: {"schema": {"$ref": f"{_SCHEMAS}ValidationProblem"}}},
                }
