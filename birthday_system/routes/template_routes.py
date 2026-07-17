from __future__ import annotations

from flask import Blueprint, current_app, flash, redirect, render_template, request, send_file, url_for

from database import SessionLocal
from models import Plantilla
from services.history_service import HistoryService
from services.template_service import TemplateService


template_bp = Blueprint("templates_module", __name__, url_prefix="/plantillas")


@template_bp.get("/")
def plantillas():
    empresa = request.args.get("empresa", "")
    with SessionLocal() as db:
        service = TemplateService(db, current_app.config["UPLOAD_FOLDER"])
        return render_template("plantillas.html", templates=service.list(empresa), empresa=empresa)


@template_bp.post("/")
def crear_plantilla():
    empresa = request.form.get("empresa", "").strip()
    nombre = request.form.get("nombre", "").strip()
    file = request.files.get("imagen")
    with SessionLocal() as db:
        item = TemplateService(db, current_app.config["UPLOAD_FOLDER"]).save(empresa, nombre, file)
        HistoryService(db).log(
            empresa=empresa,
            tipo="PLANTILLA",
            estado="CREADA",
            plantilla=item.nombre_plantilla,
            detalle=item.file_path,
        )
    return redirect(url_for("templates_module.plantillas"))


@template_bp.post("/<int:template_id>/activar")
def activar_plantilla(template_id: int):
    active = request.form.get("active", "1") == "1"
    with SessionLocal() as db:
        TemplateService(db, current_app.config["UPLOAD_FOLDER"]).set_active(template_id, active)
    return redirect(url_for("templates_module.plantillas"))


@template_bp.post("/<int:template_id>/reemplazar")
def reemplazar_plantilla(template_id: int):
    nombre = request.form.get("nombre", "").strip()
    file = request.files.get("imagen")
    with SessionLocal() as db:
        item = TemplateService(db, current_app.config["UPLOAD_FOLDER"]).replace(template_id, nombre, file)
        HistoryService(db).log(
            empresa=item.empresa,
            tipo="PLANTILLA",
            estado="REEMPLAZADA",
            plantilla=item.nombre_plantilla,
            detalle=item.file_path,
        )
    flash("Plantilla reemplazada correctamente.", "success")
    return redirect(url_for("templates_module.plantillas"))


@template_bp.post("/<int:template_id>/eliminar")
def eliminar_plantilla(template_id: int):
    with SessionLocal() as db:
        item = TemplateService(db, current_app.config["UPLOAD_FOLDER"]).delete(template_id)
        HistoryService(db).log(
            empresa=item.empresa,
            tipo="PLANTILLA",
            estado="ELIMINADA",
            plantilla=item.nombre_plantilla,
            detalle="Plantilla eliminada",
        )
    flash("Plantilla eliminada correctamente.", "success")
    return redirect(url_for("templates_module.plantillas"))


@template_bp.get("/archivo/<int:template_id>")
def ver_archivo(template_id: int):
    with SessionLocal() as db:
        item = db.get(Plantilla, template_id)
        if not item:
            return "Plantilla no encontrada", 404
        return send_file(item.file_path)
