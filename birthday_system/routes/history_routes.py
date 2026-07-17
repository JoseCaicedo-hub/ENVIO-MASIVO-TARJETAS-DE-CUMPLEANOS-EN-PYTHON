from __future__ import annotations

from flask import Blueprint, render_template

from database import SessionLocal
from services.history_service import HistoryService


history_bp = Blueprint("history", __name__, url_prefix="/historial")


@history_bp.get("/")
def historial():
    with SessionLocal() as db:
        return render_template("historial.html", history=HistoryService(db).latest(200))
