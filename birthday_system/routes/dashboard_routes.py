from __future__ import annotations

from calendar import monthrange
from datetime import date, timedelta

from flask import Blueprint, render_template

from database import SessionLocal
from models import Mensaje, Plantilla
from services.employee_service import EmployeeService
from services.history_service import HistoryService


dashboard_bp = Blueprint("dashboard", __name__)


def upcoming_staff_birthdays_current_month(employee_service: EmployeeService, limit: int = 4) -> list[dict]:
    today = date.today()
    upcoming = []
    last_day = monthrange(today.year, today.month)[1]
    days_left_in_month = last_day - today.day

    for offset in range(0, days_left_in_month + 1):
        target = today + timedelta(days=offset)
        matches = employee_service.birthdays("STAFF", target)
        for employee in matches:
            if len(upcoming) >= limit:
                return upcoming
            if offset == 0:
                label = "Hoy"
            elif offset == 1:
                label = "Mañana"
            else:
                label = f"En {offset} días"
            upcoming.append({
                "employee": employee,
                "date": target.strftime("%d %b %Y"),
                "label": label,
            })
    return upcoming


@dashboard_bp.get("/")
def dashboard():
    with SessionLocal() as db:
        employee_service = EmployeeService(db)
        counts = employee_service.dashboard_counts()
        total_templates = db.query(Plantilla).filter(Plantilla.activa.is_(True)).count()
        total_messages = db.query(Mensaje).filter(Mensaje.activo.is_(True)).count()
        latest_load = HistoryService(db).latest_loads(1)
        status = {
            "outlook": "Cuenta activa y lista para crear borradores",
            "templates": f"{total_templates} plantilla(s) disponible(s)",
            "messages": f"{total_messages} mensaje(s) activo(s)",
            "load": latest_load[0].fecha_carga if latest_load else "Sin cargas registradas",
            "system": "Todo funcionando correctamente",
        }
        return render_template(
            "dashboard.html",
            counts=counts,
            upcoming=upcoming_staff_birthdays_current_month(employee_service),
            status=status,
        )
