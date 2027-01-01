from datetime import timedelta

import httpx

from app.config import settings
from app.storage import s3, small_key
from data.clean_photos import forgotten_files

OSAKA = {"app_id": "mjn3k2x1", "title": " 오사카 2박 3일 ", "start_date": "2026-11-20", "end_date": "2026-11-22"}
JPEG = b"\xff\xd8 not a real photo \xff\xd9"
SMALL = b"\xff\xd8 small \xff\xd9"
AS_JPEG = {"Content-Type": "image/jpeg"}


def make_trip(client, app_id="mjn3k2x1", **changes):
    response = client.post("/trips", json=OSAKA | {"app_id": app_id} | changes)
    assert response.status_code == 201, response.text
    return response.json()


def upload(client, trip_id, count=1):
    slots = client.post(f"/trips/{trip_id}/upload-urls", json={"photos": [{"size": len(JPEG), "small_size": len(SMALL)}] * count}).json()
    for slot in slots:
        assert httpx.put(slot["url"], content=JPEG, headers=AS_JPEG).status_code == 200
        assert httpx.put(slot["small_url"], content=SMALL, headers=AS_JPEG).status_code == 200
    return [slot["storage_key"] for slot in slots]


def files_of(trip_id):
    found = s3.list_objects_v2(Bucket=settings.s3_bucket, Prefix=f"trips/{trip_id}/")
    return [item["Key"] for item in found.get("Contents", [])]


def test_make_list_change_and_delete(me):
    trip = make_trip(me)
    assert trip["title"] == "오사카 2박 3일"
    assert trip["visibility"] == "link"
    assert len(trip["share_code"]) == 16
    make_trip(me, "other1", title="부산", start_date="2027-01-02", end_date="2027-01-02")
    assert [t["title"] for t in me.get("/trips").json()] == ["부산", "오사카 2박 3일"]

    path = f"/trips/{trip['id']}"
    changed = me.patch(path, json={"title": "도쿄", "visibility": "private"}).json()
    assert (changed["title"], changed["visibility"], changed["end_date"]) == ("도쿄", "private", "2026-11-22")
    assert me.get(path).json()["photos"] == []

    assert me.delete(path).status_code == 204
    assert me.get(path).status_code == 404


def test_sending_the_same_trip_twice_keeps_one(me, other):
    first = make_trip(me)
    assert make_trip(me, title="다시 보냄") == first
    assert len(me.get("/trips").json()) == 1
    assert make_trip(other)["id"] != first["id"]


def test_rejects_bad_input(me):
    for bad in [{"title": "  "}, {"title": "가" * 31}, {"app_id": "a/b"}, {"end_date": "2026-11-19"}, {"start_date": "내일"}]:
        assert me.post("/trips", json=OSAKA | bad).status_code == 422
    path = f"/trips/{make_trip(me)['id']}"
    for bad in [{"title": None}, {"end_date": "2026-11-01"}, {"visibility": "public"}]:
        assert me.patch(path, json=bad).status_code == 422
    assert me.get(path).json()["end_date"] == "2026-11-22"


def test_values_the_database_cannot_hold(me):
    assert me.get(f"/trips/{10**22}").status_code == 422
    assert me.post("/trips", json=OSAKA | {"title": "a\u0000b"}).status_code == 422
    assert me.get("/trips/0").status_code == 404


def test_other_people_cannot_see_or_touch(me, other):
    path = f"/trips/{make_trip(me)['id']}"
    photo = {"storage_key": "x", "taken_at": "2026-11-20T09:00:00+09:00"}
    replies = [
        other.get(path),
        other.patch(path, json={"title": "내 거"}),
        other.delete(path),
        other.post(f"{path}/upload-urls", json={"photos": [{"size": 1, "small_size": 1}]}),
        other.post(f"{path}/photos", json={"photos": [photo]}),
    ]
    missing = other.get("/trips/999999")
    assert {(r.status_code, r.text) for r in replies} == {(404, missing.text)}
    assert other.get("/trips").json() == []


def test_photos_go_up_come_back_and_get_deleted(me):
    trip_id = make_trip(me)["id"]
    late, early, unregistered = upload(me, trip_id, 3)
    photos = [
        {"storage_key": late, "taken_at": "2026-11-21T20:00:00+09:00", "lat": 34.6687, "lng": 135.5013},
        {"storage_key": early, "taken_at": "2026-11-20T09:00:00+09:00"},
    ]
    for _ in range(2):
        assert me.post(f"/trips/{trip_id}/photos", json={"photos": photos}).status_code == 204

    saved = me.get(f"/trips/{trip_id}").json()["photos"]
    assert [(p["lat"], p["lng"]) for p in saved] == [(None, None), (34.6687, 135.5013)]
    assert httpx.get(saved[0]["url"]).content == JPEG
    assert httpx.get(saved[0]["small_url"]).content == SMALL
    assert me.get("/trips").json()[0]["photo_count"] == 2

    assert len(files_of(trip_id)) == 6
    assert me.delete(f"/trips/{trip_id}").status_code == 204
    assert files_of(trip_id) == []


def test_upload_limits(me):
    trip_id = make_trip(me)["id"]
    good = {"size": 10, "small_size": 5}
    for photos in [[], [good | {"size": 0}], [good | {"size": 3 * 1024 * 1024 + 1}], [good | {"small_size": 10**6}], [good] * 101]:
        assert me.post(f"/trips/{trip_id}/upload-urls", json={"photos": photos}).status_code == 422
    [slot] = me.post(f"/trips/{trip_id}/upload-urls", json={"photos": [good]}).json()
    assert httpx.put(slot["url"], content=b"x" * 11, headers=AS_JPEG).status_code == 403
    assert httpx.put(slot["url"], content=b"x" * 10, headers={"Content-Type": "text/html"}).status_code == 403
    without_signature = slot["url"].split("?")[0]
    assert httpx.get(without_signature).status_code == 403


def test_photo_registration_checks(me):
    mine, another = make_trip(me)["id"], make_trip(me, "other1")["id"]
    [key] = upload(me, another)
    good = {"storage_key": f"trips/{mine}/{'0' * 32}.jpg", "taken_at": "2026-11-20T09:00:00+09:00"}
    for bad in [
        {"storage_key": key},
        {"storage_key": f"trips/{mine}/../{another}/a.jpg"},
        {"lat": 34.6},
        {"lat": 91, "lng": 135},
        {"taken_at": "2026-11-20T09:00:00"},
    ]:
        assert me.post(f"/trips/{mine}/photos", json={"photos": [good | bad]}).status_code == 422, bad


def test_refuses_endless_trip(me):
    endless = OSAKA | {"start_date": "0001-01-01", "end_date": "9999-12-31"}
    assert me.post("/trips", json=endless).status_code == 422
    trip = make_trip(me)
    assert me.patch(f"/trips/{trip['id']}", json={"end_date": "9999-12-31"}).status_code == 422
    assert me.get(f"/trips/{trip['id']}").json()["end_date"] == "2026-11-22"


def test_photo_limit_counts_every_trip(me, monkeypatch):
    monkeypatch.setattr("app.trips.MAX_PHOTOS", 3)
    first, second = make_trip(me), make_trip(me, "other")
    keys = upload(me, first["id"], 2)
    photos = [{"storage_key": key, "taken_at": "2026-11-20T10:00:00+09:00"} for key in keys]
    assert me.post(f"/trips/{first['id']}/photos", json={"photos": photos}).status_code == 204

    ask = lambda n: me.post(f"/trips/{second['id']}/upload-urls", json={"photos": [{"size": 9, "small_size": 9}] * n})
    assert ask(1).status_code == 200
    assert ask(2).status_code == 422
    assert "3장" in ask(2).json()["detail"]


def test_clean_removes_only_forgotten_files(me):
    trip = make_trip(me)
    kept, forgotten = upload(me, trip["id"], 2)
    photo = {"storage_key": kept, "taken_at": "2026-11-20T10:00:00+09:00"}
    me.post(f"/trips/{trip['id']}/photos", json={"photos": [photo]})

    # 방금 올린 파일은 아직 등록하는 중일 수 있다
    assert forgotten not in forgotten_files()
    lost = forgotten_files(timedelta(0))
    assert forgotten in lost and small_key(forgotten) in lost
    assert kept not in lost and small_key(kept) not in lost
