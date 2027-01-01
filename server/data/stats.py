"""쌓인 기록으로 서비스가 잘 쓰이는지 본다"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import text

from app.db import engine

COUNTS = """
select
  (select count(*) from users) as people,
  count(distinct user_id) filter (where name = 'trip_built') as built_people,
  count(distinct user_id) filter (where name = 'trip_created') as trip_people,
  (select count(*) from (select 1 from events where name = 'trip_created' group by user_id having count(*) > 1) t) as again_people,
  count(distinct trip_id) filter (where name = 'share_link_copied') as shared_trips,
  count(*) filter (where name = 'share_page_viewed') as views,
  count(distinct trip_id) filter (where name = 'share_page_viewed') as viewed_trips,
  count(*) filter (where name = 'install_clicked') as installs,
  count(distinct trip_id) filter (where name = 'plan_created') as plans,
  count(distinct trip_id) filter (where name = 'trip_built' and exists (
    select 1 from events p where p.name = 'plan_created' and p.trip_id = events.trip_id and p.created_at < events.created_at
  )) as filled_plans
from events
"""


def share(part, whole):
    return f"{part / whole:.0%} ({whole} 중 {part})" if whole else "아직 없음"


def report(n):
    return [
        ("가입한 사람 중 첫 여행을 완성한 사람", share(n.built_people, n.people)),
        ("여행을 만든 사람 중 두 번째도 만든 사람", share(n.again_people, n.trip_people)),
        ("링크를 보낸 여행", f"{n.shared_trips}개"),
        ("링크가 열린 여행 하나당 조회 수", f"{n.views / n.viewed_trips:.1f}번" if n.viewed_trips else "아직 없음"),
        ("공유 페이지를 보고 설치를 누른 비율", share(n.installs, n.views)),
        ("계획한 여행 중 사진까지 채운 여행", share(n.filled_plans, n.plans)),
    ]


if __name__ == "__main__":
    with engine.connect() as db:
        for label, value in report(db.execute(text(COUNTS)).one()):
            print(f"{label}: {value}")
