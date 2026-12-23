"""The Export bundle: one Experiment as a zip, the input to all thesis analysis (#34).

CONTEXT.md: Export bundle; product design §8. ``docs/thesis/experiments.md`` documents every file
and column. The play of the Games that are over (finished or aborted) is exported; a queued or
running Game is only listed in ``experiment.json``, so a bundle never holds half a Game.

An Experiment's raw model calls can be far larger than the API's memory, so the Games are read one
at a time: ``model_calls.jsonl`` is compressed straight into the zip, and the other files, which
grow alongside it, wait on disk (a zip is written one file at a time).
"""

import csv
import json
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import IO
from uuid import UUID
from zipfile import ZIP_DEFLATED, ZipFile

from kingsturn.application.annotated_pgn import annotated_pgn
from kingsturn.application.export_configuration import ExportedGame, experiment_json
from kingsturn.application.export_rows import (
    MOVE_COLUMNS,
    TOOL_CALL_COLUMNS,
    TURN_COLUMNS,
    Cell,
    Row,
    model_call_rows,
    move_rows,
    tool_call_rows,
    turn_rows,
)
from kingsturn.application.game_queue import NoSuchExperiment
from kingsturn.application.game_read_model import GameReadModel
from kingsturn.application.harness_versions import UnknownHarnessVersion
from kingsturn.application.ports.evaluations import EvaluationRepository
from kingsturn.application.ports.experiments import ExperimentRepository, GameSummary
from kingsturn.application.ports.games import ExperimentReadModel, GameRepository, NoSuchGame
from kingsturn.application.ports.harness_versions import (
    HarnessVersionEntry,
    HarnessVersionRepository,
)
from kingsturn.domain.evaluations import EvaluationSet
from kingsturn.domain.games import GameStatus

_EXPERIMENT, _MODEL_CALLS = "experiment.json", "model_calls.jsonl"
_PGN, _MOVES, _TURNS, _TOOL_CALLS = "games.pgn", "moves.csv", "turns.csv", "tool_calls.csv"
_OVER = (GameStatus.FINISHED, GameStatus.ABORTED)


@dataclass(frozen=True)
class ExportSources:
    """The repositories a bundle is read from."""

    experiments: ExperimentRepository
    harness_versions: HarnessVersionRepository
    games: GameRepository
    evaluations: EvaluationRepository


def first_evaluation_set(evaluations: EvaluationRepository, game_id: UUID) -> EvaluationSet | None:
    """The Evaluation set a Game is exported with: its oldest, which the Results count too (#31)."""
    return next(iter(evaluations.evaluations(game_id, limit=1)), None)


def write_export_bundle(
    sources: ExportSources,
    experiment: ExperimentReadModel,
    bundle: IO[bytes],
    *,
    exported_at: datetime,
) -> None:
    """Write the Experiment's Export bundle to ``bundle``."""
    listed = sources.experiments.list_games(experiment.id)
    if listed is None:
        raise NoSuchExperiment(experiment.id)
    with TemporaryDirectory() as folder, ZipFile(bundle, "w", ZIP_DEFLATED) as archive:
        waiting = _WaitingFiles(Path(folder))
        # force_zip64: the size is unknown until it is written, and may pass 2 GiB.
        with archive.open(_MODEL_CALLS, "w", force_zip64=True) as model_calls:
            exported = _export_games(sources, listed, waiting, model_calls)
        for path in waiting.paths:
            archive.write(path, path.name)
        configuration = experiment_json(
            experiment, _harness_versions(sources, experiment), exported, exported_at=exported_at
        )
        archive.writestr(_EXPERIMENT, json.dumps(configuration, indent=2, ensure_ascii=False))


def _export_games(
    sources: ExportSources,
    listed: Iterable[GameSummary],
    waiting: "_WaitingFiles",
    model_calls: IO[bytes],
) -> list[ExportedGame]:
    """Write the play of each Game that is over; return what ``experiment.json`` lists of all."""
    exported: list[ExportedGame] = []
    for summary in listed:
        game = sources.games.read_game(summary.id)
        if game is None:
            raise NoSuchGame(summary.id)
        evaluation = first_evaluation_set(sources.evaluations, game.id)
        exported.append(ExportedGame.of(game, evaluation))
        if game.status in _OVER:
            waiting.add(game, evaluation)
            model_calls.writelines(_json_line(row) for row in model_call_rows(game))
    return exported


def _harness_versions(
    sources: ExportSources, experiment: ExperimentReadModel
) -> list[HarnessVersionEntry]:
    """The Harness versions of the Experiment's Agents, each once, with their lineage."""
    entries = []
    for version_id in dict.fromkeys(agent.harness.id for agent in experiment.agents):
        entry = sources.harness_versions.get_harness_version(version_id)
        if entry is None:
            raise UnknownHarnessVersion(version_id)
        entries.append(entry)
    return entries


class _WaitingFiles:
    """The PGN and CSV files, growing in ``folder`` Game by Game until the zip can take them."""

    def __init__(self, folder: Path) -> None:
        self._folder = folder
        (folder / _PGN).touch()
        for name, columns in (
            (_MOVES, MOVE_COLUMNS),
            (_TURNS, TURN_COLUMNS),
            (_TOOL_CALLS, TOOL_CALL_COLUMNS),
        ):
            self._append_rows(name, columns, [dict(zip(columns, columns, strict=True))])

    @property
    def paths(self) -> list[Path]:
        return [self._folder / name for name in (_PGN, _MOVES, _TURNS, _TOOL_CALLS)]

    def add(self, game: GameReadModel, evaluation: EvaluationSet | None) -> None:
        with (self._folder / _PGN).open("a", encoding="utf-8", newline="") as pgn:
            pgn.write(annotated_pgn(game, evaluation) + "\n\n")
        self._append_rows(_MOVES, MOVE_COLUMNS, move_rows(game, evaluation))
        self._append_rows(_TURNS, TURN_COLUMNS, turn_rows(game))
        self._append_rows(_TOOL_CALLS, TOOL_CALL_COLUMNS, tool_call_rows(game))

    def _append_rows(self, name: str, columns: tuple[str, ...], rows: Iterable[Row]) -> None:
        with (self._folder / name).open("a", encoding="utf-8", newline="") as file:
            csv.DictWriter(file, columns).writerows(
                {column: _csv_cell(cell) for column, cell in row.items()} for row in rows
            )


def _csv_cell(cell: Cell) -> Cell:
    """Booleans as JSON writes them, and costs without an exponent; ``None`` becomes empty."""
    if isinstance(cell, bool):
        return "true" if cell else "false"
    return _plain(cell)


def _json_line(row: Row) -> bytes:
    # ASCII only: some readers also break lines at U+2028, which a Model may well write.
    line = json.dumps({field: _plain(cell) for field, cell in row.items()})
    return f"{line}\n".encode()


def _plain(cell: Cell) -> Cell:
    """A cost as a decimal string, as the API serves it: ``0.0000720000``, never ``7.2E-5``."""
    return f"{cell:f}" if isinstance(cell, Decimal) else cell
