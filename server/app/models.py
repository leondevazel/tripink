from datetime import date, datetime, time
from secrets import token_urlsafe

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    kakao_id: Mapped[str] = mapped_column(String(32), unique=True)
    nickname: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Trip(Base):
    __tablename__ = "trips"
    __table_args__ = (
        CheckConstraint("end_date >= start_date", name="trips_dates"),
        CheckConstraint("visibility in ('private', 'link')", name="trips_visibility"),
        UniqueConstraint("user_id", "app_id", name="trips_app_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # 앱이 여행을 만들 때 붙인 이름표. 같은 여행이 두 번 저장되는 걸 막는다
    app_id: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(30))
    start_date: Mapped[date]
    end_date: Mapped[date]
    # 주소를 넘겨짚어 남의 여행을 볼 수 없게 무작위로 만든다
    share_code: Mapped[str] = mapped_column(String(16), unique=True, default=lambda: token_urlsafe(12))
    visibility: Mapped[str] = mapped_column(String(10), default="link")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    photos: Mapped[list["Photo"]] = relationship(order_by="Photo.taken_at, Photo.id", passive_deletes=True)
    stops: Mapped[list["Stop"]] = relationship(
        order_by="Stop.sort_order", cascade="all, delete-orphan", passive_deletes=True
    )


class Stop(Base):
    __tablename__ = "stops"
    __table_args__ = (
        Index("ix_stops_trip_order", "trip_id", "sort_order"),
        CheckConstraint("arrived_at is not null or plan_day is not null", name="stops_when"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(60))
    lat: Mapped[float]
    lng: Mapped[float]
    # plan_day만 있으면 계획만 한 곳, 둘 다 있으면 계획대로 간 곳, arrived_at만 있으면 계획에 없던 곳
    arrived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # 여행 날짜를 미뤄도 계획이 따라오게 날짜 대신 몇 일차인지 적는다
    plan_day: Mapped[int | None]
    plan_time: Mapped[time | None]
    memo: Mapped[str] = mapped_column(String(200), default="")
    # 집처럼 알리고 싶지 않은 곳. 공유 페이지에서 사진까지 빠진다
    is_private: Mapped[bool] = mapped_column(default=False, server_default="false")
    sort_order: Mapped[int]

    photos: Mapped[list["Photo"]] = relationship(back_populates="stop", passive_deletes=True)


class Photo(Base):
    __tablename__ = "photos"
    __table_args__ = (
        Index("ix_photos_trip_taken", "trip_id", "taken_at"),
        CheckConstraint("(lat is null) = (lng is null)", name="photos_location"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"))
    stop_id: Mapped[int | None] = mapped_column(
        ForeignKey("stops.id", name="photos_stop_id_fkey", ondelete="SET NULL"), index=True
    )
    taken_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    lat: Mapped[float | None]
    lng: Mapped[float | None]
    # 위치가 없어서 시간만 보고 장소에 붙인 사진
    location_estimated: Mapped[bool] = mapped_column(default=False, server_default="false")
    storage_key: Mapped[str] = mapped_column(String(80), unique=True)
    is_hidden: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    stop: Mapped[Stop | None] = relationship(back_populates="photos")


# 서비스가 잘 쓰이는지 보는 기록
class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    # 링크로 공유 페이지를 본 사람은 누구인지 모른다
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # 여행을 지워도 센 수가 줄지 않게 번호만 적어 둔다
    trip_id: Mapped[int | None]
    name: Mapped[str] = mapped_column(String(30))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class City(Base):
    __tablename__ = "cities"
    __table_args__ = (Index("ix_cities_lat_lng", "lat", "lng"),)

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    name: Mapped[str] = mapped_column(String(200))
    name_ko: Mapped[str | None] = mapped_column(String(200))
    country_code: Mapped[str] = mapped_column(String(2))
    lat: Mapped[float]
    lng: Mapped[float]
    population: Mapped[int]


class Place(Base):
    __tablename__ = "places"
    __table_args__ = (Index("ix_places_lat_lng", "lat", "lng"),)

    # 위키데이터 번호
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    name_ko: Mapped[str] = mapped_column(String(200))
    name_en: Mapped[str | None] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20))
    lat: Mapped[float]
    lng: Mapped[float]
    # 이름이 같은 곳을 구별하는 도시 이름
    area: Mapped[str] = mapped_column(String(200))
    area_en: Mapped[str | None] = mapped_column(String(200))
    # 다른 이름까지 표기를 고르게 해서 |로 이어 붙인 것. 여기서 찾는다
    search: Mapped[str]
    # 이 장소를 다룬 위키백과 언어 수. 유명한 곳을 먼저 보여준다
    fame: Mapped[int]
