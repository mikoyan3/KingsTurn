"""Slice 1's seeded configuration: one Experiment, one Harness version, two Agents (#18).

Idempotent: rows are inserted under fixed ids only if missing, so it runs after every migration
(``python -m kingsturn.adapters.persistence.migrations``) and in tests. A seeded Harness version is
never changed here: a change is a new Harness version (ADR-0006).
"""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.orm import Session

from kingsturn.adapters.persistence.database import Database
from kingsturn.adapters.persistence.tables import AgentRow, ExperimentRow, HarnessVersionRow

EXPERIMENT_ID = UUID("00000000-0000-4000-8000-000000000001")
HARNESS_VERSION_ID = UUID("00000000-0000-4000-8000-000000000101")
AGENT_IDS = {
    "gpt-4.1-mini": UUID("00000000-0000-4000-8000-000000000201"),
    "Llama-3.3-70B-Instruct": UUID("00000000-0000-4000-8000-000000000202"),
}
SEEDED_AT = datetime(2026, 12, 4, tzinfo=UTC)

HARNESS_NAME = "native-bare-v1"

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

NO_TOOL_CALL_REMINDER = "You did not call a tool. Submit your move by calling the submit_move tool."


def seed_slice_one(database: Database) -> None:
    """Insert the Slice 1 configuration where it is missing."""
    with Session(database.engine) as session, session.begin():
        harness = session.get(HarnessVersionRow, HARNESS_VERSION_ID)
        if harness is None:
            harness = HarnessVersionRow(
                id=HARNESS_VERSION_ID,
                name=HARNESS_NAME,
                system_prompt=SYSTEM_PROMPT,
                turn_message_template=TURN_MESSAGE_TEMPLATE,
                no_tool_call_reminder=NO_TOOL_CALL_REMINDER,
                tool_set="bare",
                tool_call_protocol="native",
                temperature=1.0,
                reasoning_effort=None,
                max_model_calls=15,
                max_output_tokens=8000,
                max_illegal_move_attempts=3,
                max_malformed_tool_calls=3,
                max_note_chars=500,
                created_at=SEEDED_AT,
            )
            session.add(harness)
        agents = []
        for model, agent_id in AGENT_IDS.items():
            agent = session.get(AgentRow, agent_id)
            if agent is None:
                agent = AgentRow(
                    id=agent_id,
                    name=f"{model} · {HARNESS_NAME}",
                    model=model,
                    harness_version_id=HARNESS_VERSION_ID,
                )
                session.add(agent)
            agents.append(agent)
        if session.get(ExperimentRow, EXPERIMENT_ID) is None:
            session.add(
                ExperimentRow(
                    id=EXPERIMENT_ID,
                    name="Slice 1: native-bare-v1 smoke test",
                    created_at=SEEDED_AT,
                    agents=agents,
                )
            )
