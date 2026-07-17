from __future__ import annotations

from pathlib import Path

from flask import Blueprint, current_app, flash, redirect, render_template, request, url_for
from werkzeug.utils import secure_filename

from database import SessionLocal
from services.config_service import ConfigService
from services.employee_service import EmployeeService
from services.excel_service import ExcelService
from services.history_service import HistoryService
from services.outlook_service import OutlookService


config_bp = Blueprint("config", __name__, url_prefix="/configuracion")


@config_bp.get("/")
def configuracion():
    with SessionLocal() as db:
        config = ConfigService(db)
        history = HistoryService(db)
        return render_template(
            "configuracion.html",
            config=config.all(),
            loads=history.latest_loads(),
            outlook_accounts=OutlookService().list_accounts() if request.args.get("accounts") else [],
        )


@config_bp.post("/outlook")
def guardar_outlook():
    account = request.form.get("outlook_account", "").strip()
    with SessionLocal() as db:
        ConfigService(db).set("OUTLOOK_ACCOUNT", account, "Cuenta Outlook opcional para borradores")
    flash("Cuenta Outlook guardada correctamente.", "success")
    return redirect(url_for("config.configuracion"))


@config_bp.post("/cargar")
def cargar_base():
    empresa = request.form.get("empresa", "").strip()
    file = request.files.get("archivo")
    if not empresa or not file or not file.filename:
        flash("Seleccione una empresa y un archivo CSV o XLSX.", "warning")
        return redirect(url_for("config.configuracion"))

    uploads = Path(current_app.config["UPLOAD_FOLDER"])
    uploads.mkdir(parents=True, exist_ok=True)
    destination = uploads / secure_filename(file.filename or "base.xlsx")
    suffix = destination.suffix.lower()
    if suffix not in {".csv", ".xlsx", ".xlsm"}:
        flash("Formato no permitido. Use archivos .CSV o .XLSX.", "danger")
        return redirect(url_for("config.configuracion"))

    file.save(destination)

    try:
        with SessionLocal() as db:
            excel = ExcelService()
            rows, tipo_archivo = excel.read_file(destination)
            empleados = excel.transform(rows, empresa)
            counts = EmployeeService(db).replace_by_company(empresa, empleados)
            HistoryService(db).record_load(
                empresa=empresa,
                tipo_archivo=tipo_archivo,
                procesados=counts["total"],
                staff=counts["staff"],
                mision=counts["mision"],
            )
            HistoryService(db).log(
                empresa=empresa,
                tipo="CARGA",
                estado="EXITO",
                detalle=(
                    f"Procesados: {counts['total']}, Staff: {counts['staff']}, "
                    f"Misión: {counts['mision']}"
                ),
            )
        flash(
            f"Carga completada. Procesados: {counts['total']}, Staff: {counts['staff']}, Misión: {counts['mision']}.",
            "success",
        )
    except Exception as error:
        flash(str(error), "danger")
    return redirect(url_for("config.configuracion"))


@config_bp.post("/eliminar-base")
def eliminar_base():
    empresa = request.form.get("empresa", "").strip()
    if empresa:
        with SessionLocal() as db:
            EmployeeService(db).delete_company(empresa)
            HistoryService(db).log(empresa=empresa, tipo="CARGA", estado="ELIMINADA", detalle="Base eliminada")
        flash("Base eliminada correctamente.", "success")
    return redirect(url_for("config.configuracion"))
