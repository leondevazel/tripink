import re
from datetime import date, datetime, time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app import storage
from app.auth import CurrentUser, Db
from app.models import Event, Photo, Trip
from app.words import Problem

MAX_PHOTO_BYTES = 3 * 1024 * 1024
MAX_SMALL_BYTES = 600 * 1024
MAX_AT_ONCE = 100
# 무료 저장 공간을 한 사람이 다 쓰지 않게 계정마다 사진 수를 막는다
MAX_PHOTOS = 3000
# 날짜를 하나하나 세는 화면이 있어서 끝없이 긴 여행은 받지 않는다
MAX_DAYS = 1000
NO_TRIP = 404, "여행을 찾을 수 없어요", "Trip not found"

router = APIRouter(prefix="/trips")

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]


class NewTrip(BaseModel):
    app_id: Annotated[str, Field(pattern=r"^[0-9a-z]{1,20}$")]
    title: Title
    start_date: date
    end_date: date


class TripChanges(BaseModel):
    title: Title = None
    start_date: date = None
    end_date: date = None
    visibility: Literal["private", "link"] = None


class TripOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    app_id: str
    title: str
    start_date: date
    end_date: date
    visibility: str
    share_code: str
    created_at: datetime


class TripListed(TripOut):
    photo_count: int


class StopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    lat: float
    lng: float
    arrived_at: datetime | None
    plan_day: int | None
    plan_time: time | None
    memo: str
    is_private: bool


class PhotoOut(BaseModel):
    id: int
    storage_key: str
    taken_at: datetime
    lat: float | None
    lng: float | None
    stop_id: int | None
    location_estimated: bool
    is_hidden: bool
    url: str
    small_url: str


class TripDetail(TripOut):
    # 가는 순서대로
    stops: list[StopOut]
    photos: list[PhotoOut]


class PhotoSize(BaseModel):
    size: int = Field(gt=0, le=MAX_PHOTO_BYTES)
    small_size: int = Field(gt=0, le=MAX_SMALL_BYTES)


class UploadRequest(BaseModel):
    photos: list[PhotoSize] = Field(min_length=1, max_length=MAX_AT_ONCE)


class UploadSlot(BaseModel):
    storage_key: str
    url: str
    small_url: str


class NewPhoto(BaseModel):
    storage_key: str
    taken_at: AwareDatetime
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)

    @model_validator(mode="after")
    def check_location(self):
        if (self.lat is None) != (self.lng is None):
            raise ValueError("위도와 경도는 같이 있어야 해요")
        return self


class NewPhotos(BaseModel):
    photos: list[NewPhoto] = Field(min_length=1, max_length=MAX_AT_ONCE)


def check_dates(start: date, end: date):
    if end < start:
        raise Problem(422, "종료일이 시작일보다 빨라요", "The end date is before the start date")
    if (end - start).days >= MAX_DAYS:
        raise Problem(422, f"여행은 {MAX_DAYS:,}일까지 만들 수 있어요", f"A trip can be up to {MAX_DAYS:,} days long")


# 없는 여행과 남의 여행에 똑같이 답해서, 남의 여행이 있다는 것도 알 수 없게 한다
def my_trip(trip_id: int, user: CurrentUser, db: Db):
    trip = db.scalar(select(Trip).where(Trip.id == trip_id, Trip.user_id == user.id))
    if trip is None:
        raise Problem(*NO_TRIP)
    return trip


MyTrip = Annotated[Trip, Depends(my_trip)]


@router.get("")
def list_trips(user: CurrentUser, db: Db) -> list[TripListed]:
    count = select(func.count()).where(Photo.trip_id == Trip.id, ~Photo.is_hidden).scalar_subquery()
    rows = db.execute(
        select(Trip, count).where(Trip.user_id == user.id).order_by(Trip.start_date.desc(), Trip.id.desc())
    )
    return [TripListed(**TripOut.model_validate(trip).model_dump(), photo_count=n) for trip, n in rows]


@router.post("", status_code=201)
def create_trip(body: NewTrip, user: CurrentUser, db: Db) -> TripOut:
    check_dates(body.start_date, body.end_date)
    # 답이 끊겨서 앱이 다시 보내면 새로 만들지 않고 먼저 만든 여행을 돌려준다
    made = db.scalar(
        insert(Trip)
        .values(user_id=user.id, **body.model_dump())
        .on_conflict_do_nothing(constraint="trips_app_id")
        .returning(Trip.id)
    )
    if made:
        db.add(Event(name="trip_created", user_id=user.id, trip_id=made))
    db.commit()
    return db.scalar(select(Trip).where(Trip.user_id == user.id, Trip.app_id == body.app_id))


@router.get("/{trip_id}")
def get_trip(trip: MyTrip) -> TripDetail:
    photos = [
        PhotoOut(
            id=p.id,
            storage_key=p.storage_key,
            taken_at=p.taken_at,
            lat=p.lat,
            lng=p.lng,
            stop_id=p.stop_id,
            location_estimated=p.location_estimated,
            is_hidden=p.is_hidden,
            url=storage.view_url(p.storage_key),
            small_url=storage.view_url(storage.small_key(p.storage_key)),
        )
        for p in trip.photos
    ]
    return TripDetail(**TripOut.model_validate(trip).model_dump(), stops=trip.stops, photos=photos)


@router.patch("/{trip_id}")
def update_trip(body: TripChanges, trip: MyTrip, db: Db) -> TripOut:
    for name, value in body.model_dump(exclude_unset=True).items():
        setattr(trip, name, value)
    check_dates(trip.start_date, trip.end_date)
    # 여행이 짧아지면 넘치는 계획은 마지막 날로 모은다
    days = (trip.end_date - trip.start_date).days + 1
    for stop in trip.stops:
        if stop.plan_day and stop.plan_day > days:
            stop.plan_day = days
    db.commit()
    return trip


@router.delete("/{trip_id}", status_code=204)
def delete_trip(trip: MyTrip, db: Db):
    # 사진을 먼저 지운다. 중간에 실패하면 여행이 남아 있어서 다시 지울 수 있다
    storage.delete_folder(trip.id)
    db.delete(trip)
    db.commit()


@router.post("/{trip_id}/shared", status_code=204)
def count_shared(trip: MyTrip, db: Db):
    db.add(Event(name="share_link_copied", user_id=trip.user_id, trip_id=trip.id))
    db.commit()


@router.post("/{trip_id}/upload-urls")
def create_upload_urls(body: UploadRequest, trip: MyTrip, db: Db) -> list[UploadSlot]:
    saved = db.scalar(select(func.count(Photo.id)).join(Trip).where(Trip.user_id == trip.user_id))
    if saved + len(body.photos) > MAX_PHOTOS:
        raise Problem(
            422,
            f"사진은 {MAX_PHOTOS:,}장까지 저장할 수 있어요 (현재 {saved:,}장)",
            f"You can save up to {MAX_PHOTOS:,} photos ({saved:,} saved)",
        )
    slots = []
    for photo in body.photos:
        key = storage.new_key(trip.id)
        url = storage.upload_url(key, photo.size)
        small_url = storage.upload_url(storage.small_key(key), photo.small_size)
        slots.append(UploadSlot(storage_key=key, url=url, small_url=small_url))
    return slots


@router.post("/{trip_id}/photos", status_code=204)
def add_photos(body: NewPhotos, trip: MyTrip, db: Db):
    ours = re.compile(re.escape(storage.folder_of(trip.id)) + r"[0-9a-f]{32}\.jpg")
    if not all(ours.fullmatch(photo.storage_key) for photo in body.photos):
        raise Problem(422, "이 여행에 올린 사진이 아니에요", "These photos weren’t uploaded to this trip")
    rows = [{"trip_id": trip.id, **photo.model_dump()} for photo in body.photos]
    # 인터넷이 끊겨 같은 요청이 두 번 와도 사진이 두 장이 되지 않는다
    db.execute(insert(Photo).values(rows).on_conflict_do_nothing(index_elements=[Photo.storage_key]))
    db.commit()
