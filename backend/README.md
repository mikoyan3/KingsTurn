# KingsTurn backend

Python 3.13 · FastAPI · uv. Architecture and conventions: [`../docs/architecture/README.md`](../docs/architecture/README.md).

```bash
# inside Docker (no host Python needed)
docker compose up api                       # http://localhost:8000/docs
docker compose run --rm api uv run pytest

# or on the host, with uv installed
uv sync
uv run uvicorn kingsturn.main:app --reload
uv run pytest
uv run ruff check . && uv run ruff format --check . && uv run mypy
```
