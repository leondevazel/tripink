import os

ADMIN = "postgresql://travel:travel@127.0.0.1:5440/travel"
os.environ |= {
    "DATABASE_URL": "postgresql+psycopg://travel:travel@127.0.0.1:5440/travel_test",
    "JWT_SECRET": "test" * 10,
    "KAKAO_CLIENT_ID": "test-client",
    "KAKAO_CLIENT_SECRET": "test-secret",
    "KAKAO_REDIRECT_URI": "http://testserver/auth/kakao/callback",
    "S3_ENDPOINT": "http://127.0.0.1:9440",
    "S3_REGION": "us-east-1",
    "S3_BUCKET": "travel-photos-test",
    "S3_KEY_ID": "travel",
    "S3_SECRET": "travel-local",
}

import psycopg
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import auth
from app.db import engine
from app.main import app
from app.models import User
from app.storage import s3


@pytest.fixture(scope="session", autouse=True)
def database():
    with psycopg.connect(ADMIN, autocommit=True) as db:
        db.execute("drop database if exists travel_test with (force)")
        db.execute("create database travel_test")
    command.upgrade(Config("alembic.ini"), "head")
    if "travel-photos-test" not in [b["Name"] for b in s3.list_buckets()["Buckets"]]:
        s3.create_bucket(Bucket="travel-photos-test")


@pytest.fixture(autouse=True)
def clean():
    yield
    with engine.begin() as db:
        db.execute(text("truncate users, trips, photos, stops, cities, places, events restart identity cascade"))


@pytest.fixture
def client():
    return TestClient(app, follow_redirects=False)


def login_as(kakao_id: str):
    with Session(engine) as db:
        user = User(kakao_id=kakao_id, nickname=kakao_id)
        db.add(user)
        db.commit()
        token = auth.sign("login", auth.timedelta(days=1), sub=str(user.id))
    return TestClient(app, headers={"Authorization": f"Bearer {token}"})


@pytest.fixture
def me():
    return login_as("me")


@pytest.fixture
def other():
    return login_as("other")
