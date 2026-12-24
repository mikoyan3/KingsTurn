"""What an Experiment's mini matches need of its Games beyond a summary (#217).

Each part is one query for all the Games asked for, so the number of queries does not grow with the
number of Games (API-4).
"""

from collections.abc import Collection
from uuid import UUID

import chess
from sqlalchemy import case, func, select
from sqlalchemy.dialects.postgresql import aggregate_order_by, distinct_on
from sqlalchemy.orm import Session

from kingsturn.adapters.persistence.repositories.oldest_evaluations import oldest_evaluations
from kingsturn.adapters.persistence.tables import GameRow, MoveEvaluationRow, TurnRow
from kingsturn.application.ports.experiments import GameJudgement
from kingsturn.domain.chess_rules import replay
from kingsturn.domain.games import ListedSeats, game_pair_numbers
from kingsturn.domain.sides import color_name

# The decimals ``GameJudgement.winning_chances`` are given to.
_CHANCES_DECIMALS = 4


def pairs_by_game(session: Session, experiment_id: UUID) -> dict[UUID, int | None]:
    """The Game pair number of every Game of the Experiment.

    Read from all of its Games, not a page of them: a pair can span two pages.
    """
    rows = session.execute(
        select(GameRow.id, GameRow.white_agent_id, GameRow.black_agent_id, GameRow.start_fen)
        .where(GameRow.experiment_id == experiment_id)
        .order_by(GameRow.queue_number)
    ).all()
    numbers = game_pair_numbers([ListedSeats(white, black, fen) for _, white, black, fen in rows])
    return dict(zip((row.id for row in rows), numbers, strict=True))


def positions(session: Session, game_ids: Collection[UUID]) -> dict[UUID, str]:
    """The position (FEN) after the last stored Move of each Game that has a stored Turn."""
    last_turns = session.execute(
        select(TurnRow.game_id, TurnRow.fen_before, TurnRow.move_uci)
        .where(TurnRow.game_id.in_(game_ids))
        .ext(distinct_on(TurnRow.game_id))
        .order_by(TurnRow.game_id, TurnRow.ply.desc())
    )
    # A Turn that ended without a Move left the position as it was.
    return {
        game_id: replay(fen_before, [move_uci] if move_uci else []).fen()
        for game_id, fen_before, move_uci in last_turns
    }


def judgements(session: Session, game_ids: Collection[UUID]) -> dict[UUID, GameJudgement]:
    """The judgement of each Game that has an Evaluation set, from its oldest one."""
    oldest = oldest_evaluations(GameRow.id.in_(game_ids))
    by_white = MoveEvaluationRow.color == color_name(chess.WHITE)
    after = MoveEvaluationRow.winning_chances_after
    rows = session.execute(
        select(
            oldest.c.game_id,
            func.avg(MoveEvaluationRow.accuracy).filter(by_white),
            func.avg(MoveEvaluationRow.accuracy).filter(~by_white),
            func.array_agg(
                aggregate_order_by(case((by_white, after), else_=-after), MoveEvaluationRow.ply)
            ).filter(MoveEvaluationRow.ply.is_not(None)),
        )
        .select_from(oldest)
        # Outer: a Game forfeited before its first Move has a set without Moves.
        .outerjoin(MoveEvaluationRow, MoveEvaluationRow.evaluation_id == oldest.c.id)
        .group_by(oldest.c.game_id)
    )
    return {
        game_id: GameJudgement(
            white_accuracy=white,
            black_accuracy=black,
            winning_chances=tuple(round(value, _CHANCES_DECIMALS) for value in chances or ()),
        )
        for game_id, white, black, chances in rows
    }
