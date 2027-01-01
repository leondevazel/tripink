"""여행에 등록되지 않은 채 저장소에 남은 사진을 찾아 지운다

세어 보기: python data/clean_photos.py
지우기:    python data/clean_photos.py --delete
"""
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import select

from app import storage
from app.db import engine
from app.models import Photo


# 올리는 주소는 15분이면 닫히니까 하루가 지났으면 등록하는 중일 리 없다
def forgotten_files(age=timedelta(days=1)):
    before = datetime.now(UTC) - age
    old = [item["Key"] for item in storage.files("trips/") if item["LastModified"] <= before]
    with engine.connect() as db:
        keys = db.scalars(select(Photo.storage_key)).all()
    return sorted(set(old) - set(keys) - {storage.small_key(key) for key in keys})


if __name__ == "__main__":
    lost = forgotten_files()
    if "--delete" in sys.argv:
        storage.delete(lost)
        print(f"{len(lost)}개를 지웠다")
    else:
        print(f"주인 없는 파일 {len(lost)}개. 지우려면 --delete를 붙인다")
