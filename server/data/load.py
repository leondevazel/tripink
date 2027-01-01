"""cities.csv.gz와 places.csv.gz를 데이터베이스에 넣는다. 다시 돌리면 새 내용으로 바꾼다.

쓰는 법: python data/load.py
"""
import gzip
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))

from app.db import engine
from app.models import City, Place

with engine.begin() as db:
    cursor = db.connection.cursor()
    for table in (City.__table__, Place.__table__):
        cursor.execute(f"truncate {table.name}")
        columns = ", ".join(column.name for column in table.columns)
        with (
            gzip.open(HERE / f"{table.name}.csv.gz", "rb") as file,
            cursor.copy(f"copy {table.name} ({columns}) from stdin (format csv)") as copy,
        ):
            while part := file.read(1 << 20):
                copy.write(part)
        print(table.name, cursor.rowcount)
