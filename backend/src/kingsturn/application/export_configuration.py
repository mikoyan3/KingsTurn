"""``experiment.json`` of an Export bundle: everything needed to set the Experiment up again (#34).

The Agents with their full Harness versions, the Opening suite, the Price tables, how the Games were
evaluated, and the list of Games. Times are ISO 8601 in UTC; money is a decimal string.
"""

from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime

from kingsturn.application.game_read_model import GameReadModel
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.application.ports.harness_versions import HarnessVersionEntry
from kingsturn.application.ports.json_value import JsonObject
from kingsturn.domain.evaluations import EvaluationSet
from kingsturn.domain.harness import Agent
from kingsturn.domain.opening_suite import opening_suite
from kingsturn.domain.pricing import price_table
from kingsturn.domain.referee import RefereeSettings

EXPORT_BUNDLE_FORMAT = "kingsturn.experiment/3"
"""The ``format`` field: bumped if any file or column of the Export bundle changes."""


@dataclass(frozen=True)
class EvaluationSetup:
    """How an Evaluation set was made: the Engine, its settings and the metric definitions."""

    engine: str
    settings: RefereeSettings
    metric_definitions_version: str


@dataclass(frozen=True)
class ExportedGame:
    """What ``experiment.json`` keeps of a Game once its Turns have been written out."""

    header: JsonObject
    price_table_versions: tuple[str, ...]
    evaluation_setup: EvaluationSetup | None

    @classmethod
    def of(cls, game: GameReadModel, evaluation: EvaluationSet | None) -> "ExportedGame":
        return cls(
            header={
                "id": str(game.id),
                "white_agent_id": str(game.white.id),
                "black_agent_id": str(game.black.id),
                "start_fen": game.start_fen,
                "seed": game.seed,
                "status": game.status,
                "result": game.result,
                "termination": game.termination,
                "forfeit_reason": game.forfeit_reason,
                "started_at": _iso_8601(game.started_at),
                "finished_at": _iso_8601(game.finished_at),
                "evaluated_at": None if evaluation is None else _iso_8601(evaluation.evaluated_at),
            },
            price_table_versions=tuple(game.price_table_versions),
            evaluation_setup=None
            if evaluation is None
            else EvaluationSetup(
                evaluation.engine, evaluation.settings, evaluation.metric_definitions_version
            ),
        )


def experiment_json(
    experiment: ExperimentReadModel,
    harness_versions: Sequence[HarnessVersionEntry],
    games: Sequence[ExportedGame],
    *,
    exported_at: datetime,
) -> JsonObject:
    """The Experiment's configuration and its Games in the order they are played.

    ``evaluation_setups`` and ``price_tables`` list what the exported Games used; each Game names
    its setup by its index in ``evaluation_setups``.
    """
    setups = list(dict.fromkeys(game.evaluation_setup for game in games if game.evaluation_setup))
    prices = sorted({version for game in games for version in game.price_table_versions})
    return {
        "format": EXPORT_BUNDLE_FORMAT,
        "exported_at": _iso_8601(exported_at),
        "id": str(experiment.id),
        "name": experiment.name,
        "spending_cap_usd": str(experiment.spending_cap_usd),
        "agents": [_agent(agent) for agent in experiment.agents],
        "harness_versions": [_harness_version(entry) for entry in harness_versions],
        "opening_suite": _opening_suite(experiment.opening_suite),
        "evaluation_setups": [_evaluation_setup(setup) for setup in setups],
        "price_tables": [_price_table(version) for version in prices],
        "games": [
            {
                **game.header,
                "evaluation_setup": None
                if game.evaluation_setup is None
                else setups.index(game.evaluation_setup),
            }
            for game in games
        ],
    }


def _agent(agent: Agent) -> JsonObject:
    return {
        "id": str(agent.id),
        "name": agent.name,
        "model": agent.model,
        "harness_version_id": str(agent.harness.id),
    }


def _evaluation_setup(setup: EvaluationSetup) -> JsonObject:
    return {
        "engine": setup.engine,
        "referee_settings": asdict(setup.settings),
        "metric_definitions_version": setup.metric_definitions_version,
    }


def _harness_version(entry: HarnessVersionEntry) -> JsonObject:
    """The whole version with its lineage, as ``GET /api/harness-versions/{id}`` serves it."""
    return {
        **asdict(entry.version),
        "id": str(entry.version.id),
        "based_on_id": None if entry.based_on_id is None else str(entry.based_on_id),
        "change_note": entry.change_note,
        "created_at": _iso_8601(entry.created_at),
    }


def _opening_suite(version: str) -> JsonObject:
    suite = opening_suite(version)
    return {
        "version": suite.version,
        "positions": [
            {"name": position.name, "moves_san": list(position.moves_san), "fen": position.fen}
            for position in suite.positions
        ],
    }


def _price_table(version: str) -> JsonObject:
    table = price_table(version)
    return {
        "version": table.version,
        "verified": table.verified,
        "usd_per_million_tokens": {
            model: {
                "input": str(price.input_per_million),
                "output": str(price.output_per_million),
                "reasoning": None
                if price.reasoning_per_million is None
                else str(price.reasoning_per_million),
            }
            for model, price in table.prices.items()
        },
    }


def _iso_8601(time: datetime | None) -> str | None:
    """The time in UTC with a ``Z``, as the API serves it."""
    return None if time is None else time.astimezone(UTC).isoformat().replace("+00:00", "Z")
