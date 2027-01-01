from datetime import datetime, time, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, model_validator
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.auth import CurrentUser, Db
from app.grouping import NEAR_METERS, Plan, Shot, center, group_shots, local_day, match_plans, meters, nearest_in_time
from app.models import Event, Photo, Stop, Trip
from app.places import stop_name
from app.trips import MyTrip
from app.words import Lang, Problem

NO_STOP = 404, "장소를 찾을 수 없어요", "Place not found"
NO_PHOTO = 404, "사진을 찾을 수 없어요", "Photo not found"

router = APIRouter()

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
Memo = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


class NewStop(BaseModel):
    name: Name | None = None
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    plan_day: int | None = Field(None, ge=1)
    arrived_at: AwareDatetime | None = None
    # 사진을 고르면 그 사진들을 떼어 내서 새 장소로 만든다
    photo_ids: list[int] = Field([], max_length=1000)

    @model_validator(mode="after")
    def check(self):
        if (self.lat is None) != (self.lng is None):
            raise ValueError("위도와 경도는 같이 있어야 해요")
        if not self.photo_ids:
            if self.name is None or self.lat is None:
                raise ValueError("이름과 위치가 있어야 해요")
            if (self.plan_day is None) == (self.arrived_at is None):
                raise ValueError("계획한 날이나 도착한 시간 중 하나를 적어 주세요")
        return self


class StopChanges(BaseModel):
    name: Name = None
    memo: Memo = None
    is_private: bool = None
    plan_day: int = Field(None, ge=1)
    plan_time: time | None = None
    arrived_at: AwareDatetime | None = None
    # 그날 몇 번째로 갈지. 0부터 센다
    order: int = Field(None, ge=0)


class PhotoChanges(BaseModel):
    is_hidden: bool = None
    stop_id: int = None


def my_stop(stop_id: int, user: CurrentUser, db: Db):
    stop = db.scalar(select(Stop).join(Trip).where(Stop.id == stop_id, Trip.user_id == user.id))
    if stop is None:
        raise Problem(*NO_STOP)
    return stop


def my_photo(photo_id: int, user: CurrentUser, db: Db):
    photo = db.scalar(select(Photo).join(Trip).where(Photo.id == photo_id, Trip.user_id == user.id))
    if photo is None:
        raise Problem(*NO_PHOTO)
    return photo


# 두 폰에서 한꺼번에 고쳐도 순서가 꼬이지 않게 한 번에 하나씩 고친다
def locked(db: Db, trip_id: int) -> Trip:
    everything = selectinload(Trip.photos), selectinload(Trip.stops).selectinload(Stop.photos)
    found = select(Trip).where(Trip.id == trip_id).options(*everything)
    return db.scalar(found.with_for_update().execution_options(populate_existing=True))


def day_of(trip: Trip, stop: Stop) -> int:
    if stop.arrived_at is None:
        return stop.plan_day
    return (local_day(stop.arrived_at) - trip.start_date).days + 1


def shown(stop: Stop) -> list[Photo]:
    return [p for p in stop.photos if not p.is_hidden]


def check_day(trip: Trip, stop: Stop):
    if not 1 <= day_of(trip, stop) <= (trip.end_date - trip.start_date).days + 1:
        raise Problem(422, "여행 기간 밖의 날짜예요", "This date is outside the trip")


# 첫날과 마지막 날의 집처럼 같은 곳에 여러 번 들른 것
def same_place(trip: Trip, stop: Stop) -> list[Stop]:
    return [s for s in trip.stops if s is stop or (s.name == stop.name and meters(s, stop) <= NEAR_METERS)]


# 다녀온 곳은 도착한 시간에 맞는 자리로, 계획만 한 곳은 그날 맨 뒤로 보낸다
def spot_for(today: list[Stop], stop: Stop, now: int | None) -> int:
    if stop.arrived_at is None:
        return len(today) if now is None else now
    before = [i for i, s in enumerate(today) if s.arrived_at and s.arrived_at <= stop.arrived_at]
    after = [i for i, s in enumerate(today) if s.arrived_at and s.arrived_at > stop.arrived_at]
    # 계획한 순서대로 다녀왔으면 그 자리에 둔다
    if now is not None and all(i < now for i in before) and all(i >= now for i in after):
        return now
    if before:
        return before[-1] + 1
    return after[0] if after else 0


def arrange(trip: Trip, stop: Stop, order: int | None = None):
    line = sorted((s for s in trip.stops if s.sort_order is not None), key=lambda s: (day_of(trip, s), s.sort_order))
    day = day_of(trip, stop)
    today = [s for s in line if day_of(trip, s) == day]
    now = today.index(stop) if stop in today else None
    others = [s for s in line if s not in today and s is not stop]
    if now is not None:
        today.remove(stop)
    today.insert(spot_for(today, stop, now) if order is None else order, stop)
    for i, s in enumerate(sorted(others + today, key=lambda s: day_of(trip, s))):
        s.sort_order = i


# 사진으로 정한 도착 시간과 위치. 시간만 보고 붙인 사진은 셈에 넣지 않는다
def from_photos(stop: Stop):
    photos = [p for p in shown(stop) if not p.location_estimated]
    located = [p for p in photos if p.lat is not None]
    return min((p.taken_at for p in photos), default=None), center(located) if located else None


# 사진이 들고 나면 시간과 위치를 다시 셈한다. 손으로 고친 시간과 계획한 위치는 그대로 둔다
def follow_photos(stop: Stop, before):
    was_time, was_center = before
    now_time, now_center = from_photos(stop)
    if now_time and (was_time is None or stop.arrived_at == was_time):
        stop.arrived_at = now_time
    if now_center and stop.plan_day is None and (stop.lat, stop.lng) == was_center:
        stop.lat, stop.lng = now_center


@router.post("/trips/{trip_id}/build", status_code=204)
def build(trip: MyTrip, db: Db, lang: Lang):
    trip = locked(db, trip.id)
    photos = [p for p in trip.photos if not p.is_hidden]
    stops = {stop.id: stop for stop in trip.stops}
    before = {stop: from_photos(stop) for stop in trip.stops}

    planned = [s for s in trip.stops if s.plan_day is not None or not shown(s)]
    plans = [Plan(s.id, trip.start_date + timedelta(days=day_of(trip, s) - 1), s.lat, s.lng) for s in planned]

    located = [Shot(p.id, p.taken_at, p.lat, p.lng, p.stop_id) for p in photos if p.lat is not None]
    by_plan = match_plans([shot for shot in located if shot.stop is None], plans)
    in_plan = {stop.id for stop in planned}
    rest = group_shots([shot for shot in located if shot.id not in by_plan and shot.stop not in in_plan])

    of_id = {p.id: p for p in photos}
    for photo_id, stop_id in (by_plan | rest.joined).items():
        of_id[photo_id].stop = stops[stop_id]
    # 도착 시간이 새로 생긴 장소는 순서도 다시 찾아 준다
    arrived = []
    for stop, was in before.items():
        planned_only = stop.arrived_at is None
        follow_photos(stop, was)
        if planned_only and stop.arrived_at:
            arrived.append((stop, stop.arrived_at))
            stop.arrived_at = None

    for ids in rest.new:
        group = [of_id[i] for i in ids]
        lat, lng = center(group)
        near = [(away, plan.stop) for plan in plans if (away := meters(plan, Shot(0, None, lat, lng))) <= NEAR_METERS]
        name = stops[min(near)[1]].name if near else stop_name(db, lat, lng, lang)
        # 숨긴 곳 바로 옆에 새 장소가 생기면 그곳이 드러나니까 같이 숨긴다
        hidden = any(s.is_private and meters(s, Shot(0, None, lat, lng)) <= NEAR_METERS for s in stops.values())
        stop = Stop(name=name, lat=lat, lng=lng, memo="", is_private=hidden, photos=group)
        arrived.append((stop, group[0].taken_at))

    for stop, arrived_at in sorted(arrived, key=lambda pair: pair[1]):
        stop.arrived_at = arrived_at
        if stop.trip_id is None:
            trip.stops.append(stop)
        arrange(trip, stop)

    db.flush()
    unlocated = [p for p in photos if p.lat is None and (p.stop is None or p.location_estimated)]
    visits = [(p.taken_at, p.stop.id) for p in photos if p.stop and not p.location_estimated]
    visits += [(s.arrived_at, s.id) for s in trip.stops if s.arrived_at and not shown(s)]
    stops = {stop.id: stop for stop in trip.stops}
    for photo in unlocated:
        photo.stop = stops.get(nearest_in_time(Shot(photo.id, photo.taken_at), visits))
        photo.location_estimated = photo.stop is not None
    if any(shown(stop) for stop in trip.stops):
        db.add(Event(name="trip_built", user_id=trip.user_id, trip_id=trip.id))
    db.commit()


@router.post("/trips/{trip_id}/stops", status_code=201)
def add_stop(body: NewStop, trip: MyTrip, db: Db, lang: Lang) -> int:
    trip = locked(db, trip.id)
    wanted = set(body.photo_ids)
    photos = [p for p in trip.photos if p.id in wanted and not p.is_hidden]
    if len(photos) != len(wanted):
        raise Problem(*NO_PHOTO)

    stop = Stop(name=body.name, lat=body.lat, lng=body.lng, plan_day=body.plan_day, arrived_at=body.arrived_at, memo="")
    if photos:
        stop.plan_day, stop.arrived_at = None, photos[0].taken_at
        located = [p for p in photos if p.lat is not None]
        origin = next((p.stop for p in photos if p.stop), None)
        if stop.lat is None:
            if located:
                stop.lat, stop.lng = center(located)
            elif origin:
                stop.lat, stop.lng = origin.lat, origin.lng
            else:
                raise Problem(
                    422, "위치 정보가 없는 사진이라 장소를 선택해야 해요", "These photos have no location. Choose a place"
                )
        stop.name = stop.name or (origin.name if origin else stop_name(db, stop.lat, stop.lng, lang))
        stop.is_private = any(p.stop and p.stop.is_private for p in photos)
    else:
        check_day(trip, stop)
    if stop.plan_day and not any(s.plan_day for s in trip.stops):
        db.add(Event(name="plan_created", user_id=trip.user_id, trip_id=trip.id))
    trip.stops.append(stop)
    move_photos(trip, photos, stop)
    arrange(trip, stop)
    db.commit()
    return stop.id


def move_photos(trip: Trip, photos: list[Photo], stop: Stop):
    sources = {p.stop: from_photos(p.stop) for p in photos if p.stop and p.stop is not stop}
    for photo in photos:
        photo.stop = stop
        photo.location_estimated = False
    for source, was in sources.items():
        # 사진을 모두 옮겨서 빈 장소는 없앤다. 두 장소를 합칠 때 이렇게 된다
        if not source.photos and source.plan_day is None and not source.memo:
            trip.stops.remove(source)
        else:
            follow_photos(source, was)


@router.patch("/stops/{stop_id}", status_code=204)
def update_stop(body: StopChanges, stop: Annotated[Stop, Depends(my_stop)], db: Db):
    trip = locked(db, stop.trip_id)
    changes = body.model_dump(exclude_unset=True)
    order = changes.pop("order", None)
    day, arrived = day_of(trip, stop), stop.arrived_at
    if (is_private := changes.pop("is_private", None)) is not None:
        for s in same_place(trip, stop):
            s.is_private = is_private
    for name, value in changes.items():
        setattr(stop, name, value)
    if stop.arrived_at is None and (stop.plan_day is None or shown(stop)):
        raise Problem(
            422,
            "사진이 있거나 계획에 없던 장소는 방문 표시를 해제할 수 없어요",
            "Places with photos, or that weren’t planned, stay marked as visited",
        )
    check_day(trip, stop)
    if order is not None or day_of(trip, stop) != day or stop.arrived_at != arrived:
        arrange(trip, stop, order)
    db.commit()


@router.delete("/stops/{stop_id}", status_code=204)
def delete_stop(stop: Annotated[Stop, Depends(my_stop)], db: Db):
    # 사진까지 숨겨야 다시 묶을 때 같은 장소가 또 생기지 않는다
    for photo in stop.photos:
        photo.is_hidden = True
        photo.location_estimated = False
    db.delete(stop)
    db.commit()


@router.patch("/photos/{photo_id}", status_code=204)
def update_photo(body: PhotoChanges, photo: Annotated[Photo, Depends(my_photo)], db: Db):
    trip = locked(db, photo.trip_id)
    if body.stop_id is not None:
        stop = next((s for s in trip.stops if s.id == body.stop_id), None)
        if stop is None:
            raise Problem(*NO_STOP)
        if photo.stop is not stop:
            planned_only = stop.arrived_at is None
            was = from_photos(stop)
            move_photos(trip, [photo], stop)
            follow_photos(stop, was)
            if planned_only:
                arrange(trip, stop)
    if body.is_hidden is not None:
        was = from_photos(photo.stop) if photo.stop else None
        photo.is_hidden = body.is_hidden
        if photo.stop:
            follow_photos(photo.stop, was)
    db.commit()
