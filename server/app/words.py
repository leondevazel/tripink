from datetime import date
from types import SimpleNamespace
from typing import Annotated

from fastapi import Depends, HTTPException, Request

WEEK = "월화수목금토일"


def month_day(day: date):
    return f"{day.month}월 {day.day}일"


def many(n: int, one: str):
    return f"{n:,} {one}{'' if n == 1 else 's'}"


ko = SimpleNamespace(
    lang="ko",
    day=lambda n: f"{n}일차",
    date=lambda d: f"{month_day(d)} {WEEK[d.weekday()]}",
    span=lambda a, b: month_day(a)
    + ("" if a == b else f" ~ {b.day}일" if (a.year, a.month) == (b.year, b.month) else f" ~ {month_day(b)}"),
    length=lambda days: f"{days - 1}박 {days}일" if days > 1 else "당일치기",
    plan=lambda days: f"{days - 1}박 {days}일 계획" if days > 1 else "당일치기 계획",
    names=lambda names: ", ".join(names[:3]) + (f" 등 {len(names)}곳" if len(names) > 3 else ""),
    places=lambda n: f"장소 {n}곳",
    planned_places=lambda n: f"계획한 장소 {n}곳",
    photos=lambda n: f"사진 {n}장",
    loose=lambda n: f"위치 없는 사진 {n}장",
    photo=lambda name, n: f"{name} 사진 {n}",
    planned="계획",
    no_places="아직 장소가 없어요",
    map="여행 경로 지도",
    google_maps="구글맵",
    viewer="사진",
    close="닫기",
    map_data="지도",
    city_names="도시 이름",
    place_names="장소 이름",
    made_with="여행 사진으로 만든 노선도",
    make="나도 만들기",
    gone="여행을 볼 수 없어요",
    gone_why="삭제됐거나 공유가 중지된 여행이에요.",
    draft="출시 전 초안입니다. 운영자 정보는 출시할 때 추가합니다.",
    operator="운영자",
    contact="문의",
    before_launch="출시 전에 추가",
    other=("en", "English"),
    traveler="여행자",
    unnamed="이름 없는 장소",
)

en = SimpleNamespace(
    lang="en",
    day=lambda n: f"Day {n}",
    date=lambda d: f"{d:%a}, {d:%b} {d.day}",
    span=lambda a, b: f"{a:%b} {a.day}"
    + ("" if a == b else f" – {b.day}" if (a.year, a.month) == (b.year, b.month) else f" – {b:%b} {b.day}"),
    length=lambda days: f"{days} days" if days > 1 else "Day trip",
    plan=lambda days: f"{days}-day plan" if days > 1 else "Day trip plan",
    names=lambda names: ", ".join(names[:3]) + (f" and {len(names) - 3} more" if len(names) > 3 else ""),
    places=lambda n: many(n, "place"),
    planned_places=lambda n: many(n, "planned place"),
    photos=lambda n: many(n, "photo"),
    loose=lambda n: f"{many(n, 'photo')} without a location",
    photo=lambda name, n: f"{name}, photo {n}",
    planned="Planned",
    no_places="No places yet",
    map="Map of the trip",
    google_maps="Google Maps",
    viewer="Photo",
    close="Close",
    map_data="Map",
    city_names="City names",
    place_names="place names",
    made_with="Made from trip photos",
    make="Make yours",
    gone="This trip isn’t available",
    gone_why="It was deleted or is no longer shared.",
    draft="This is a draft. Operator details will be added at launch.",
    operator="Operator",
    contact="Contact",
    before_launch="To be added before launch",
    other=("ko", "한국어"),
    traveler="Traveler",
    unnamed="Unnamed place",
)

WORDS = {"ko": ko, "en": en}


# 앱과 브라우저는 보는 언어를 순서대로 적어 보낸다. 적지 않았으면 None
def asked_language(request: Request) -> str | None:
    wanted = request.query_params.get("lang") or request.headers.get("accept-language")
    if not wanted:
        return None
    codes = (part.strip()[:2].lower() for part in wanted.split(","))
    return next((code for code in codes if code in WORDS), "en")


def language(request: Request) -> str:
    return asked_language(request) or "ko"


Lang = Annotated[str, Depends(language)]


# 앱 화면에 그대로 나오는 오류. main.py가 보는 언어로 골라 보낸다
class Problem(HTTPException):
    def __init__(self, status: int, ko: str, en: str):
        super().__init__(status, {"ko": ko, "en": en})
