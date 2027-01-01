import json
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
from urllib.request import Request, urlopen

HEADERS = {"User-Agent": "place-list-builder/0.1", "Accept": "application/sparql-results+json"}


def ask(query):
    for wait in (5, 15, None):
        try:
            request = Request("https://query.wikidata.org/sparql", urlencode({"query": query}).encode(), HEADERS)
            rows = json.load(urlopen(request, timeout=65))["results"]["bindings"]
            return [{key: value["value"].rsplit("/entity/", 1)[-1] for key, value in row.items()} for row in rows]
        # 시간 제한에 걸리면 답을 중간에 잘라 보내기도 한다
        except (OSError, ValueError):
            if wait is None:
                raise
            time.sleep(wait)


# 한 번에 다 물으면 1분 제한에 걸려서 나눠 묻는다
def ask_each(query, values, size):
    parts = [" ".join(values[i : i + size]) for i in range(0, len(values), size)]
    with ThreadPoolExecutor(4) as pool:
        return [row for rows in pool.map(lambda part: ask(query % part), parts) for row in rows]
