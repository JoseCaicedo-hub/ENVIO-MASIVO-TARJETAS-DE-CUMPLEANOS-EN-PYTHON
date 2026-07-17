from __future__ import annotations

from flask import Blueprint, flash, redirect, render_template, request, url_for

from database import SessionLocal
from services.history_service import HistoryService
from services.message_service import MessageService


message_bp = Blueprint("messages_module", __name__, url_prefix="/mensajes")


@message_bp.get("/")
def mensajes():
    empresa = request.args.get("empresa", "")
    with SessionLocal() as db:
        return render_template("mensajes.html", messages=MessageService(db).list(empresa), empresa=empresa)


@message_bp.post("/")
def crear_mensaje():
    empresa = request.form.get("empresa", "").strip()
    nombre = request.form.get("nombre", "").strip()
    mensaje = request.form.get("mensaje", "").strip()
    with SessionLocal() as db:
        item = MessageService(db).create(empresa, nombre, mensaje)
        HistoryService(db).log(
            empresa=empresa,
            tipo="MENSAJE",
            estado="CREADO",
            mensaje=item.nombre_mensaje,
            detalle="Mensaje institucional creado",
        )
    return redirect(url_for("messages_module.mensajes"))


@message_bp.post("/<int:message_id>/editar")
def editar_mensaje(message_id: int):
    nombre = request.form.get("nombre", "").strip()
    mensaje = request.form.get("mensaje", "").strip()
    with SessionLocal() as db:
        item = MessageService(db).update(message_id, nombre, mensaje)
        HistoryService(db).log(
            empresa=item.empresa,
            tipo="MENSAJE",
            estado="ACTUALIZADO",
            mensaje=item.nombre_mensaje,
            detalle="Mensaje institucional actualizado",
        )
    flash("Mensaje actualizado correctamente.", "success")
    return redirect(url_for("messages_module.mensajes"))


@message_bp.post("/<int:message_id>/activar")
def activar_mensaje(message_id: int):
    active = request.form.get("active", "1") == "1"
    with SessionLocal() as db:
        MessageService(db).set_active(message_id, active)
    return redirect(url_for("messages_module.mensajes"))


@message_bp.post("/<int:message_id>/eliminar")
def eliminar_mensaje(message_id: int):
    with SessionLocal() as db:
        item = MessageService(db).delete(message_id)
        HistoryService(db).log(
            empresa=item.empresa,
            tipo="MENSAJE",
            estado="ELIMINADO",
            mensaje=item.nombre_mensaje,
            detalle="Mensaje institucional eliminado",
        )
    flash("Mensaje eliminado correctamente.", "success")
    return redirect(url_for("messages_module.mensajes"))
