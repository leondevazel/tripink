import json
import re

import httpx
import pytest
from test_stops import CASTLE, DOTONBORI, NOWHERE, Trip, add_photos, osaka  # noqa: F401
from test_trips import JPEG, SMALL, make_trip, upload

from app.config import settings


@pytest.fixture
def trip(me):
    made = make_trip(me)
    trip = Trip(me, made["id"])
    trip.page = f"/t/{made['share_code']}"
    return trip


def stops_in(html):
    return json.loads(re.search(r'<script id="stops"[^>]*>(.*?)</script>', html, re.S)[1])


def tag(html, name):
    return re.search(rf'<meta property="{name}" content="([^"]*)"', html)[1]


def test_anyone_with_the_link_sees_the_trip(trip, client):
    add_photos(trip.id, ("a", "20 19:05", DOTONBORI), ("b", "20 19:10", DOTONBORI), ("c", "21 10:12", CASTLE), ("d", "22 09:00", NOWHERE))
    trip.build()
    trip.change(trip.get()["stops"][0]["name"], name="도톤보리", memo="줄이 길었다")
    trip.change("오사카", name="오사카성")

    page = client.get(trip.page)
    assert page.status_code == 200
    assert "noindex" in page.headers["X-Robots-Tag"] and 'name="robots" content="noindex' in page.text
    assert page.headers["Cache-Control"] == "no-store"
    assert [(s["name"], s["day"], s["planned"]) for s in stops_in(page.text)] == [("도톤보리", 1, False), ("오사카성", 2, False)]
    for text in ["오사카 2박 3일", "11월 20일 ~ 22일", "19:05, 사진 2장", "줄이 길었다", "사진 4장", "위치 없는 사진 1장", "GeoNames"]:
        assert text in page.text, text
    assert tag(page.text, "og:title") == "오사카 2박 3일"
    assert tag(page.text, "og:description") == "2박 3일, 도톤보리, 오사카성"
    assert tag(page.text, "og:image") == f"http://testserver{trip.page}/cover.jpg"
    secure = client.get(trip.page, headers={"X-Forwarded-Proto": "https"}).text
    assert tag(secure, "og:url") == f"https://testserver{trip.page}"


def test_page_follows_the_reader_and_preview_follows_the_trip(trip, client):
    add_photos(trip.id, ("a", "20 19:05", DOTONBORI), ("b", "21 10:12", CASTLE), ("c", "22 09:00", NOWHERE))
    trip.build()
    trip.add(name="통천각", plan_day=3, **CASTLE)

    page = client.get(trip.page, headers={"Accept-Language": "ja,en-US;q=0.9,ko;q=0.8"}).text
    assert '<html lang="en">' in page
    for text in ["Nov 20 – 22, 3 places, 3 photos", "Day 1 <span>Fri, Nov 20", "19:05, 1 photo", "1 photo without a location", "Planned"]:
        assert text in page, text
    assert tag(page, "og:description") == "2박 3일, 오사카"
    assert "일차" not in page and "사진" not in page

    # 카톡처럼 언어를 알려 주지 않으면 여행에 적힌 말로 보여준다
    assert '<html lang="ko">' in client.get(trip.page).text
    trip.client.patch(f"/trips/{trip.id}", json={"title": "Osaka"})
    for stop in trip.get()["stops"]:
        trip.client.patch(f"/stops/{stop['id']}", json={"name": f"Stop {stop['id']}"})
    page = client.get(trip.page).text
    assert '<html lang="en">' in page and tag(page, "og:description") == "3 days, Stop 1, Stop 2"
    assert "isn’t available" in client.get("/t/none", headers={"Accept-Language": "en"}).text


def test_turning_the_link_off(trip, client):
    trip.add(name="도톤보리", plan_day=1, **DOTONBORI)
    missing = client.get("/t/no-such-trip")
    assert missing.status_code == 404 and "여행을 볼 수 없어요" in missing.text
    trip.client.patch(f"/trips/{trip.id}", json={"visibility": "private"})
    closed = client.get(trip.page)
    assert (closed.status_code, closed.text) == (404, missing.text)
    assert client.get(f"{trip.page}/cover.jpg").status_code == 404
    trip.client.patch(f"/trips/{trip.id}", json={"visibility": "link"})
    assert client.get(trip.page).status_code == 200


def test_photos_i_took_out_stay_out(trip, client):
    keys = upload(trip.client, trip.id, 2)
    photos = [{"storage_key": key, "taken_at": f"2026-11-20T1{i}:00:00+09:00", **DOTONBORI} for i, key in enumerate(keys)]
    trip.client.post(f"/trips/{trip.id}/photos", json={"photos": photos})
    trip.build()
    assert client.get(f"{trip.page}/cover.jpg").content == JPEG
    shown = re.search(r'<img src="([^"]*)"', client.get(trip.page).text)[1].replace("&amp;", "&")
    assert httpx.get(shown).content == SMALL

    trip.client.patch(f"/photos/{trip.photo(keys[0])['id']}", json={"is_hidden": True})
    page = client.get(trip.page).text
    assert keys[0].removesuffix(".jpg") not in page and keys[1].removesuffix(".jpg") in page


def test_sharing_a_plan(trip, client):
    trip.add(name="통천각", plan_day=2, **CASTLE)
    page = client.get(trip.page).text
    assert "계획한 장소 1곳" in page and stops_in(page)[0]["planned"]
    assert tag(page, "og:description") == "2박 3일 계획, 통천각"
    cover = client.get(f"{trip.page}/cover.jpg")
    assert cover.status_code == 200 and cover.content[:2] == b"\xff\xd8"


def test_names_cannot_break_the_page(trip, client):
    bad = '</script><img src=x onerror="alert(1)">'
    trip.client.patch(f"/trips/{trip.id}", json={"title": "<b>제목</b>"})
    trip.add(name=bad, plan_day=1, **DOTONBORI)
    trip.change(bad, memo=bad)
    page = client.get(trip.page).text
    assert "<img src=x" not in page and "<b>제목" not in page
    assert stops_in(page)[0]["name"] == bad


def test_install_button_waits_for_an_address(trip, client, monkeypatch):
    assert "나도 만들기" not in client.get(trip.page).text
    monkeypatch.setattr(settings, "install_url", "https://example.com/app")
    assert '<a href="https://example.com/app">나도 만들기</a>' in client.get(trip.page).text


def test_page_files_are_served(client):
    for name in ["share.js", "share.css", "colors.css", "route.js", "mapStyle.js", "theme.js"]:
        assert client.get(f"/static/{name}").status_code == 200


def test_hidden_places_stay_out_of_the_link(trip, client):
    home = {"lat": 34.7, "lng": 135.4}
    add_photos(trip.id, *((f"h{i}", f"20 08:0{i}", home) for i in range(5)), ("d", "20 19:05", DOTONBORI), ("late", "22 21:00", home))
    trip.build()
    trip.change(trip.get()["stops"][0]["name"], name="우리 집")
    first, middle, last = trip.get()["stops"]
    trip.client.patch(f"/stops/{last['id']}", json={"name": "우리 집"})
    trip.client.patch(f"/stops/{middle['id']}", json={"name": "도톤보리"})

    # 한 번만 숨겨도 같은 집에 들른 것이 모두 숨는다
    trip.client.patch(f"/stops/{first['id']}", json={"is_private": True})
    assert [s["is_private"] for s in trip.get()["stops"]] == [True, False, True]
    page = client.get(trip.page).text
    assert "우리 집" not in page and "사진 1장" in page and "34.7," not in page
    assert [s["name"] for s in stops_in(page)] == ["도톤보리"]
    assert tag(page, "og:description") == "2박 3일, 도톤보리"

    # 나중에 넣은 집 사진과, 나눠서 만든 장소도 드러나지 않는다
    add_photos(trip.id, ("more", "21 23:00", home))
    trip.build()
    split = trip.photo("h1")["id"]
    trip.client.post(f"/trips/{trip.id}/stops", json={"name": "내 방", "photo_ids": [split]})
    page = client.get(trip.page).text
    assert [s["name"] for s in stops_in(page)] == ["도톤보리"] and "내 방" not in page

    trip.client.patch(f"/stops/{first['id']}", json={"is_private": False})
    assert "우리 집" in client.get(trip.page).text


def test_cover_never_shows_a_hidden_place(trip, client):
    keys = upload(trip.client, trip.id, 1)
    trip.client.post(f"/trips/{trip.id}/photos", json={"photos": [{"storage_key": keys[0], "taken_at": "2026-11-20T10:00:00+09:00", **DOTONBORI}]})
    trip.build()
    trip.client.patch(f"/stops/{trip.get()['stops'][0]['id']}", json={"is_private": True})
    assert client.get(f"{trip.page}/cover.jpg").content != JPEG
