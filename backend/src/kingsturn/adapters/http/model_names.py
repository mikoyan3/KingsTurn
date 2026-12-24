"""A Model's display and short names beside its deployment name, in every Agent reference (#252).

The names are kept with the Lineup (research design §33.6), so a screen never keeps a second list
of them. A Model outside the Lineup has none: both fields are ``null``, and the screen shows the
deployment name.
"""

from collections.abc import Iterable
from typing import Annotated, TypedDict

from pydantic import Field

from kingsturn.domain.lineup import LineupModel, lineup_model

# Not a ``type`` statement: Pydantic would publish it as a named schema, changing the API.
ModelDisplayName = Annotated[
    str | None,
    Field(
        description="The Model's name on screen, e.g. ``GPT-4.1 mini``; ``null`` for a Model "
        "outside the Lineup, which is shown by its deployment name."
    ),
]
# Not a ``type`` statement: Pydantic would publish it as a named schema, changing the API.
ModelShortName = Annotated[
    str | None,
    Field(
        description="The Model's name where space is tight, e.g. ``GPT``; ``null`` for a Model "
        "outside the Lineup."
    ),
]


class ModelNames(TypedDict):
    model_display_name: str | None
    model_short_name: str | None


def model_names(model: str, lineup: Iterable[LineupModel]) -> ModelNames:
    """The display and short names of ``model``, by its deployment name; ``None`` outside the
    Lineup."""
    found = lineup_model(lineup, model)
    return ModelNames(
        model_display_name=None if found is None else found.display_name,
        model_short_name=None if found is None else found.short_name,
    )
