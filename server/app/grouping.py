from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from math import asin, cos, fsum, radians, sin, sqrt

# 시작값이다. 실제 여행 사진으로 돌려보고 조정한다
NEAR_METERS = 500
SAME_VISIT = timedelta(minutes=60)
# 같은 곳을 이틀 계획했으면 그날 계획에 먼저 붙인다. 이만큼 더 가까울 때만 다른 날 계획을 고른다
OTHER_DAY_METERS = 50

# 한국과 일본만 생각한다. 다른 시간대는 나중 과제
LOCAL = timezone(timedelta(hours=9))


@dataclass
class Shot:
    id: int
    taken_at: datetime
    lat: float | None = None
    lng: float | None = None
    # 이미 들어가 있는 장소. 손으로 옮긴 것일 수 있어서 바꾸지 않는다
    stop: int | None = None


@dataclass
class Plan:
    stop: int
    day: date
    lat: float
    lng: float


@dataclass
class Grouping:
    # 사진 번호 -> 원래 있던 장소 번호
    joined: dict[int, int]
    # 새로 만들 장소마다 들어갈 사진 번호
    new: list[list[int]]


def meters(a, b):
    lat1, lat2 = radians(a.lat), radians(b.lat)
    half_lat, half_lng = (lat2 - lat1) / 2, radians(b.lng - a.lng) / 2
    return 2 * 6_371_000 * asin(sqrt(sin(half_lat) ** 2 + cos(lat1) * cos(lat2) * sin(half_lng) ** 2))


def local_day(time: datetime):
    return time.astimezone(LOCAL).date()


def center(shots: list):
    return fsum(s.lat for s in shots) / len(shots), fsum(s.lng for s in shots) / len(shots)


# 사진마다 500m 안에서 가장 가까운 계획 장소를 찾는다
def match_plans(shots: list[Shot], plans: list[Plan]) -> dict[int, int]:
    near = defaultdict(lambda: defaultdict(list))
    for shot in shots:
        day = local_day(shot.taken_at)
        ranked = [
            (away + (0 if plan.day == day else OTHER_DAY_METERS), i)
            for i, plan in enumerate(plans)
            if (away := meters(shot, plan)) <= NEAR_METERS
        ]
        if ranked:
            near[min(ranked)[1]][day].append(shot.id)

    # 숙소처럼 여러 날 들른 곳도 장소 하나는 하루에만 속한다. 계획한 날, 없으면 처음 간 날의 사진만 붙인다
    found = {}
    for i, by_day in near.items():
        day = plans[i].day if plans[i].day in by_day else min(by_day)
        found |= {photo: plans[i].stop for photo in by_day[day]}
    return found


# 찍은 순서대로 보면서, 바로 앞 사진과 가깝고 시간도 가까우면 같은 장소로 묶는다
def group_shots(shots: list[Shot]) -> Grouping:
    joined, new = {}, []
    run: list[int] = []
    before = None
    for shot in sorted(shots, key=lambda s: (s.taken_at, s.id)):
        same = (
            before is not None
            and shot.taken_at - before.taken_at <= SAME_VISIT
            and meters(before, shot) <= NEAR_METERS
        )
        if shot.stop is not None:
            # 앞에서 새로 묶던 사진이 원래 있던 장소로 이어지면 그 장소에 넣는다
            if same and run:
                joined |= dict.fromkeys(run, shot.stop)
                new.remove(run)
            run = []
            here = shot.stop
        elif same and not run:
            joined[shot.id] = here
        else:
            if not same:
                run = []
                new.append(run)
            run.append(shot.id)
        before = shot
    return Grouping(joined, new)


# 위치 없는 사진이 들어갈 장소. 같은 날 가장 가까운 시간에 있던 곳이다
def nearest_in_time(shot: Shot, visits: list[tuple[datetime, int]]) -> int | None:
    today = [(abs(shot.taken_at - time), stop) for time, stop in visits if local_day(time) == local_day(shot.taken_at)]
    return min(today)[1] if today else None
