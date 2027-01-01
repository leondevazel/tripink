"""위키데이터에서 한국어 이름이 있는 일본 장소를 받아 places.csv.gz를 만든다. 영어 이름도 있으면 같이 받는다.

쓰는 법: python data/make_places.py (cities.csv.gz가 먼저 있어야 한다)
"""
import csv
import gzip
import re
import sys
from collections import Counter, defaultdict
from math import cos, hypot, radians, sqrt
from pathlib import Path

from wikidata import ask, ask_each

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))

from app.places import CITY_REACH, KM_PER_DEGREE, search_key

# 위에서부터 먼저 맞는 종류로 정한다. 여기 없는 것(사건, 행정구역, 도로, 회사, 학교)은 여행지로 보지 않는다
KINDS = {
    "역": "Q55488 Q2175765",
    "공항": "Q1248784",
    "성": "Q23413 Q92026",
    "신사": "Q845945",
    "절": "Q5393308",
    "온천": "Q177380",
    "놀이공원": "Q2416723 Q194195",
    "수족관": "Q2281788",
    "동물원": "Q43501",
    "미술관": "Q207694",
    "박물관": "Q33506",
    "시장": "Q330284 Q219760 Q37654",
    "쇼핑": "Q11315 Q216107 Q96288605 Q655686",
    "호텔": "Q27686 Q562930",
    "궁": "Q16560",
    "정원": "Q1107656",
    "공원": "Q22698 Q46169",
    "기념물": "Q4989906 Q5003624",
    "유적": "Q839954 Q1141225 Q1044204",
    "성당과 교회": "Q16970",
    "건물": "Q11303 Q18142",
    "타워": "Q12518 Q39715",
    "경기장": "Q1076486",
    "공연장": "Q24354 Q18674739 Q57660343",
    "폭포": "Q34038",
    "해변": "Q40080",
    "호수": "Q23397",
    "곶": "Q185113",
    "동굴": "Q35509",
    "숲": "Q4421",
    "계곡": "Q39816",
    "산": "Q8502",
    "섬": "Q23442",
    "케이블카": "Q498002",
    "다리": "Q12280",
}
# 동네 이름은 상위 종류를 따라가면 시와 구까지 딸려 와서, 꼭 이 종류일 때만 넣는다
TOWNS = {"Q5327369", "Q66364404", "Q123705", "Q65948724", "Q2983893", "Q1133961"}
STREETS = {"Q79007", "Q3352369"}
SCHOOLS = "Q3914 Q3918"
OLD_TOWN = "Q18663566"
DISPUTED = "Q15239622"
NOT_STATIONS = {"Q4663385", "Q106772341", "Q55493", "Q19563580", "Q953806", "Q494829"}
# 지금은 없어졌어도 터나 다시 지은 건물을 보러 가는 곳
STILL_VISITED = {"성", "신사", "절", "유적", "기념물", "궁"}
TOO_BIG = {"일본", "홋카이도", "혼슈", "규슈", "시코쿠"}

types = defaultdict(set)
for row in ask(
    'SELECT ?i ?k WHERE { ?i wdt:P17 wd:Q17; wdt:P625 []; wdt:P31 ?k; rdfs:label ?l. FILTER(lang(?l)="ko") }'
):
    types[row["i"]].add(row["k"])
wanted = [f"wd:{item}" for item, kinds in types.items() if not kinds & {OLD_TOWN, DISPUTED}]

roots = " ".join(f"wd:{root}" for root in f"{' '.join(KINDS.values())} {SCHOOLS}".split())
above = defaultdict(set)
for row in ask_each(
    "SELECT ?k ?up WHERE { VALUES ?k { %s } VALUES ?up { " + roots + " } ?k wdt:P279* ?up }",
    [f"wd:{kind}" for kind in set().union(*types.values())],
    150,
):
    above[row["k"]].add(row["up"])


def kind_of(item, name):
    own = types[item]
    up = set().union(*(above[kind] for kind in own))
    if up & set(SCHOOLS.split()) or name in TOO_BIG or re.search(r"제\d+호|신호장|화물|기지$", name):
        return None
    for kind, ids in KINDS.items():
        if up & set(ids.split()) and not (kind == "역" and own & NOT_STATIONS):
            return kind
    if own & TOWNS and not re.search("[시구군]$", name):
        return "동네"
    return "거리" if own & STREETS and not name.endswith("도로") else None


places = []
for row in ask_each(
    "SELECT ?i ?name ?fame (SAMPLE(?c) AS ?at) (GROUP_CONCAT(DISTINCT ?a; separator='|') AS ?also) "
    "(SAMPLE(?end) AS ?gone) WHERE { VALUES ?i { %s } ?i wdt:P625 ?c; wikibase:sitelinks ?fame; rdfs:label ?name. "
    "FILTER(lang(?name)='ko') OPTIONAL { ?i skos:altLabel ?a. FILTER(lang(?a)='ko') } "
    "OPTIONAL { ?i wdt:P576|wdt:P3999 ?end } } GROUP BY ?i ?name ?fame",
    wanted,
    400,
):
    kind = kind_of(row["i"], row["name"])
    if kind is None or ("gone" in row and kind not in STILL_VISITED):
        continue
    lng, lat = map(float, re.findall(r"-?[\d.]+(?:E-?\d+)?", row["at"]))
    places.append((int(row["fame"]), row["i"], row["name"], kind, lat, lng, row["also"]))

english = {
    row["i"]: (row["name"], row["also"])
    for row in ask_each(
        "SELECT ?i ?name (GROUP_CONCAT(DISTINCT ?a; separator='|') AS ?also) WHERE { VALUES ?i { %s } "
        "?i rdfs:label ?name. FILTER(lang(?name)='en') OPTIONAL { ?i skos:altLabel ?a. FILTER(lang(?a)='en') } } "
        "GROUP BY ?i ?name",
        [f"wd:{place[1]}" for place in places],
        400,
    )
}

with gzip.open(HERE / "cities.csv.gz", "rt", encoding="utf-8") as file:
    cities = [
        (float(lat), float(lng), sqrt(int(people)) * CITY_REACH, ko or name, name)
        for _, name, ko, country, lat, lng, people in csv.reader(file)
        if country == "JP"
    ]


def km(lat, lng, other_lat, other_lng):
    return hypot(other_lat - lat, (other_lng - lng) * cos(radians(lat))) * KM_PER_DEGREE


kept = defaultdict(list)
with gzip.open(HERE / "places.csv.gz", "wt", encoding="utf-8", newline="") as file:
    out = csv.writer(file, lineterminator="\n")
    for fame, item, name, kind, lat, lng, also in sorted(places, key=lambda place: (-place[0], place[1])):
        # 노선마다 따로 등록된 같은 역은 유명한 것 하나만 남긴다
        if any(km(lat, lng, *spot) < 0.4 for spot in kept[name, kind]):
            continue
        kept[name, kind].append((lat, lng))
        area, area_en = min(cities, key=lambda city: km(lat, lng, city[0], city[1]) - city[2])[3:]
        name_en, also_en = english.get(item, ("", ""))
        keys = dict.fromkeys(filter(None, map(search_key, [name, *also.split("|"), name_en, *also_en.split("|")])))
        keys = f"|{'|'.join(keys)}|"
        out.writerow([item[1:], name, name_en, kind, round(lat, 6), round(lng, 6), area, area_en, keys, fame])
print(Counter(kind for (_, kind), spots in kept.items() for _ in spots))
