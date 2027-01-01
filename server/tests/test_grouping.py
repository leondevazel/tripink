from datetime import date, datetime, timedelta

from app.grouping import LOCAL, Plan, Shot, group_shots, match_plans, meters, nearest_in_time

DOTONBORI = (34.6687, 135.5013)
CASTLE = (34.6873, 135.5259)
# 도톤보리에서 북쪽으로 100m가 위도 0.0009도쯤 된다
STEP = 0.0009
DAY1 = date(2026, 11, 20)
DAY2 = date(2026, 11, 21)


def at(clock, day=20):
    hour, minute = clock.split(":")
    return datetime(2026, 11, day, int(hour), int(minute), tzinfo=LOCAL)


def shot(id, clock, spot=DOTONBORI, north=0, day=20, stop=None):
    return Shot(id, at(clock, day), spot[0] + STEP * north, spot[1], stop)


def test_distance():
    away = meters(Shot(1, None, *DOTONBORI), Shot(2, None, *CASTLE))
    assert 3040 < away < 3070


def test_close_photos_become_one_place():
    shots = [shot(3, "13:00", CASTLE), shot(1, "10:00"), shot(2, "10:40", north=4)]
    assert group_shots(shots).new == [[1, 2], [3]]


def test_limits_are_500_meters_and_60_minutes():
    assert group_shots([shot(1, "10:00"), shot(2, "11:00", north=4.9)]).new == [[1, 2]]
    assert group_shots([shot(1, "10:00"), shot(2, "11:01")]).new == [[1], [2]]
    assert group_shots([shot(1, "10:00"), shot(2, "10:01", north=5.1)]).new == [[1], [2]]


def test_compares_with_the_photo_right_before():
    # 조금씩 걸으며 계속 찍으면 처음과 끝이 멀어도 한 장소다
    walk = [shot(i, f"10:{i * 5:02}", north=i * 3) for i in range(10)]
    assert group_shots(walk).new == [list(range(10))]


def test_new_photos_join_the_place_they_belong_to():
    before, first, last, after = shot(1, "9:50"), shot(2, "10:00", stop=7), shot(3, "10:30", stop=7), shot(4, "11:20")
    far = shot(5, "12:00", CASTLE)
    result = group_shots([before, first, last, after, far])
    assert result.joined == {1: 7, 4: 7}
    assert result.new == [[5]]


def test_grouping_again_changes_nothing():
    shots = [shot(1, "10:00", stop=1), shot(2, "10:10", stop=2), shot(3, "10:20", stop=1)]
    result = group_shots(shots)
    assert (result.joined, result.new) == ({}, [])


def test_no_photos():
    assert group_shots([]).new == []
    assert match_plans([], []) == {}


def test_neighbouring_plans_stay_apart():
    plans = [Plan(1, DAY1, *DOTONBORI), Plan(2, DAY1, DOTONBORI[0] + STEP, DOTONBORI[1])]
    shots = [shot(1, "19:00"), shot(2, "19:10", north=0.9), shot(3, "19:20", north=0.2), shot(4, "19:30", north=7)]
    assert match_plans(shots, plans) == {1: 1, 2: 2, 3: 1}


def test_same_hotel_planned_on_two_days():
    plans = [Plan(1, DAY1, *DOTONBORI), Plan(2, DAY2, *DOTONBORI)]
    assert match_plans([shot(1, "22:00"), shot(2, "8:00", day=21)], plans) == {1: 1, 2: 2}


def test_plan_takes_photos_of_one_day_only():
    shots = [shot(1, "22:00"), shot(2, "8:00", day=21)]
    assert match_plans(shots, [Plan(1, DAY2, *DOTONBORI)]) == {2: 1}
    assert match_plans(shots, [Plan(1, date(2026, 11, 22), *DOTONBORI)]) == {1: 1}


def test_photo_without_location_goes_to_the_closest_time_that_day():
    visits = [(at("10:00"), 1), (at("14:00"), 2), (at("23:50"), 3)]
    assert nearest_in_time(shot(9, "12:30"), visits) == 2
    assert nearest_in_time(shot(9, "00:10", day=21), visits) is None
    assert nearest_in_time(shot(9, "10:00") , [(at("10:00") + timedelta(minutes=5), 4)]) == 4
