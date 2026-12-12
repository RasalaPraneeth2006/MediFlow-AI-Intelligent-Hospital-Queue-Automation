import os
import tempfile

_db_dir = tempfile.mkdtemp(prefix="mediflow-test-")
os.environ["MEDIFLOW_DATABASE_URL"] = f"sqlite:///{_db_dir}/test.db"
os.environ["MEDIFLOW_DEMO_MODE"] = "true"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import DEMO_PASSWORD, seed  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    yield


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def login(client):
    def _login(username: str) -> dict:
        r = client.post("/api/v1/auth/staff/login", json={"username": username, "password": DEMO_PASSWORD})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    return _login


@pytest.fixture
def patient_login(client):
    def _login(phone: str, name: str | None = None) -> dict:
        r = client.post("/api/v1/auth/patient/otp/request", json={"phone": phone})
        assert r.status_code == 200, r.text
        body = {"phone": phone, "otp": r.json()["demo_otp"]}
        if name:
            body["full_name"] = name
        r = client.post("/api/v1/auth/patient/otp/verify", json=body)
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    return _login
