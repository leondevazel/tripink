from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session

from app.config import settings

# 무료 데이터베이스는 쉬는 동안 연결을 끊는다. 쓰기 전에 살아 있는지 확인한다
engine = create_engine(settings.database_url, pool_pre_ping=True)


class Base(DeclarativeBase):
    pass


def get_db():
    # 장소를 옮기는 중간 상태가 저장되지 않게, 다 고친 뒤에만 쓴다
    with Session(engine, autoflush=False) as db:
        yield db
