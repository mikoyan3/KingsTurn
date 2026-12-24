"""The fake Model's own behaviour beyond the shared contract: scripts and recorded requests."""

import pytest

from fakes import FakeModelClient, Reply, ScriptExhausted, submit_move
from kingsturn.application.ports.model_client import ModelRequest, UserMessage

pytestmark = pytest.mark.anyio

REQUEST = ModelRequest(model="fake", messages=(UserMessage("Your move."),))
SECOND_REQUEST = ModelRequest(model="fake", messages=(UserMessage("Your move again."),))


async def test_requests_are_recorded_in_order() -> None:
    fake = FakeModelClient([Reply(content="a"), Reply(content="b")])

    await fake.complete(REQUEST)
    await fake.complete(SECOND_REQUEST)

    assert fake.requests == [REQUEST, SECOND_REQUEST]


async def test_each_call_takes_the_next_item_of_the_script() -> None:
    fake = FakeModelClient([Reply(content="a"), Reply(content="b")])

    first = await fake.complete(REQUEST)
    second = await fake.complete(REQUEST)

    assert (first.content, second.content) == ("a", "b")
    assert fake.remaining == 0


async def test_a_script_item_can_answer_from_the_request() -> None:
    fake = FakeModelClient([lambda request: Reply(content=request.messages[0].content)])

    response = await fake.complete(REQUEST)

    assert response.content == "Your move."


async def test_more_calls_than_scripted_fail_loudly() -> None:
    fake = FakeModelClient()

    with pytest.raises(ScriptExhausted):
        await fake.complete(REQUEST)


async def test_identical_requests_have_identical_raw_requests() -> None:
    fake = FakeModelClient([submit_move("e4"), submit_move("e4")])

    first = await fake.complete(REQUEST)
    second = await fake.complete(REQUEST)

    assert first.raw_request == second.raw_request
