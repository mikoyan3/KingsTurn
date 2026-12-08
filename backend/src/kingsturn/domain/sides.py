"""How KingsTurn names a side (White or Black): one rule for every text and record (#168)."""

import chess


def color_name(color: chess.Color) -> str:
    """``"white"`` or ``"black"``: the colour a Turn and an Evaluated move are recorded with."""
    return chess.COLOR_NAMES[color]


def side_name(color: chess.Color) -> str:
    """``"White"`` or ``"Black"``: the side as texts the Model reads name it."""
    return color_name(color).capitalize()
