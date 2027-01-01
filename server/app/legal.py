from fastapi import APIRouter, Request

from app.config import settings
from app.share import templates
from app.words import WORDS, Lang

router = APIRouter(include_in_schema=False)


@router.get("/privacy")
def privacy(request: Request, lang: Lang):
    return templates.TemplateResponse(request, f"privacy_{lang}.html", {"settings": settings, "t": WORDS[lang]})


@router.get("/terms")
def terms(request: Request, lang: Lang):
    return templates.TemplateResponse(request, f"terms_{lang}.html", {"settings": settings, "t": WORDS[lang]})
