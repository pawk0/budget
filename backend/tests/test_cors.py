from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient


def test_cors_middleware_logic():
    """
    Test that CORSMiddleware behaves as expected when given a specific list of origins.
    This validates the configuration pattern used in main.py.
    """
    demo_app = FastAPI()
    allowed_origins = ["http://localhost:3000", "https://app.example.com"]
    demo_app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @demo_app.get("/")
    def read_root():
        return {"Hello": "World"}

    client = TestClient(demo_app)

    # 1. Test allowed origin
    response = client.options(
        "/",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert response.headers.get("access-control-allow-credentials") == "true"

    # 2. Test another allowed origin
    response = client.options(
        "/",
        headers={
            "Origin": "https://app.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "https://app.example.com"

    # 3. Test denied origin
    response = client.options(
        "/",
        headers={
            "Origin": "http://evil.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    # Starlette CORSMiddleware returns 400 "Invalid CORS request" for disallowed origins in preflight
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_config_parsing_logic():
    """
    Test the parsing logic used in config.py for BACKEND_CORS_ORIGINS.
    """

    def parse_origins(env_val: str):
        return [origin.strip() for origin in env_val.split(",") if origin.strip()]

    assert parse_origins("http://localhost:3000,https://example.com") == [
        "http://localhost:3000",
        "https://example.com",
    ]
    assert parse_origins(" http://localhost:3000 ,  https://example.com  ") == [
        "http://localhost:3000",
        "https://example.com",
    ]
    assert parse_origins("") == []
    assert parse_origins(",") == []
    assert parse_origins("http://localhost:3000") == ["http://localhost:3000"]
