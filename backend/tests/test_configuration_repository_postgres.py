"""The configuration repository lists Experiments as read-model values, not database rows (#106).

Postgres only: the configuration port has no in-memory double and so no contract suite (the Game
repository's contract is in ``test_game_repository_contract.py``).
"""

from kingsturn.adapters.persistence import seed
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.repositories import SqlConfigurationRepository
from kingsturn.application.ports.games import ExperimentReadModel
from kingsturn.domain.harness import Agent, HarnessVersion, ToolCallProtocol


def test_experiments_are_listed_oldest_first_as_read_model_values(database: Database) -> None:
    seed.seed_slice_one(database)

    experiments = SqlConfigurationRepository(database).list_experiments()

    assert [experiment.name for experiment in experiments] == [
        "Slice 1: native-bare-v1 smoke test",
        "Slice 1: native-bare-v2 baseline",
    ]
    assert all(isinstance(experiment, ExperimentReadModel) for experiment in experiments)


def test_an_experiment_lists_its_agents_with_their_harness_version_as_domain_values(
    database: Database,
) -> None:
    seed.seed_slice_one(database)

    [v1, v2] = SqlConfigurationRepository(database).list_experiments()

    assert v1.id == seed.EXPERIMENT_ID
    assert [agent.model for agent in v1.agents] == ["gpt-4.1-mini", "Llama-3.3-70B-Instruct"]
    assert all(isinstance(agent, Agent) for agent in v1.agents)
    harness = v1.agents[0].harness
    assert isinstance(harness, HarnessVersion)
    assert harness.name == "native-bare-v1"
    assert harness.tool_call_protocol is ToolCallProtocol.NATIVE
    assert harness.turn_budget.max_illegal_move_attempts == 3
    assert v2.agents[0].harness.turn_budget.max_illegal_move_attempts == 5
