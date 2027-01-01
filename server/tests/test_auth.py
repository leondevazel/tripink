from base64 import urlsafe_b64encode
from hashlib import sha256
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from app import auth

VERIFIER = "a-secret-only-the-app-knows"
CHALLENGE = urlsafe_b64encode(sha256(VERIFIER.encode()).digest()).rstrip(b"=").decode()


def query_of(response):
    return {name: values[0] for name, values in parse_qs(urlparse(response.headers["location"]).query).items()}


def ticket_from(client, code="kakao-code"):
    state = query_of(client.get("/auth/kakao/start", params={"challenge": CHALLENGE}))["state"]
    return query_of(client.get("/auth/kakao/callback", params={"state": state, "code": code}))["ticket"]


@pytest.fixture
def kakao(monkeypatch):
    sent = {}

    def post(url, data):
        sent.update(data)
        request = httpx.Request("POST", url)
        if data["code"] == "used":
            return httpx.Response(400, json={"error": "invalid_grant"}, request=request)
        return httpx.Response(200, json={"access_token": "kakao-token"}, request=request)

    def get(url, headers):
        assert headers["Authorization"] == "Bearer kakao-token"
        me = {"id": 1234567890, "kakao_account": {"profile": {"nickname": sent["code"]}}}
        return httpx.Response(200, json=me, request=httpx.Request("GET", url))

    monkeypatch.setattr(auth.httpx, "post", post)
    monkeypatch.setattr(auth.httpx, "get", get)
    return sent


def test_start_sends_user_to_kakao(client):
    response = client.get("/auth/kakao/start", params={"challenge": CHALLENGE})
    assert response.headers["location"].startswith("https://kauth.kakao.com/oauth/authorize?")
    assert query_of(response)["client_id"] == "test-client"
    assert query_of(response)["redirect_uri"] == "http://testserver/auth/kakao/callback"


def test_login_makes_one_user_and_updates_nickname(client, kakao):
    first = client.post("/auth/kakao", json={"ticket": ticket_from(client, "첫 이름"), "verifier": VERIFIER})
    assert first.status_code == 200
    assert kakao["client_secret"] == "test-secret"
    headers = {"Authorization": f"Bearer {first.json()['token']}"}
    trip = {"app_id": "a1", "title": "오사카", "start_date": "2026-11-20", "end_date": "2026-11-22"}
    assert client.post("/trips", json=trip, headers=headers).status_code == 201

    again = client.post("/auth/kakao", json={"ticket": ticket_from(client, "새 이름"), "verifier": VERIFIER})
    assert again.json()["nickname"] == "새 이름"
    trips = client.get("/trips", headers={"Authorization": f"Bearer {again.json()['token']}"}).json()
    assert [t["title"] for t in trips] == ["오사카"]


def test_stolen_ticket_is_useless_without_verifier(client, kakao):
    response = client.post("/auth/kakao", json={"ticket": ticket_from(client), "verifier": "guess"})
    assert response.status_code == 401
    assert kakao == {}


def test_failed_or_cancelled_login(client, kakao):
    used = client.post("/auth/kakao", json={"ticket": ticket_from(client, "used"), "verifier": VERIFIER})
    assert used.status_code == 502
    cancelled = client.get("/auth/kakao/callback", params={"error": "access_denied"})
    assert cancelled.headers["location"] == "travelmap://login?error=cancelled"
    assert client.get("/auth/kakao/callback", params={"state": "fake", "code": "x"}).status_code == 401


def test_other_signed_papers_are_not_logins(client):
    for token in ["nonsense", ticket_from(client), auth.sign("login", auth.timedelta(seconds=-1), sub="1")]:
        assert client.get("/trips", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    assert client.get("/trips").status_code == 401


def test_without_login(client):
    response = client.get("/trips")
    assert response.status_code == 401
    assert response.json() == {"detail": "다시 로그인해 주세요"}
    assert client.get("/trips", headers={"Accept-Language": "en"}).json() == {"detail": "Please log in again"}
