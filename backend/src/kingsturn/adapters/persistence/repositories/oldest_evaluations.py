"""Which Evaluation set of a Game counts, in the results and the Games list: its oldest (#31)."""

from sqlalchemy import ColumnElement, Subquery, select
from sqlalchemy.dialects.postgresql import distinct_on

from kingsturn.adapters.persistence.tables import EvaluationRow, GameRow


def oldest_evaluations(of_games: ColumnElement[bool]) -> Subquery:
    """The oldest Evaluation set (``id``, ``game_id``) of each of the Games meeting ``of_games``."""
    return (
        select(EvaluationRow.id, EvaluationRow.game_id)
        .join(GameRow, EvaluationRow.game_id == GameRow.id)
        .where(of_games)
        .ext(distinct_on(EvaluationRow.game_id))
        .order_by(EvaluationRow.game_id, EvaluationRow.evaluated_at, EvaluationRow.id)
        .subquery()
    )
