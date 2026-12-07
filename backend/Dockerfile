# syntax=docker/dockerfile:1
# KingsTurn backend image.
#   target "dev"     -> local development with dev dependencies and hot reload (compose.yaml)
#   target "runtime" -> slim production image (default; deployed to Azure Container Apps)

ARG PYTHON_VERSION=3.13
# The Referee's Engine, pinned (#125, ADR-0023). Debian bookworm's package, verified by apt.
ARG STOCKFISH_VERSION=15.1-4

# ---------- build: resolve dependencies into /app/.venv with uv ----------
FROM ghcr.io/astral-sh/uv:python${PYTHON_VERSION}-bookworm-slim AS build
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0
WORKDIR /app
# Dependencies first (cached layer), project code second.
RUN --mount=type=cache,target=/root/.cache/uv \
    --mount=type=bind,source=uv.lock,target=uv.lock \
    --mount=type=bind,source=pyproject.toml,target=pyproject.toml \
    uv sync --locked --no-install-project --no-dev
COPY . /app
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --no-editable

# ---------- dev: adds dev tools, project installed editable for live reload ----------
FROM build AS dev
# The Referee's Engine (#125, ADR-0023): the same pinned Debian package as the runtime image.
ARG STOCKFISH_VERSION
RUN apt-get update  && apt-get install --yes --no-install-recommends "stockfish=${STOCKFISH_VERSION}"  && rm -rf /var/lib/apt/lists/*
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1
EXPOSE 8000
CMD ["uvicorn", "kingsturn.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload", "--reload-dir", "/app/src"]

# ---------- runtime: only the virtualenv, non-root ----------
FROM python:${PYTHON_VERSION}-slim-bookworm AS runtime
ARG STOCKFISH_VERSION
RUN apt-get update  && apt-get install --yes --no-install-recommends "stockfish=${STOCKFISH_VERSION}"  && rm -rf /var/lib/apt/lists/*
RUN groupadd --system --gid 10001 app \
 && useradd --system --uid 10001 --gid app --no-create-home app
WORKDIR /app
COPY --from=build --chown=app:app /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2).status == 200 else 1)"]
CMD ["uvicorn", "kingsturn.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
