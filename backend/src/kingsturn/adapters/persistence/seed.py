"""Slice 1's seeded configuration: two Harness versions, four Agents, two Experiments (#18, #81).

- ``native-bare-v1`` (limit of 3 Illegal move attempts per Turn) with its two Agents, in the
  Experiment "Slice 1: native-bare-v1 smoke test". The first real Game (#69) was played here.
- ``native-bare-v2`` (limit of 5, and a system prompt that says "Five") with its two Agents, in a
  separate Experiment "Slice 1: native-bare-v2 baseline". Kept apart because Ratings and metrics are
  per Experiment: the v1 Agents' pre-baseline Games must not be pooled with the baseline.

Idempotent and upgrading: rows are inserted under fixed ids only if missing, so it runs after every
migration (``python -m kingsturn.adapters.persistence.migrations``) and in tests, and a database
seeded with v1 only gains the v2 rows. A seeded row is never modified here: a change is a new
Harness version (ADR-0006).
"""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.orm import Session

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import AgentRow, ExperimentRow, HarnessVersionRow
from kingsturn.domain.spending import DEFAULT_EXPERIMENT_SPENDING_CAP_USD

EXPERIMENT_ID = UUID("00000000-0000-4000-8000-000000000001")
HARNESS_VERSION_ID = UUID("00000000-0000-4000-8000-000000000101")
AGENT_IDS = {
    "gpt-4.1-mini": UUID("00000000-0000-4000-8000-000000000201"),
    "Llama-3.3-70B-Instruct": UUID("00000000-0000-4000-8000-000000000202"),
}
SEEDED_AT = datetime(2026, 12, 4, tzinfo=UTC)

V2_EXPERIMENT_ID = UUID("00000000-0000-4000-8000-000000000002")
V2_HARNESS_VERSION_ID = UUID("00000000-0000-4000-8000-000000000102")
V2_AGENT_IDS = {
    "gpt-4.1-mini": UUID("00000000-0000-4000-8000-000000000203"),
    "Llama-3.3-70B-Instruct": UUID("00000000-0000-4000-8000-000000000204"),
}
V2_SEEDED_AT = datetime(2026, 12, 6, tzinfo=UTC)

HARNESS_NAME = "native-bare-v1"
V2_HARNESS_NAME = "native-bare-v2"

SYSTEM_PROMPT = (
    "You are playing a game of chess against another AI agent.\n"
    "On each turn you are told the position. Choose one legal move and submit it by calling the "
    "submit_move tool, in SAN (e.g. Nf3) or UCI (e.g. g1f3).\n"
    "If a move is illegal you are told why and may try again. Three illegal moves in one turn lose "
    "the game."
)

TURN_MESSAGE_TEMPLATE = (
    "Position (FEN): {fen}\n"
    "You play {side_to_move}. It is move {move_number}.\n"
    "Your opponent's last move: {opponent_last_move}.\n"
    "Submit your move with the submit_move tool."
)

V2_SYSTEM_PROMPT = SYSTEM_PROMPT.replace("Three illegal moves", "Five illegal moves")

V1_CHANGE_NOTE = "The first Harness version (Slice 1)."
V2_CHANGE_NOTE = (
    "Raised the Illegal move attempt limit from 3 to 5, and the system prompt with it, "
    "for the baseline."
)

NO_TOOL_CALL_REMINDER = "You did not call a tool. Submit your move by calling the submit_move tool."


def seed_slice_one(database: Database) -> None:
    """Insert the Slice 1 configuration (both Harness versions) where it is missing."""
    with database.sessions() as session, session.begin():
        _seed(
            session,
            experiment_id=EXPERIMENT_ID,
            experiment_name="Slice 1: native-bare-v1 smoke test",
            seeded_at=SEEDED_AT,
            harness_id=HARNESS_VERSION_ID,
            harness_name=HARNESS_NAME,
            system_prompt=SYSTEM_PROMPT,
            max_illegal_move_attempts=3,
            agent_ids=AGENT_IDS,
            change_note=V1_CHANGE_NOTE,
            based_on_id=None,
        )
        _seed(
            session,
            experiment_id=V2_EXPERIMENT_ID,
            experiment_name="Slice 1: native-bare-v2 baseline",
            seeded_at=V2_SEEDED_AT,
            harness_id=V2_HARNESS_VERSION_ID,
            harness_name=V2_HARNESS_NAME,
            system_prompt=V2_SYSTEM_PROMPT,
            max_illegal_move_attempts=5,
            agent_ids=V2_AGENT_IDS,
            change_note=V2_CHANGE_NOTE,
            based_on_id=HARNESS_VERSION_ID,
        )


def _seed(
    session: Session,
    *,
    experiment_id: UUID,
    experiment_name: str,
    seeded_at: datetime,
    harness_id: UUID,
    harness_name: str,
    system_prompt: str,
    max_illegal_move_attempts: int,
    agent_ids: dict[str, UUID],
    change_note: str,
    based_on_id: UUID | None,
) -> None:
    if session.get(HarnessVersionRow, harness_id) is None:
        session.add(
            _harness_version_row(
                seeded_at=seeded_at,
                harness_id=harness_id,
                harness_name=harness_name,
                system_prompt=system_prompt,
                max_illegal_move_attempts=max_illegal_move_attempts,
                change_note=change_note,
                based_on_id=based_on_id,
            )
        )
    agents = [
        _agent_row(session, agent_id, model, harness_id, harness_name)
        for model, agent_id in agent_ids.items()
    ]
    if session.get(ExperimentRow, experiment_id) is None:
        session.add(
            ExperimentRow(
                id=experiment_id,
                name=experiment_name,
                created_at=seeded_at,
                agents=agents,
                spending_cap_usd=DEFAULT_EXPERIMENT_SPENDING_CAP_USD,
            )
        )


def _harness_version_row(
    *,
    seeded_at: datetime,
    harness_id: UUID,
    harness_name: str,
    system_prompt: str,
    max_illegal_move_attempts: int,
    change_note: str,
    based_on_id: UUID | None,
) -> HarnessVersionRow:
    """A seeded Harness version: the two differ only in what the parameters give."""
    return HarnessVersionRow(
        id=harness_id,
        name=harness_name,
        system_prompt=system_prompt,
        turn_message_template=TURN_MESSAGE_TEMPLATE,
        no_tool_call_reminder=NO_TOOL_CALL_REMINDER,
        tool_set="bare",
        tools=["submit_move"],
        tool_call_protocol="native",
        temperature=1.0,
        reasoning_effort=None,
        max_model_calls=15,
        max_output_tokens=8000,
        max_illegal_move_attempts=max_illegal_move_attempts,
        max_malformed_tool_calls=3,
        max_note_chars=500,
        created_at=seeded_at,
        based_on_id=based_on_id,
        change_note=change_note,
    )


def _agent_row(
    session: Session, agent_id: UUID, model: str, harness_id: UUID, harness_name: str
) -> AgentRow:
    """The seeded Agent, added to ``session`` if the database does not have it yet."""
    agent = session.get(AgentRow, agent_id)
    if agent is None:
        agent = AgentRow(
            id=agent_id,
            name=f"{model} · {harness_name}",
            model=model,
            harness_version_id=harness_id,
        )
        session.add(agent)
    return agent
