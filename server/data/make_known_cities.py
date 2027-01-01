"""cities.csv.gz에서 여행지로 이름난 도시만 뽑아 앱에 넣는다. 사진첩에서 찾은 여행에 이름을 붙일 때 쓴다.

쓰는 법: python data/make_known_cities.py
"""
import csv
import gzip
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE.parent.parent / "app" / "src" / "lib" / "cities.ts"

# 데이터의 이름과 다르게 부르거나 한국어 이름이 없는 곳은 "부를 이름=데이터 이름"으로 적는다.
# 같은 이름이 둘이면 더 큰 도시가 나와서, 작은 쪽은 번호로 적는다
KNOWN = {
    "KR": "서울 부산 제주 강릉 속초 경주 전주 여수 대구 대전 광주 통영 거제 포항 울산 춘천 목포 군산 안동 순천 인천",
    "JP": "도쿄 오사카 교토 후쿠오카 삿포로 나고야 고베 나라 히로시마 오키나와=나하 요코하마 오타루 가나자와 센다이 하코다테 구마모토 벳푸 유후인=유후 나가사키 가고시마 미야자키 마쓰야마 다카마쓰 오카야마 시즈오카 닛코 가루이자와 다카야마 하코네 기타큐슈 돗토리 아오모리 아사히카와 니가타 이시가키 오이타 대마도=10630007 가마쿠라",
    "TW": "타이베이 가오슝 타이중 타이난 화롄",
    "CN": "상하이 베이징 칭다오 광저우 선전=Shenzhen 청두 시안 충칭 다롄 항저우 장자제 샤먼",
    "HK": "홍콩",
    "MO": "마카오",
    "TH": "방콕 치앙마이 푸껫 파타야 끄라비",
    "VN": "하노이 호찌민 다낭 냐짱 푸꾸옥=Phu_Quoc 달랏 사파=Sa_Pa 후에 호이안 하롱베이=Hạ_Long",
    "SG": "싱가포르=싱가폴",
    "MY": "쿠알라룸푸르 코타키나발루 페낭=George_Town 조호르바루",
    "ID": "자카르타 발리=덴파사르 족자카르타=Yogyakarta",
    "PH": "마닐라 세부 보라카이=Balabag",
    "KH": "씨엠립=Siem_Reap 프놈펜",
    "LA": "비엔티안 루앙프라방=루앙파방 방비엥",
    "MN": "울란바토르=울란바타르",
    "GU": "괌=타무닝",
    "US": "뉴욕 로스앤젤레스 샌프란시스코 라스베이거스 호놀룰루 시애틀 시카고 보스턴 워싱턴=Washington 샌디에이고=샌디에고 마이애미 올랜도",
    "CA": "밴쿠버 토론토 몬트리올",
    "AU": "시드니 멜버른 브리즈번 케언스 골드코스트 퍼스",
    "NZ": "오클랜드 퀸스타운",
    "GB": "런던 에든버러 맨체스터",
    "FR": "파리 니스 마르세유 리옹 스트라스부르",
    "IT": "로마 밀라노 베네치아=Venice 피렌체 나폴리",
    "ES": "바르셀로나 마드리드 세비야 그라나다",
    "PT": "리스본 포르투=Porto",
    "DE": "베를린 뮌헨 프랑크푸르트=Frankfurt_am_Main 함부르크 쾰른",
    "CH": "취리히 인터라켄 제네바 루체른",
    "AT": "빈 잘츠부르크",
    "CZ": "프라하",
    "HU": "부다페스트",
    "NL": "암스테르담",
    "BE": "브뤼셀",
    "HR": "두브로브니크 자그레브",
    "GR": "아테네",
    "TR": "이스탄불 안탈리아",
    "AE": "두바이",
    "EG": "카이로",
    "MX": "멕시코시티 칸쿤=Cancún",
    "PE": "리마 쿠스코",
    "DK": "코펜하겐",
    "SE": "스톡홀름",
    "NO": "오슬로 베르겐",
    "FI": "헬싱키",
    "IS": "레이캬비크",
    "PL": "바르샤바 크라쿠프",
    "IE": "더블린",
    "IN": "뉴델리 뭄바이",
    "UZ": "타슈켄트 사마르칸트",
    "MV": "몰디브=말레",
}

# 데이터의 이름이 영어로 흔히 부르는 이름과 다른 곳
ENGLISH = {
    "오키나와": "Okinawa", "유후인": "Yufuin", "닛코": "Nikko", "오이타": "Oita", "달랏": "Da Lat", "후에": "Hue",
    "하롱베이": "Ha Long Bay", "페낭": "Penang", "발리": "Bali", "세부": "Cebu", "보라카이": "Boracay",
    "울란바토르": "Ulaanbaatar", "괌": "Guam", "뉴욕": "New York", "워싱턴": "Washington DC", "몬트리올": "Montreal",
    "세비야": "Seville", "프랑크푸르트": "Frankfurt", "쾰른": "Cologne", "취리히": "Zurich", "루체른": "Lucerne",
    "칸쿤": "Cancun", "레이캬비크": "Reykjavik", "크라쿠프": "Krakow", "몰디브": "Maldives",
}

found = {}
with gzip.open(HERE / "cities.csv.gz", "rt", encoding="utf-8", newline="") as file:
    for number, name, name_ko, country, lat, lng, population in csv.reader(file):
        for key in (number, name, name_ko):
            if int(population) > found.get((country, key), (-1,))[0]:
                found[country, key] = int(population), name, round(float(lat), 2), round(float(lng), 2)

lines = []
for country, names in KNOWN.items():
    for entry in names.split():
        shown, _, key = entry.partition("=")
        _, name, lat, lng = found[country, (key or shown).replace("_", " ")]
        lines.append(f"  ['{shown}', '{ENGLISH.get(shown, name)}', {lat}, {lng}],\n")

OUT.write_text(
    "// server/data/make_known_cities.py로 만든 파일. 직접 고치지 않는다\n"
    "// 이름과 위치는 GeoNames(CC BY 4.0)에서 왔다\n"
    "export const CITIES: [ko: string, en: string, latitude: number, longitude: number][] = [\n" + "".join(lines) + "];\n",
    encoding="utf-8",
    newline="\n",
)
print(len(lines))
