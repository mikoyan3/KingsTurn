"""The check of request text that is stored exactly as it was sent."""

WITHOUT_NUL = r"^[^\x00]*$"
"""The pattern of any text but one with a NUL character, which PostgreSQL cannot store (#348).

A Model's text is stored with NUL replaced and flagged (ADR-0017). A researcher's is refused,
because a prompt is stored exactly as written. As a pattern it is part of the API contract, so the
form checks it too (ADR-0030)."""
