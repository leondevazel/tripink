import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Request, Response
from fastapi.responses import FileResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app import storage
from app.auth import Db
from app.config import settings
from app.grouping import LOCAL, local_day
from app.models import Event, Photo, Stop, Trip
from app.stops import day_of, shown
from app.trips import NO_TRIP
from app.words import WORDS, Problem, asked_language

HERE = Path(__file__).parent

router = APIRouter(prefix="/t", include_in_schema=False)
templates = Jinja2Templates(directory=HERE / "templates")


def clock(stop: Stop):
    time = stop.arrived_at.astimezone(LOCAL) if stop.arrived_at else stop.plan_time
    return f"{time:%H:%M}" if time else ""


def small(photo: Photo):
    return storage.view_url(storage.small_key(photo.storage_key))


templates.env.filters |= {
    "clock": clock,
    "small": small,
    "large": lambda photo: storage.view_url(photo.storage_key),
}


@dataclass
class Day:
    number: int
    date: date
    stops: list[tuple[Stop, list[Photo]]] = field(default_factory=list)
    # 어디서 찍었는지 몰라서 장소에 들어가지 못한 사진
    loose: list[Photo] = field(default_factory=list)


def shared_trip(code: str, db: Db) -> Trip | None:
    everything = selectinload(Trip.photos), selectinload(Trip.stops).selectinload(Stop.photos)
    return db.scalar(select(Trip).where(Trip.share_code == code, Trip.visibility == "link").options(*everything))


def days_of(trip: Trip) -> list[Day]:
    length = (trip.end_date - trip.start_date).days + 1
    days = {n: Day(n, trip.start_date + timedelta(days=n - 1)) for n in range(1, length + 1)}
    for stop in open_stops(trip):
        if day := days.get(day_of(trip, stop)):
            day.stops.append((stop, sorted(shown(stop), key=lambda p: (p.taken_at, p.id))))
    for photo in loose_photos(trip):
        if day := days.get((local_day(photo.taken_at) - trip.start_date).days + 1):
            day.loose.append(photo)
    return [day for day in days.values() if day.stops or day.loose]


def open_stops(trip: Trip) -> list[Stop]:
    return [stop for stop in trip.stops if not stop.is_private]


def loose_photos(trip: Trip) -> list[Photo]:
    return [p for p in trip.photos if p.stop_id is None and not p.is_hidden]


# 카톡이 미리보기를 만들 때는 받는 사람의 언어를 몰라서, 여행에 적힌 말을 따른다
def language_of(trip: Trip) -> str:
    written = trip.title + "".join(stop.name for stop in open_stops(trip))
    return "ko" if re.search("[가-힣]", written) else "en"


# 카톡 미리보기에 제목 아래로 나오는 한 줄
def describe(trip: Trip) -> str:
    t = WORDS[language_of(trip)]
    stops = open_stops(trip)
    been = [stop for stop in stops if stop.arrived_at]
    names = list(dict.fromkeys(stop.name for stop in been or stops))
    days = (trip.end_date - trip.start_date).days + 1
    length = t.plan(days) if names and not been else t.length(days)
    return f"{length}, {t.names(names)}" if names else length


# 가장 오래 머문 곳, 그러니까 사진이 가장 많은 장소의 첫 사진이 대표 사진이다
def cover_of(trip: Trip) -> Photo | None:
    most = max((shown(stop) for stop in open_stops(trip)), key=len, default=[])
    return min(most or loose_photos(trip), key=lambda p: (p.taken_at, p.id), default=None)


@router.get("/{code}")
def share_page(code: str, request: Request, db: Db):
    trip = shared_trip(code, db)
    # 링크를 끈 여행과 없는 여행을 구별해 주지 않는다
    if trip is None:
        t = WORDS[asked_language(request) or "ko"]
        page = templates.TemplateResponse(request, "gone.html", {"t": t}, status_code=404)
    else:
        t = WORDS[asked_language(request) or language_of(trip)]
        days = days_of(trip)
        stops = [
            {
                "id": s.id,
                "name": s.name,
                "day": day.number,
                "planned": s.arrived_at is None,
                "latitude": s.lat,
                "longitude": s.lng,
                "photo": small(photos[0]) if photos else None,
            }
            for day in days
            for s, photos in day.stops
        ]
        # 앞단 서버를 거치면 원래 주소가 https였는지 이 값으로 안다
        scheme = request.headers.get("x-forwarded-proto", request.url.scheme)
        inside = {
            "t": t,
            "trip": trip,
            "days": days,
            "stops": stops,
            "photo_count": sum(len(photos) for day in days for photos in [day.loose, *(p for _, p in day.stops)]),
            "about": describe(trip),
            "address": f"{scheme}://{request.url.netloc}/t/{code}",
            "install_url": settings.install_url,
        }
        page = templates.TemplateResponse(request, "trip.html", inside)
    page.headers["X-Robots-Tag"] = "noindex, nofollow"
    # 링크를 끄면 바로 안 보여야 해서 저장해 두지 않게 한다
    page.headers["Cache-Control"] = "no-store"
    return page


# 브라우저가 화면을 열었을 때 보낸다. 카톡이 미리보기를 만들려고 읽어 간 것은 세지 않는다
@router.post("/{code}/events/{name}", status_code=204)
def count(code: str, name: Literal["share_page_viewed", "install_clicked"], db: Db):
    trip_id = db.scalar(select(Trip.id).where(Trip.share_code == code, Trip.visibility == "link"))
    if trip_id is None:
        raise Problem(*NO_TRIP)
    db.add(Event(name=name, trip_id=trip_id))
    db.commit()


# 저장소 주소는 1시간이면 닫혀서, 미리보기 사진은 바뀌지 않는 주소로 따로 내준다
@router.get("/{code}/cover.jpg")
def cover(code: str, db: Db):
    trip = shared_trip(code, db)
    if trip is None:
        raise Problem(*NO_TRIP)
    photo = cover_of(trip)
    if photo is None:
        return FileResponse(HERE / "static" / "cover.jpg")
    return Response(storage.read(photo.storage_key), media_type="image/jpeg", headers={"Cache-Control": "max-age=600"})
