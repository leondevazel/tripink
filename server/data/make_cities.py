"""GeoNames 도시 목록에 한국어와 영어 이름을 붙여 cities.csv.gz를 만든다.

쓰는 법: python data/make_cities.py cities1000.txt
받는 곳: https://download.geonames.org/export/dump/cities1000.zip
"""
import csv
import gzip
import re
import sys
from collections import defaultdict
from math import cos, hypot, radians
from pathlib import Path
from unicodedata import normalize

from wikidata import ask, ask_each

HANGUL = re.compile("[가-힣]")
# 작은 마을까지 이름을 물어볼 나라
CLOSE_BY = {"JP", "KR", "TW", "VN", "TH", "HK", "MO", "SG"}
# 위키데이터에 엉뚱하게 일본어 읽기로 적힌 한국 지명
WRONG = {"Reiko", "Enjitsu"}


def tidy(label, name, country):
    label = re.sub(r"\s*\(.*\)", "", label)
    label = re.sub(r"(특별시|광역시|특별자치시)$", "", label) or label
    # 오사카시는 오사카로 줄이지만, 아카시처럼 원래 시로 끝나는 이름은 그대로 둔다
    if label.endswith("시시") or (label.endswith("시") and not re.search("[a-z]sh?i$", name.lower())):
        label = label[:-1].rstrip()
    if country == "JP" and len(label) > 2:
        label = re.sub(r"\s*[정촌]$", "", label)
    return "도쿄" if label == "도쿄도" else label


def plain(text):
    return "".join(filter(str.isalpha, normalize("NFD", text))).lower()


# 먼 나라는 GeoNames 이름이 이미 영어다. 가까운 나라는 Nara-shi처럼 적혀 있어서 위키데이터 이름을 쓴다
def tidy_en(label, name, country):
    label = re.sub(r"\s*\(.*\)|, .*", "", label)
    same = plain(label) == plain(name) or re.match(re.escape(name) + "[ -]", label)
    if country not in CLOSE_BY or same or len(label) < 2 or label in WRONG:
        label = name
    if country in {"JP", "KR", "TW"}:
        label = re.sub("-(shi|chō|machi|son|mura|si|gun)$| (City|County|District)$", "", label)
    return label


with open(sys.argv[1], encoding="utf-8") as file:
    rows = [line.rstrip("\n").split("\t") for line in file]

labels = {"ko": {}, "en": {}}
asked = [f'"{r[0]}"' for r in rows if int(r[14]) >= 15000 or r[8] in CLOSE_BY]
for row in ask_each(
    'SELECT ?g ?l (LANG(?l) AS ?lang) WHERE { VALUES ?g { %s } ?i wdt:P1566 ?g; wikibase:sitelinks ?n; rdfs:label ?l. '
    'FILTER(lang(?l) IN ("ko", "en")) } ORDER BY ?n',
    asked,
    1500,
):
    labels[row["lang"]][row["g"]] = row["l"]

# 일본 시군구는 번호가 안 맞는 게 많아서 일본어 이름과 위치로 한 번 더 찾는다
towns = defaultdict(list)
for row in ask(
    'SELECT ?ja ?ko ?en ?at WHERE { ?i wdt:P31/wdt:P279* wd:Q1054813; wdt:P17 wd:Q17; wdt:P625 ?at; '
    'rdfs:label ?ja, ?ko, ?en. FILTER(lang(?ja)="ja" && lang(?ko)="ko" && lang(?en)="en") '
    'MINUS { ?i wdt:P31 wd:Q18663566 } }'
):
    lng, lat = map(float, re.findall(r"-?[\d.]+", row["at"]))
    towns[row["ja"]].append((lat, lng, row["ko"], row["en"]))


def japanese_town(row):
    lat, lng = float(row[4]), float(row[5])
    for ja in row[3].split(","):
        for name in (ja, ja + "市", ja + "町", ja + "村"):
            for town_lat, town_lng, *found in towns.get(name, []):
                if hypot(town_lat - lat, (town_lng - lng) * cos(radians(lat))) < 0.15:
                    return found
    return "", ""


with gzip.open(Path(__file__).with_name("cities.csv.gz"), "wt", encoding="utf-8", newline="") as file:
    out = csv.writer(file, lineterminator="\n")
    named = 0
    for r in rows:
        country = r[8]
        town = japanese_town(r) if country == "JP" else ("", "")
        found = labels["ko"].get(r[0]) or town[0]
        found = found or min((n for n in r[3].split(",") if HANGUL.search(n)), key=len, default="")
        ko = tidy(found, r[1], country) if found and HANGUL.search(found) else ""
        named += bool(ko)
        name = tidy_en(labels["en"].get(r[0]) or town[1] or r[1], r[1], country)
        out.writerow([r[0], name, ko, country, r[4], r[5], r[14]])
print(f"도시 {len(rows)}곳, 한국어 이름 {named}곳")
