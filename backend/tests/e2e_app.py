"""The app the browser end-to-end tests run against: ``uvicorn e2e_app:app --app-dir tests`` (#202).

It is the production app, with the Model replaced by a fake that plays Fool's mate: no test spends
tokens. Started by ``compose.e2e.yaml``; it lives with the tests, so the runtime image has no fake.
"""

import asyncio
from dataclasses import replace

import chess

from fakes import FakeModelClient, Reply, submit_move
from kingsturn.application.ports.model_client import (
    ModelRequest,
    ModelResponse,
    ToolResultMessage,
    UserMessage,
)
from kingsturn.composition import AppDependencies
from kingsturn.config import get_settings
from kingsturn.domain.referee import RefereeSettings
from kingsturn.main import create_app
from known_games import FOOLS_MATE, FOOLS_MATE_UCI, fen_after

SECONDS_PER_MODEL_CALL = 1.5
"""Makes a Game last several of the Game viewer's polls (2.5 s), so a browser can watch it."""

ILLEGAL_FIRST_ATTEMPT = "e2e5"
"""White's first try in every Game, refused by the rules: its ghost arrow and trace are shown."""

MOVES_BY_FEN = {fen_after(*FOOLS_MATE_UCI[:ply]): move for ply, move in enumerate(FOOLS_MATE)}


class FoolsMateModel:
    """A ``ModelClient`` that plays Fool's mate for both sides, from the position it is told."""

    async def complete(self, request: ModelRequest) -> ModelResponse:
        await asyncio.sleep(SECONDS_PER_MODEL_CALL)
        return await FakeModelClient([_reply(request)]).complete(request)


def _reply(request: ModelRequest) -> Reply:
    [turn_message] = [m.content for m in request.messages if isinstance(m, UserMessage)]
    [(fen, move)] = [(fen, move) for fen, move in MOVES_BY_FEN.items() if fen in turn_message]
    first_call = not any(isinstance(m, ToolResultMessage) for m in request.messages)
    if fen == chess.STARTING_FEN and first_call:
        return submit_move(ILLEGAL_FIRST_ATTEMPT)
    return submit_move(move)


_settings = get_settings()
app = create_app(
    _settings,
    replace(
        AppDependencies.from_settings(_settings),
        model_client=FoolsMateModel(),
        # The real Engine, with a short search: the next Game starts once the last is evaluated.
        referee_settings=RefereeSettings(nodes=50_000, hash_mb=16),
    ),
)
