from sqlalchemy import text

from app import me as me_module
from app.config import settings
from app.db import engine
from data.stats import COUNTS, report
from tests.test_trips import files_of, make_trip, upload

DOTONBORI = {"lat": 34.6687, "lng": 135.5013}


def count(table):
    with engine.connect() as db:
        return db.scalar(text(f"select count(*) from {table}"))


def add_photo(client, trip):
    key = upload(client, trip["id"])[0]
    photo = {"storage_key": key, "taken_at": "2026-11-20T10:00:00+09:00", **DOTONBORI}
    assert client.post(f"/trips/{trip['id']}/photos", json={"photos": [photo]}).status_code == 204
    assert client.post(f"/trips/{trip['id']}/build").status_code == 204


def test_deleting_the_account_leaves_nothing(me, other, client, monkeypatch):
    sent = []
    monkeypatch.setattr(settings, "kakao_admin_key", "admin")
    monkeypatch.setattr(me_module.httpx, "post", lambda url, **rest: sent.append((url, rest)))
    mine, theirs = make_trip(me), make_trip(other)
    for who, trip in ((me, mine), (other, theirs)):
        add_photo(who, trip)
        client.post(f"/t/{trip['share_code']}/events/share_page_viewed")
    kept = files_of(theirs["id"])

    assert me.delete("/me").status_code == 204
    assert files_of(mine["id"]) == [] and set(kept) <= set(files_of(theirs["id"]))
    assert [count(t) for t in ("users", "trips", "stops", "photos", "events")] == [1, 1, 1, 1, 3]
    assert me.get("/trips").status_code == 401 and me.delete("/me").status_code == 401
    assert client.get(f"/t/{mine['share_code']}").status_code == 404
    assert sent[0][1]["data"] == {"target_id_type": "user_id", "target_id": "me"}
    assert len(other.get("/trips").json()) == 1


def test_account_stays_when_photos_cannot_be_deleted(me, monkeypatch):
    make_trip(me)
    monkeypatch.setattr(me_module.storage, "delete_folder", lambda trip_id: 1 / 0)
    try:
        me.delete("/me")
    except ZeroDivisionError:
        pass
    assert len(me.get("/trips").json()) == 1


def test_counts_how_the_service_is_used(me, other, client):
    first = make_trip(me)
    make_trip(me)
    plan = {"name": "도톤보리", "plan_day": 1, **DOTONBORI}
    me.post(f"/trips/{first['id']}/stops", json=plan)
    me.post(f"/trips/{first['id']}/stops", json=plan | {"name": "오사카성"})
    add_photo(me, first)
    make_trip(me, "second")
    make_trip(other)
    me.post(f"/trips/{first['id']}/shared")
    assert other.post(f"/trips/{first['id']}/shared").status_code == 404
    page = f"/t/{first['share_code']}/events"
    assert [client.post(f"{page}/{name}").status_code for name in ("share_page_viewed", "share_page_viewed", "install_clicked")] == [204] * 3
    assert client.post(f"{page}/trip_created").status_code == 422
    # 카톡이 미리보기를 읽어 가는 것은 조회로 세지 않는다
    client.get(f"/t/{first['share_code']}")
    me.patch(f"/trips/{first['id']}", json={"visibility": "private"})
    assert client.post(f"{page}/share_page_viewed").status_code == 404

    with engine.connect() as db:
        values = dict(report(db.execute(text(COUNTS)).one()))
    assert list(values.values()) == ["50% (2 중 1)", "50% (2 중 1)", "1개", "2.0번", "50% (2 중 1)", "100% (1 중 1)"]


def test_legal_pages_say_who_runs_the_service(client, monkeypatch):
    pages = ("/privacy", "/terms", "/privacy?lang=en", "/terms?lang=en")
    for path in pages:
        assert "초안" in client.get(path).text or "This is a draft" in client.get(path).text
    monkeypatch.setattr(settings, "operator", "홍길동")
    monkeypatch.setattr(settings, "contact", "help@example.com")
    for path in pages:
        page = client.get(path).text
        assert "홍길동" in page and "mailto:help@example.com" in page and "초안" not in page and "draft" not in page
        assert f'lang="{"en" if "en" in path else "ko"}"' in page and 'id="delete"' in page or "terms" in path
