import csv
import gzip
from datetime import datetime, timedelta

import pytest
from sqlalchemy.orm import Session
from test_trips import make_trip

from app.db import engine
from app.models import City, Photo, Place
from app.places import KINDS_EN, search_key

DOTONBORI = {"lat": 34.6687, "lng": 135.5013}
CASTLE = {"lat": 34.6873, "lng": 135.5259}
UMEDA = {"lat": 34.7025, "lng": 135.4959}
NOWHERE = {"lat": None, "lng": None}


@pytest.fixture(autouse=True)
def osaka():
    with Session(engine) as db:
        db.add(City(id=1, name="Osaka", name_ko="오사카", country_code="JP", lat=34.6938, lng=135.5011, population=2753862))
        db.add(City(id=2, name="Ajiharacho", country_code="JP", lat=34.6667, lng=135.5167, population=1266))
        db.commit()


# 저장소에 올리는 일은 test_trips에서 본다. 여기서는 사진 정보만 있으면 된다
def add_photos(trip_id, *photos):
    with Session(engine) as db:
        for name, when, spot in photos:
            day, clock = when.split()
            db.add(Photo(trip_id=trip_id, storage_key=name, taken_at=f"2026-11-{day}T{clock}:00+09:00", **spot))
        db.commit()


@pytest.fixture
def trip(me):
    return Trip(me, make_trip(me)["id"])


class Trip:
    def __init__(self, client, id):
        self.client, self.id = client, id

    def get(self):
        return self.client.get(f"/trips/{self.id}").json()

    def build(self):
        assert self.client.post(f"/trips/{self.id}/build").status_code == 204

    def add(self, expect=201, **body):
        response = self.client.post(f"/trips/{self.id}/stops", json=body)
        assert response.status_code == expect, response.text
        return response.json()

    def change(self, called, /, expect=204, **body):
        assert self.client.patch(f"/stops/{self.stop(called)['id']}", json=body).status_code == expect

    def stop(self, name):
        return next(s for s in self.get()["stops"] if s["name"] == name)

    def photo(self, key):
        return next(p for p in self.get()["photos"] if p["storage_key"] == key)

    # 장소 이름과 그 안의 사진을 순서대로
    def line(self):
        trip = self.get()
        return [
            (s["name"], "".join(p["storage_key"] for p in trip["photos"] if p["stop_id"] == s["id"] and not p["is_hidden"]))
            for s in trip["stops"]
        ]


def time_of(text):
    return datetime.fromisoformat(text).astimezone().timestamp()


def test_photos_become_places_with_city_names(trip):
    add_photos(
        trip.id,
        ("a", "20 10:00", DOTONBORI),
        ("b", "20 10:20", DOTONBORI),
        ("c", "20 14:00", CASTLE),
        ("d", "20 13:00", NOWHERE),
        ("e", "21 09:00", NOWHERE),
    )
    trip.build()
    assert trip.line() == [("오사카", "ab"), ("오사카", "dc")]
    first = trip.get()["stops"][0]
    assert time_of(first["arrived_at"]) == time_of("2026-11-20T10:00:00+09:00")
    assert (first["lat"], first["lng"]) == (34.6687, 135.5013)
    assert trip.photo("d")["location_estimated"]
    # 그날 간 곳이 하나도 없으면 어디인지 모르는 사진으로 남는다
    assert trip.photo("e")["stop_id"] is None


def test_building_again_keeps_what_i_fixed(trip):
    add_photos(trip.id, ("a", "20 10:00", DOTONBORI), ("b", "20 10:20", DOTONBORI), ("c", "20 14:00", CASTLE))
    trip.build()
    [first, second] = trip.get()["stops"]
    trip.client.patch(f"/stops/{first['id']}", json={"name": "도톤보리", "memo": " 타코야키 "})
    trip.client.patch(f"/stops/{second['id']}", json={"name": "오사카성", "order": 0})
    trip.client.patch(f"/photos/{trip.photo('b')['id']}", json={"stop_id": second["id"]})
    before = trip.line()
    assert before == [("오사카성", "bc"), ("도톤보리", "a")]

    trip.build()
    assert trip.line() == before
    assert trip.stop("도톤보리")["memo"] == "타코야키"

    add_photos(trip.id, ("d", "20 09:50", DOTONBORI), ("e", "20 18:00", UMEDA))
    trip.build()
    assert trip.line() == [("오사카성", "bc"), ("도톤보리", "da"), ("오사카", "e")]
    assert time_of(trip.stop("도톤보리")["arrived_at"]) == time_of("2026-11-20T09:50:00+09:00")


def test_removed_places_do_not_come_back_until_i_ask(trip):
    add_photos(trip.id, ("a", "20 10:00", DOTONBORI), ("b", "20 14:00", CASTLE))
    trip.build()
    trip.change("오사카", name="도톤보리")
    assert trip.client.delete(f"/stops/{trip.stop('도톤보리')['id']}").status_code == 204
    trip.build()
    assert trip.line() == [("오사카", "b")]
    assert trip.client.get("/trips").json()[0]["photo_count"] == 1

    trip.client.patch(f"/photos/{trip.photo('a')['id']}", json={"is_hidden": False})
    trip.build()
    assert trip.line() == [("오사카", "a"), ("오사카", "b")]


def test_planned_trip_then_photos(trip):
    trip.add(name="오사카성", plan_day=1, **CASTLE)
    trip.add(name="도톤보리", plan_day=1, **DOTONBORI)
    trip.add(name="타코야키 가게", plan_day=1, lat=34.6696, lng=135.5013)
    trip.add(name="우메다", plan_day=2, **UMEDA)
    trip.change("타코야키 가게", order=0)
    assert [n for n, _ in trip.line()] == ["타코야키 가게", "오사카성", "도톤보리", "우메다"]

    add_photos(
        trip.id,
        ("a", "20 10:00", CASTLE),
        ("b", "20 19:00", DOTONBORI),
        ("c", "20 19:10", {"lat": 34.6695, "lng": 135.5013}),
        ("d", "20 19:20", DOTONBORI),
        ("e", "20 12:00", {"lat": 34.6525, "lng": 135.5063}),
        ("f", "21 11:00", DOTONBORI),
    )
    trip.build()
    # 다녀온 순서대로 다시 서고, 못 간 우메다는 계획으로 남는다. 다음 날 또 간 도톤보리는 이름만 물려받는다
    assert trip.line() == [("오사카성", "a"), ("오사카", "e"), ("도톤보리", "bd"), ("타코야키 가게", "c"), ("도톤보리", "f"), ("우메다", "")]
    castle, umeda = trip.stop("오사카성"), trip.stop("우메다")
    assert castle["plan_day"] == 1 and castle["arrived_at"]
    assert (castle["lat"], castle["lng"]) == (34.6873, 135.5259)
    assert umeda["arrived_at"] is None

    before = trip.line()
    trip.build()
    assert trip.line() == before


def test_mark_a_plan_as_visited_and_back(trip):
    trip.add(name="오사카성", plan_day=1, **CASTLE)
    trip.add(name="도톤보리", plan_day=1, **DOTONBORI)
    trip.change("도톤보리", arrived_at="2026-11-20T19:00:00+09:00", plan_time="18:30")
    assert trip.stop("도톤보리")["plan_time"] == "18:30:00"
    assert [n for n, _ in trip.line()] == ["오사카성", "도톤보리"]
    trip.change("도톤보리", arrived_at=None)
    assert trip.stop("도톤보리")["arrived_at"] is None

    add_photos(trip.id, ("a", "20 19:00", DOTONBORI))
    trip.build()
    trip.change("도톤보리", expect=422, arrived_at=None)


def test_moving_between_days(trip):
    for name, day in [("가", 1), ("나", 1), ("다", 2), ("라", 2)]:
        trip.add(name=name, plan_day=day, **UMEDA)
    trip.change("가", plan_day=2, order=1)
    assert [(s["name"], s["plan_day"]) for s in trip.get()["stops"]] == [("나", 1), ("다", 2), ("가", 2), ("라", 2)]
    trip.change("라", plan_day=1)
    assert [n for n, _ in trip.line()] == ["나", "라", "다", "가"]
    trip.change("라", expect=422, plan_day=4)
    # 여행이 짧아지면 넘치는 계획은 마지막 날로 온다
    trip.client.patch(f"/trips/{trip.id}", json={"end_date": "2026-11-20"})
    assert {s["plan_day"] for s in trip.get()["stops"]} == {1}


def test_split_one_place_into_two(trip):
    near = {"lat": 34.6700, "lng": 135.5013}
    add_photos(trip.id, ("a", "20 10:00", DOTONBORI), ("b", "20 10:20", near), ("c", "20 10:40", near), ("d", "20 10:41", NOWHERE))
    trip.build()
    trip.change("오사카", name="도톤보리")
    ids = [trip.photo(key)["id"] for key in "bcd"]
    trip.add(photo_ids=ids, name="라멘집")
    assert trip.line() == [("도톤보리", "a"), ("라멘집", "bcd")]
    assert trip.stop("도톤보리")["lat"] == 34.6687
    assert trip.stop("라멘집")["lat"] == 34.67

    # 앞쪽 사진을 떼면 새 장소가 앞에 선다
    trip.add(photo_ids=[trip.photo("b")["id"]])
    assert trip.line() == [("도톤보리", "a"), ("라멘집", "b"), ("라멘집", "cd")]
    # 사진을 모두 옮기면 두 장소가 하나로 합쳐진다
    target = trip.stop("도톤보리")["id"]
    for key in "bcd":
        trip.client.patch(f"/photos/{trip.photo(key)['id']}", json={"stop_id": target})
    assert trip.line() == [("도톤보리", "abcd")]


def test_photos_nobody_knows_where(trip):
    add_photos(trip.id, ("a", "20 10:00", NOWHERE))
    trip.build()
    ids = [trip.photo("a")["id"]]
    trip.add(expect=422, photo_ids=ids)
    trip.add(photo_ids=ids, name="숙소", **UMEDA)
    assert trip.line() == [("숙소", "a")]


def test_hiding_a_photo(trip):
    add_photos(trip.id, ("a", "20 10:00", DOTONBORI), ("b", "20 10:20", DOTONBORI))
    trip.build()
    trip.client.patch(f"/photos/{trip.photo('a')['id']}", json={"is_hidden": True})
    assert trip.line() == [("오사카", "b")]
    assert time_of(trip.stop("오사카")["arrived_at"]) == time_of("2026-11-20T10:20:00+09:00")


def test_bad_stops(trip):
    good = {"name": "오사카성", "plan_day": 1} | CASTLE
    for bad in [
        {"name": " "},
        {"name": "가" * 61},
        {"lat": None},
        {"lat": 91},
        {"plan_day": None},
        {"plan_day": 4},
        {"plan_day": 0},
        {"arrived_at": "2026-11-20T10:00:00+09:00"},
        {"plan_day": None, "arrived_at": "2026-11-25T10:00:00+09:00"},
    ]:
        trip.add(expect=422, **(good | bad))
    trip.add(expect=404, photo_ids=[999])
    trip.add(**good)
    for bad in [{"name": None}, {"memo": "가" * 201}, {"order": -1}, {"plan_time": "25:00"}, {"plan_day": None}]:
        trip.change("오사카성", expect=422, **bad)


def test_other_people_cannot_touch(trip, other):
    add_photos(trip.id, ("a", "20 10:00", DOTONBORI))
    trip.build()
    stop, photo = trip.get()["stops"][0]["id"], trip.photo("a")["id"]
    theirs = make_trip(other)["id"]
    replies = [
        other.post(f"/trips/{trip.id}/build"),
        other.post(f"/trips/{trip.id}/stops", json={"name": "x", "plan_day": 1} | CASTLE),
        other.post(f"/trips/{theirs}/stops", json={"photo_ids": [photo]}),
        other.patch(f"/stops/{stop}", json={"name": "x"}),
        other.delete(f"/stops/{stop}"),
        other.patch(f"/photos/{photo}", json={"is_hidden": True}),
    ]
    assert [r.status_code for r in replies] == [404] * 6
    # 내 사진을 남의 여행 장소로 보낼 수도 없다
    their_stop = other.post(f"/trips/{theirs}/stops", json={"name": "x", "plan_day": 1} | CASTLE).json()
    assert trip.client.patch(f"/photos/{photo}", json={"stop_id": their_stop}).status_code == 404
    assert trip.line() == [("오사카", "a")]


def test_place_search(me, client):
    def place(id, name, kind, spot, fame, *also):
        search = f"|{'|'.join(search_key(word) for word in [name, *also])}|"
        return Place(id=id, name_ko=name, kind=kind, area="오사카", search=search, fame=fame, **spot)

    with Session(engine) as db:
        db.add_all(
            [
                place(1, "오사카성", "성", CASTLE, 52, "오자카 성"),
                place(2, "오사카성 공원", "공원", CASTLE, 13),
                place(3, "통천각", "타워", {"lat": 34.6525, "lng": 135.5063}, 23, "쓰텐카쿠"),
                place(4, "나카무라역", "역", {"lat": 35.17, "lng": 136.87}, 90),
                place(5, "나카무라역", "역", UMEDA, 3),
                place(6, "100%_카페", "쇼핑", UMEDA, 1),
            ]
        )
        db.commit()

    def names(**params):
        return [p["id"] for p in me.get("/places", params=params).json()]

    assert names(q="오사카 성") == [1, 2]
    assert names(q="츠텐카쿠") == [3]
    assert names(q="나카무라") == [4, 5]
    assert names(q="나카무라", **UMEDA) == [5, 4]
    assert names(q="100 카페") == [6]
    assert names(q="%") == []
    assert names(q="없는곳") == []
    assert names() == []
    assert names(**CASTLE) == [1, 2]
    assert client.get("/places?q=오사카").status_code == 401


def test_english_names(me, trip):
    with Session(engine) as db:
        keys = f"|{search_key('도톤보리')}|{search_key('Dōtonbori')}|"
        db.add(Place(id=1, name_ko="도톤보리", name_en="Dōtonbori", kind="동네", area="오사카", area_en="Osaka", search=keys, fame=9, **DOTONBORI))
        db.add(Place(id=2, name_ko="오사카 벽화", kind="거리", area="오사카", area_en="Osaka", search="|벽화|", fame=1, **UMEDA))
        db.commit()

    def found(q, lang):
        places = me.get("/places", params={"q": q}, headers={"Accept-Language": lang}).json()
        return [(p["name"], p["kind"], p["area"]) for p in places]

    assert found("dotonbori", "en-US,en;q=0.9") == [("Dōtonbori", "Neighborhood", "Osaka")]
    assert found("dotonbori", "ko-KR") == [("도톤보리", "동네", "오사카")]
    assert found("벽화", "en") == [("오사카 벽화", "Street", "Osaka")]

    add_photos(trip.id, ("a", "20 10:00", DOTONBORI), ("b", "20 14:00", CASTLE))
    me.headers["Accept-Language"] = "en"
    trip.build()
    assert trip.line() == [("Dōtonbori", "a"), ("Osaka", "b")]


def test_every_kind_has_an_english_name():
    with gzip.open("data/places.csv.gz", "rt", encoding="utf-8", newline="") as file:
        assert {row[3] for row in csv.reader(file)} <= KINDS_EN.keys()


def test_place_near_a_landmark_takes_its_name(trip):
    def place(id, name, kind, north, fame):
        return Place(id=id, name_ko=name, kind=kind, area="오사카", search="", fame=fame, lat=34.6687 + north / 111200, lng=135.5013)

    with Session(engine) as db:
        db.add_all(
            [
                place(1, "도톤보리", "동네", 40, 9),
                place(2, "난바역", "역", 40, 12),
                place(3, "유명한 극장", "공연장", 250, 40),
                place(4, "호텔", "호텔", 5, 90),
                place(5, "아주 유명한 절", "절", 400, 900),
            ]
        )
        db.commit()
    add_photos(trip.id, ("a", "20 10:00", DOTONBORI), ("b", "20 14:00", CASTLE))
    trip.build()
    assert trip.line() == [("도톤보리", "a"), ("오사카", "b")]


def test_same_name_written_differently():
    for one, other in [("쓰텐카쿠", "츠텐카쿠"), ("도쿄 타워", "토쿄타워"), ("신주쿠", "신쥬쿠"), ("교토", "쿄토"), ("USJ", "usj"), ("Kiyomizu-dera", "kiyōmizu dera")]:
        assert search_key(one) == search_key(other)
    assert search_key("난바") != search_key("나라")


def test_order_does_not_depend_on_photo_times_i_fixed(trip):
    add_photos(trip.id, ("a", "20 10:00", DOTONBORI), ("b", "20 14:00", CASTLE))
    trip.build()
    second = trip.get()["stops"][1]
    trip.client.patch(f"/stops/{second['id']}", json={"arrived_at": "2026-11-21T09:00:00+09:00"})
    add_photos(trip.id, ("c", "20 14:10", CASTLE))
    trip.build()
    fixed = trip.get()["stops"][1]
    assert time_of(fixed["arrived_at"]) - time_of("2026-11-21T09:00:00+09:00") == timedelta(0).total_seconds()
