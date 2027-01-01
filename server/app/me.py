import httpx
from fastapi import APIRouter
from sqlalchemy import delete, select

from app import storage
from app.auth import CurrentUser, Db
from app.config import settings
from app.models import Event, Trip

router = APIRouter()


@router.delete("/me", status_code=204)
def delete_me(user: CurrentUser, db: Db):
    trips = db.scalars(select(Trip.id).where(Trip.user_id == user.id)).all()
    # 사진을 먼저 지운다. 중간에 실패하면 계정이 남아 있어서 다시 지울 수 있다
    for trip_id in trips:
        storage.delete_folder(trip_id)
    # 다른 사람이 링크를 열어 본 기록에는 user_id가 없어서 여행 번호로 찾는다
    db.execute(delete(Event).where(Event.trip_id.in_(trips)))
    kakao_id = user.kakao_id
    db.delete(user)
    db.commit()
    unlink_kakao(kakao_id)


# 카카오 쪽의 연결도 끊는다. 이미 끊은 사람도 있고, 실패해도 우리 기록은 다 지워진 뒤다
def unlink_kakao(kakao_id: str):
    if not settings.kakao_admin_key:
        return
    try:
        httpx.post(
            "https://kapi.kakao.com/v1/user/unlink",
            headers={"Authorization": f"KakaoAK {settings.kakao_admin_key}"},
            data={"target_id_type": "user_id", "target_id": kakao_id},
        )
    except httpx.HTTPError:
        pass
