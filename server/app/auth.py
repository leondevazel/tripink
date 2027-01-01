from base64 import urlsafe_b64encode
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import compare_digest
from typing import Annotated
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, Query
from fastapi.responses import RedirectResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import User
from app.words import WORDS, Lang, Problem

KAKAO = "https://kauth.kakao.com/oauth"
APP_LOGIN = "travelmap://login"
LOG_IN_AGAIN = 401, "다시 로그인해 주세요", "Please log in again"

router = APIRouter(prefix="/auth")
bearer = HTTPBearer(auto_error=False)
Db = Annotated[Session, Depends(get_db)]


def sign(kind: str, lifetime: timedelta, **claims):
    claims |= {"kind": kind, "exp": datetime.now(UTC) + lifetime}
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


def verify(token: str, kind: str):
    try:
        claims = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        claims = {}
    if claims.get("kind") != kind:
        raise Problem(*LOG_IN_AGAIN)
    return claims


def current_user(token: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)], db: Db):
    claims = verify(token.credentials if token else "", "login")
    user = db.get(User, int(claims["sub"]))
    if user is None:
        raise Problem(*LOG_IN_AGAIN)
    return user


CurrentUser = Annotated[User, Depends(current_user)]

# 로그인 순서
# 1. 앱이 비밀 문자열을 만들고, 그 해시(challenge)를 들고 /auth/kakao/start를 연다
# 2. 카카오가 인가 코드를 /auth/kakao/callback으로 보낸다
# 3. 서버가 코드와 해시를 한 장의 표(ticket)로 묶어 앱에 넘긴다
# 4. 앱이 표와 비밀 문자열을 내면 로그인된다. 다른 앱이 표를 가로채도 비밀 문자열이 없어 쓸 수 없다


@router.get("/kakao/start")
def start(challenge: Annotated[str, Query(pattern=r"^[\w-]{43}$")]):
    query = {
        "response_type": "code",
        "client_id": settings.kakao_client_id,
        "redirect_uri": settings.kakao_redirect_uri,
        "state": sign("state", timedelta(minutes=10), challenge=challenge),
    }
    return RedirectResponse(f"{KAKAO}/authorize?{urlencode(query)}")


@router.get("/kakao/callback")
def callback(state: str = "", code: str | None = None):
    if code is None:
        return RedirectResponse(f"{APP_LOGIN}?error=cancelled")
    challenge = verify(state, "state")["challenge"]
    ticket = sign("ticket", timedelta(minutes=5), code=code, challenge=challenge)
    return RedirectResponse(f"{APP_LOGIN}?{urlencode({'ticket': ticket})}")


class Login(BaseModel):
    ticket: str
    verifier: str


@router.post("/kakao")
def login(body: Login, db: Db, lang: Lang):
    ticket = verify(body.ticket, "ticket")
    challenge = urlsafe_b64encode(sha256(body.verifier.encode()).digest()).rstrip(b"=").decode()
    if not compare_digest(challenge, ticket["challenge"]):
        raise Problem(*LOG_IN_AGAIN)

    kakao_id, nickname = kakao_user(ticket["code"])
    # 닉네임은 사용자가 동의하지 않으면 오지 않는다
    nickname = nickname or WORDS[lang].traveler
    # 같은 사람이 두 번 눌러도 사용자가 한 명만 생기게 한 번에 넣거나 고친다
    query = (
        insert(User)
        .values(kakao_id=kakao_id, nickname=nickname)
        .on_conflict_do_update(index_elements=[User.kakao_id], set_={"nickname": nickname})
        .returning(User.id)
    )
    user_id = db.scalar(query)
    db.commit()
    return {"token": sign("login", timedelta(days=90), sub=str(user_id)), "user_id": user_id, "nickname": nickname}


def kakao_user(code: str):
    form = {
        "grant_type": "authorization_code",
        "client_id": settings.kakao_client_id,
        "client_secret": settings.kakao_client_secret,
        "redirect_uri": settings.kakao_redirect_uri,
        "code": code,
    }
    try:
        token = httpx.post(f"{KAKAO}/token", data=form).raise_for_status().json()["access_token"]
        me = (
            httpx.get("https://kapi.kakao.com/v2/user/me", headers={"Authorization": f"Bearer {token}"})
            .raise_for_status()
            .json()
        )
    except httpx.HTTPError as error:
        raise Problem(
            502, "카카오 로그인에 실패했어요. 다시 시도해 주세요", "Kakao login failed. Please try again"
        ) from error
    nickname = me.get("kakao_account", {}).get("profile", {}).get("nickname") or ""
    return str(me["id"]), nickname[:50]
