"""The check of request text that is stored exactly as it was sent."""

from pydantic import AfterValidator


def _refuse_nul(text: str) -> str:
    if "\x00" in text:
        raise ValueError("must not contain a NUL character")
    return text


WITHOUT_NUL = AfterValidator(_refuse_nul)
"""For ``Annotated[str, <its lengths>, WITHOUT_NUL]``: PostgreSQL cannot store NUL.

A Model's text is stored with NUL replaced and flagged (ADR-0017). A researcher's is refused,
because a prompt is stored exactly as written. It stands last, so that the lengths stay in the API
contract."""
