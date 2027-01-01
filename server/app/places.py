from math import cos, radians
from unicodedata import normalize

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import case, func, select

from app.auth import CurrentUser, Db
from app.models import City, Place
from app.words import WORDS, Lang

KM_PER_DEGREE = 111.2
# 인구가 많은 도시는 넓다고 보고 시내 반지름을 어림한다. 오사카 10km, 교토 7km쯤 된다
CITY_REACH = 0.006
AROUND_KM = 100
NEARBY_KM = 1
LANDMARK_KM = 0.3

# 도쿄와 토쿄, 쓰텐카쿠와 츠텐카쿠처럼 적는 법만 다른 이름을 같게 본다
LEADS = dict(zip("ㅋㄲㅌㄸㅍㅃㅆㅊㅉ", "ㄱㄱㄷㄷㅂㅂㅅㅈㅈ"))
CONSONANTS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"
VOWELS = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"
PLAIN_VOWELS = dict(zip("ㅑㅕㅛㅠ", "ㅏㅓㅗㅜ"))

KINDS_EN = {
    "역": "Station", "공항": "Airport", "성": "Castle", "신사": "Shrine", "절": "Temple", "온천": "Hot spring",
    "놀이공원": "Theme park", "수족관": "Aquarium", "동물원": "Zoo", "미술관": "Art museum", "박물관": "Museum",
    "시장": "Market", "쇼핑": "Shopping", "호텔": "Hotel", "궁": "Palace", "정원": "Garden", "공원": "Park",
    "기념물": "Monument", "유적": "Historic site", "성당과 교회": "Church", "건물": "Building", "타워": "Tower",
    "경기장": "Stadium", "공연장": "Theater", "폭포": "Waterfall", "해변": "Beach", "호수": "Lake", "곶": "Cape",
    "동굴": "Cave", "숲": "Forest", "계곡": "Valley", "산": "Mountain", "섬": "Island", "케이블카": "Cable car",
    "다리": "Bridge", "동네": "Neighborhood", "거리": "Street",
}

router = APIRouter()


class PlaceOut(BaseModel):
    id: int
    name: str
    # name이 생기기 전에 설치한 앱이 읽는다
    name_ko: str
    kind: str
    area: str
    lat: float
    lng: float


def search_key(text: str) -> str:
    key = ""
    for letter in filter(str.isalnum, text.lower()):
        if letter in "쓰츠쯔":
            letter = "즈"
        if "가" <= letter <= "힣":
            rest, tail = divmod(ord(letter) - ord("가"), 28)
            lead, vowel = CONSONANTS[rest // 21], VOWELS[rest % 21]
            lead = LEADS.get(lead, lead)
            if lead == "ㅈ":
                vowel = PLAIN_VOWELS.get(vowel, vowel)
            letter = chr(ord("가") + (CONSONANTS.index(lead) * 21 + VOWELS.index(vowel)) * 28 + tail)
        else:
            # Dōtonbori는 dotonbori로도 찾을 수 있게 글자 위 표시를 뗀다
            letter = normalize("NFD", letter)[0]
        key += letter
    return key


def distance(table, lat, lng):
    north = (table.lat - lat) * KM_PER_DEGREE
    east = (table.lng - lng) * KM_PER_DEGREE * cos(radians(lat))
    return func.sqrt(north * north + east * east)


# 번호표가 붙은 네모 칸 안에서만 찾아야 빠르다
def within(table, lat, lng, km):
    tall = km / KM_PER_DEGREE
    wide = tall / max(cos(radians(lat)), 0.01)
    return table.lat.between(lat - tall, lat + tall) & table.lng.between(lng - wide, lng + wide)


# 시청까지 거리만 재면 도톤보리가 오사카가 아니라 옆의 작은 마을이 된다. 도시 크기를 빼고 잰다
def city_name(db: Db, lat: float, lng: float, lang: str) -> str:
    edge = distance(City, lat, lng) - func.sqrt(City.population) * CITY_REACH
    name = City.name if lang == "en" else func.coalesce(City.name_ko, City.name)
    near = select(name).where(within(City, lat, lng, AROUND_KM))
    return db.scalar(near.order_by(edge).limit(1)) or WORDS[lang].unnamed


# 근처에 이름난 곳이 있으면 그 이름을 쓴다. 가깝고 유명할수록 앞서고, 역이나 다리는 절반만 쳐준다
def stop_name(db: Db, lat: float, lng: float, lang: str) -> str:
    away = distance(Place, lat, lng)
    weight = case((Place.kind.in_(["역", "다리", "건물"]), 0.5), else_=1)
    name = func.coalesce(Place.name_en, Place.name_ko) if lang == "en" else Place.name_ko
    near = select(name).where(within(Place, lat, lng, LANDMARK_KM), away < LANDMARK_KM, Place.kind != "호텔")
    best = near.order_by((Place.fame * weight / (1 + 100 * away * away)).desc(), Place.id).limit(1)
    return db.scalar(best) or city_name(db, lat, lng, lang)


def told(place: Place, lang: str) -> PlaceOut:
    name, kind, area = place.name_ko, place.kind, place.area
    if lang == "en":
        name, kind, area = place.name_en or name, KINDS_EN[kind], place.area_en or area
    return PlaceOut(id=place.id, name=name, name_ko=name, kind=kind, area=area, lat=place.lat, lng=place.lng)


@router.get("/places")
def search_places(
    user: CurrentUser,
    db: Db,
    lang: Lang,
    q: str = Query("", max_length=50),
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
) -> list[PlaceOut]:
    word = search_key(q)
    here = lat is not None and lng is not None
    if not word:
        if not here:
            return []
        close = select(Place).where(within(Place, lat, lng, NEARBY_KM))
        close = close.order_by(distance(Place, lat, lng)).limit(10)
        return [told(place, lang) for place in db.scalars(close)]

    found = select(Place).where(Place.search.contains(word, autoescape=True))
    order = [
        Place.search.contains(f"|{word}|", autoescape=True).desc(),
        Place.search.contains(f"|{word}", autoescape=True).desc(),
    ]
    # 오사카 여행이면 이름이 같은 곳 중에 오사카 근처를 먼저 보여준다
    if here:
        order.append(within(Place, lat, lng, AROUND_KM).desc())
    found = found.order_by(*order, Place.fame.desc(), Place.id).limit(20)
    return [told(place, lang) for place in db.scalars(found)]
