"""What the API's lifespan releases at shutdown (#164, audit PY-14)."""

import httpx
from fastapi.testclient import TestClient

from kingsturn.adapters.providers.foundry import FoundryModelClient
from kingsturn.composition import AppDependencies
from kingsturn.config import Settings
from kingsturn.main import create_app


def test_the_foundry_http_client_is_closed_at_shutdown() -> None:
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(500)))
    model_client = FoundryModelClient(
        endpoint="https://foundry.example", api_key="test-key", http_client=http
    )
    app = create_app(Settings(), AppDependencies(model_client=model_client))

    with TestClient(app):
        assert not http.is_closed

    assert http.is_closed
