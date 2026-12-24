"""Queueing Games is safe to retry (#166, ADR-0031): the ``Idempotency-Key`` header.

``POST /api/games`` and ``POST /api/experiments/{id}/game-pairs`` take an optional
``Idempotency-Key``. A request repeated with the same key queues nothing and answers what the first
one answered; a different key queues again. Reusing a key for a different request is refused with
422 ``idempotency_key_reused``.
"""

import threading
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest

from app_client import (
    AppClient,
    app_client,
    game_between,
    post_game_pairs,
    queue_status,
    seeded,
    stop_after_current,
)
from fakes import FakeModelClient
from kingsturn.adapters.http.games import StartGameRequest
from kingsturn.adapters.http.queue import QueueGamePairsRequest
from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.seed import seed_slice_one
from kingsturn.application.ports.json_value import JsonObject, JsonValue

type Answer = tuple[int, dict[str, Any]]
"""A response's status code and JSON body."""
START_TIMEOUT_SECONDS = 10
"""A bound only: a sender that never starts would otherwise leave the others waiting for good."""


@pytest.fixture
def api(database: Database) -> Iterator[AppClient]:
    seed_slice_one(database)
    with app_client(database, FakeModelClient()) as client:
        # Nothing is played, so every queued Game stays queued and is counted.
        stop_after_current(client)
        yield client


def game_body(api: AppClient) -> dict[str, str]:
    experiment = seeded(api)
    first, second = experiment["agents"]
    return game_between(first["id"], second["id"], experiment["id"])


def send_game(api: AppClient, key: str, body: dict[str, str]) -> Answer:
    response = api.post("/api/games", json=body, headers={"Idempotency-Key": key})
    return response.status_code, response.json()


def send_pairs(api: AppClient, experiment_id: str, key: str, body: JsonObject) -> Answer:
    response = post_game_pairs(api, experiment_id, body, headers={"Idempotency-Key": key})
    return response.status_code, response.json()


def post_pairs(api: AppClient, key: str, pairs: int = 1) -> Answer:
    return send_pairs(api, seeded(api)["id"], key, {"pairs": pairs})


def another_experiment(api: AppClient) -> str:
    """The id of a second Experiment with the seeded one's Agents.

    ``seeded`` cannot tell the two apart, so read what it gives before calling this.
    """
    agents = [
        {"model": agent["model"], "harness_version_id": agent["harness_version"]["id"]}
        for agent in seeded(api)["agents"]
    ]
    response = api.post("/api/experiments", json={"name": "Same Agents", "agents": agents})
    assert response.status_code == 201, response.text
    experiment_id: str = response.json()["id"]
    return experiment_id


def test_the_same_key_twice_queues_one_game_and_answers_the_first_response(
    api: AppClient,
) -> None:
    body = game_body(api)

    first = send_game(api, "retry-me", body)
    again = send_game(api, "retry-me", body)

    assert first[0] == 201, first
    assert again == first
    assert queue_status(api)["queued"] == 1


def test_a_different_key_queues_another_game(api: AppClient) -> None:
    body = game_body(api)

    (first_status, first), (second_status, second) = (
        send_game(api, "first-click", body),
        send_game(api, "second-click", body),
    )

    assert (first_status, second_status) == (201, 201)
    assert first["id"] != second["id"]
    assert queue_status(api)["queued"] == 2


def test_game_pairs_sent_twice_with_one_key_are_queued_once(api: AppClient) -> None:
    first = post_pairs(api, "queue-pairs-once")
    again = post_pairs(api, "queue-pairs-once")

    assert first[0] == 201, first
    assert again == first
    assert queue_status(api)["queued"] == 2  # one pair: two Games


def test_a_key_sent_again_with_another_request_is_refused_and_queues_nothing(
    api: AppClient,
) -> None:
    assert post_pairs(api, "used-once", pairs=1)[0] == 201

    status, problem = post_pairs(api, "used-once", pairs=2)

    assert (status, problem["code"]) == (422, "idempotency_key_reused")
    assert queue_status(api)["queued"] == 2  # only the first request's pair


# The fingerprint is built from fields listed by hand (``application/game_queue.py``). The next two
# tests take their fields from the request models, so a new field fails until it is part of it.
@pytest.mark.parametrize("field", sorted(StartGameRequest.model_fields))
def test_a_key_sent_again_with_one_field_of_a_game_changed_is_refused(
    api: AppClient, field: str
) -> None:
    body = game_body(api)
    assert send_game(api, "one-click", body)[0] == 201
    changes = {
        "experiment_id": another_experiment(api),
        "white_agent_id": body["black_agent_id"],
        "black_agent_id": body["white_agent_id"],
    }

    status, problem = send_game(api, "one-click", body | {field: changes[field]})

    assert (status, problem.get("code")) == (422, "idempotency_key_reused"), problem


@pytest.mark.parametrize("field", ["experiment_id", *sorted(QueueGamePairsRequest.model_fields)])
def test_a_key_sent_again_with_one_part_of_a_game_pairs_request_changed_is_refused(
    api: AppClient, field: str
) -> None:
    experiment = seeded(api)
    assert send_pairs(api, experiment["id"], "one-click", {"pairs": 1})[0] == 201
    changes: dict[str, JsonValue] = {
        "experiment_id": another_experiment(api),
        "pairs": 2,
        "agent_ids": [agent["id"] for agent in experiment["agents"]],
    }
    request: dict[str, JsonValue] = {"experiment_id": experiment["id"], "pairs": 1}
    request[field] = changes[field]
    experiment_id = str(request.pop("experiment_id"))

    status, problem = send_pairs(api, experiment_id, "one-click", request)

    assert (status, problem.get("code")) == (422, "idempotency_key_reused"), problem


def test_a_key_used_for_game_pairs_is_refused_for_a_single_game(api: AppClient) -> None:
    assert post_pairs(api, "one-action", pairs=1)[0] == 201

    status, problem = send_game(api, "one-action", game_body(api))

    assert (status, problem["code"]) == (422, "idempotency_key_reused")
    assert queue_status(api)["queued"] == 2  # only the pair


def test_requests_sent_at_once_with_one_key_queue_once(api: AppClient) -> None:
    body = game_body(api)
    at_once = 6
    barrier = threading.Barrier(at_once, timeout=START_TIMEOUT_SECONDS)

    def send(_: int) -> Answer:
        barrier.wait()
        return send_game(api, "double-click", body)

    with ThreadPoolExecutor(at_once) as pool:
        answers = list(pool.map(send, range(at_once)))

    assert answers == [answers[0]] * at_once
    assert answers[0][0] == 201
    assert queue_status(api)["queued"] == 1
