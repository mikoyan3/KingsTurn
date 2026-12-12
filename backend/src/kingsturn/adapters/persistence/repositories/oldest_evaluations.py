"""Which Evaluation set of a Game counts, in the results and the Games list: its oldest (#31)."""

from sqlalchemy import ColumnElement, Subquery, func, select

from kingsturn.adapters.persistence.tables import EvaluationRow, GameRow


def oldest_evaluations(of_games: ColumnElement[bool]) -> Subquery:
    """The Evaluation sets of the Games meeting ``of_games``, ``rank`` 1 for each Game's oldest."""
    return (
        select(
            EvaluationRow.id,
            EvaluationRow.game_id,
            func.row_number()
            .over(
                partition_by=EvaluationRow.game_id,
                order_by=(EvaluationRow.evaluated_at, EvaluationRow.id),
            )
            .label("rank"),
        )
        .join(GameRow, EvaluationRow.game_id == GameRow.id)
        .where(of_games)
        .subquery()
    )
