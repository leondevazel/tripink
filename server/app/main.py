from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import DataError

from app import auth, legal, me, places, share, stops, trips
from app.words import Problem, language

app = FastAPI(title="tripink")
app.include_router(auth.router)
app.include_router(me.router)
app.include_router(trips.router)
app.include_router(stops.router)
app.include_router(places.router)
app.include_router(share.router)
app.include_router(legal.router)
app.mount("/static", StaticFiles(directory=share.HERE / "static"), name="static")


@app.exception_handler(Problem)
def tell(request, problem):
    return JSONResponse({"detail": problem.detail[language(request)]}, problem.status_code)


# 너무 큰 번호나 깨진 글자처럼 데이터베이스가 받을 수 없는 값
@app.exception_handler(DataError)
def bad_value(request, error):
    return tell(request, Problem(422, "저장할 수 없는 값이에요", "This value can’t be saved"))


@app.get("/health")
def health():
    return {"ok": True}
