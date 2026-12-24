"""Downloads for the thesis analysis: a Game as PGN, an Experiment as an Export bundle (#34)."""

import re
from collections.abc import Iterator
from tempfile import TemporaryFile
from typing import IO
from uuid import UUID

from fastapi import APIRouter
from fastapi.responses import Response, StreamingResponse

from kingsturn.adapters.http import problems
from kingsturn.adapters.http.dependencies import (
    ClockDep,
    ConfigurationDep,
    EvaluationsDep,
    ExperimentsDep,
    GamesDep,
    HarnessVersionsDep,
)
from kingsturn.adapters.http.problems import problem_responses
from kingsturn.application.annotated_pgn import annotated_pgn
from kingsturn.application.export_bundle import (
    ExportSources,
    first_evaluation_set,
    write_export_bundle,
)
from kingsturn.application.ports.experiments import NoSuchExperiment
from kingsturn.application.ports.games import NoSuchGame

router = APIRouter(tags=["exports"])

PGN = "application/x-chess-pgn"
ZIP = "application/zip"
_CHUNK_BYTES = 1024 * 1024


@router.get(
    "/games/{game_id}/pgn",
    response_class=Response,
    responses={
        200: {"content": {PGN: {"schema": {"type": "string"}}}},
        **problem_responses(problems.NO_SUCH_GAME, problems.NO_DATABASE),
    },
)
def download_game_pgn(game_id: UUID, games: GamesDep, evaluations: EvaluationsDep) -> Response:
    """The Game as a PGN file, annotated with its first Evaluation set's Evaluations and classes.

    Not annotated if the Game has no Evaluation set. A Game not yet over has the Moves so far and
    the result ``*``.
    """
    game = games.read_game(game_id)
    if game is None:
        raise NoSuchGame(game_id)
    pgn = annotated_pgn(game, first_evaluation_set(evaluations, game_id))
    return Response(f"{pgn}\n", media_type=PGN, headers=_attachment(f"game-{game_id}.pgn"))


@router.get(
    "/experiments/{experiment_id}/export",
    response_class=StreamingResponse,
    responses={
        200: {"content": {ZIP: {"schema": {"type": "string", "format": "binary"}}}},
        **problem_responses(problems.NO_SUCH_EXPERIMENT, problems.NO_DATABASE),
    },
)
def export_experiment(
    experiment_id: UUID,
    configuration: ConfigurationDep,
    experiments: ExperimentsDep,
    harness_versions: HarnessVersionsDep,
    games: GamesDep,
    evaluations: EvaluationsDep,
    now: ClockDep,
) -> StreamingResponse:
    """The Experiment's Export bundle: a zip of its configuration and all its Games that are over.

    ``experiment.json``, ``games.pgn``, ``moves.csv``, ``turns.csv``, ``tool_calls.csv`` and
    ``model_calls.jsonl``; every column is documented in docs/thesis/experiments.md.
    """
    experiment = configuration.get_experiment(experiment_id)
    if experiment is None:
        raise NoSuchExperiment(experiment_id)
    # Finished on disk before the first byte is sent, so a failure is a 500, not a broken zip.
    bundle = TemporaryFile()  # noqa: SIM115 - ``_chunks`` closes it once it is sent
    try:
        write_export_bundle(
            ExportSources(experiments, harness_versions, games, evaluations),
            experiment,
            bundle,
            exported_at=now(),
        )
    except BaseException:
        bundle.close()
        raise
    size = bundle.tell()
    bundle.seek(0)
    name = re.sub(r"[^A-Za-z0-9._-]+", "-", experiment.name)
    return StreamingResponse(
        _chunks(bundle),
        media_type=ZIP,
        headers={**_attachment(f"experiment-{name}.zip"), "Content-Length": str(size)},
    )


def _attachment(filename: str) -> dict[str, str]:
    return {"Content-Disposition": f'attachment; filename="{filename}"'}


def _chunks(file: IO[bytes]) -> Iterator[bytes]:
    """The file's bytes in chunks; the file is closed (and so deleted) at the end."""
    with file:
        while chunk := file.read(_CHUNK_BYTES):
            yield chunk
