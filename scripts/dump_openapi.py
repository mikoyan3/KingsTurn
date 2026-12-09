"""Write the API's OpenAPI document, the source of the frontend's generated API client (ADR-0030).

The document is FastAPI's, built from the app's routes and Pydantic models without a database, a
Model client or a request: ``create_app().openapi()``. ``npm run generate:api`` (in frontend/) calls
this script and then generates the types and Zod schemas from its output.

Usage (from backend/, so the kingsturn package is importable):

    uv run python ../scripts/dump_openapi.py ../frontend/openapi.json
"""

import json
import sys
from pathlib import Path

from kingsturn.config import Settings
from kingsturn.main import create_app


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        print("usage: dump_openapi.py <output.json>", file=sys.stderr)
        return 2
    # Settings fixed here, not read from the environment, so a developer's .env cannot change the
    # document: none of these settings adds or removes a route.
    app = create_app(Settings(database_url=None, foundry_endpoint=None, foundry_api_key=None))
    document = json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"
    Path(argv[0]).write_text(document, encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
