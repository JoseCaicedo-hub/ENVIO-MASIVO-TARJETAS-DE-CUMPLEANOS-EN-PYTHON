from __future__ import annotations

from sqlalchemy import func
from sqlalchemy.orm import Session

from models import Mensaje
from services.constants import MAX_LONGITUD_MENSAJE, MAX_MENSAJES_ACTIVOS
from services.utils import ahora_iso


class MessageService:
    def __init__(self, db: Session):
        self.db = db

    def active_count(self, empresa: str, exclude_id: int | None = None) -> int:
        query = self.db.query(Mensaje).filter(Mensaje.empresa == empresa, Mensaje.activo.is_(True))
        if exclude_id:
            query = query.filter(Mensaje.id != exclude_id)
        return query.count()

    def create(self, empresa: str, nombre: str, mensaje: str, usuario: str = "") -> Mensaje:
        if not nombre.strip() or not mensaje.strip():
            raise ValueError("Nombre y mensaje son obligatorios.")
        if len(mensaje) > MAX_LONGITUD_MENSAJE:
            raise ValueError(f"El mensaje supera {MAX_LONGITUD_MENSAJE} caracteres.")
        if self.active_count(empresa) >= MAX_MENSAJES_ACTIVOS:
            raise ValueError(f"Máximo {MAX_MENSAJES_ACTIVOS} mensajes activos por empresa.")
        item = Mensaje(
            empresa=empresa,
            nombre_mensaje=nombre,
            mensaje=mensaje,
            activo=True,
            fecha_actualizacion=ahora_iso(),
            usuario=usuario,
        )
        self.db.add(item)
        self.db.commit()
        return item

    def update(self, message_id: int, nombre: str, mensaje: str) -> Mensaje:
        item = self.db.get(Mensaje, message_id)
        if not item:
            raise ValueError("Mensaje no encontrado.")
        if not nombre.strip() or not mensaje.strip():
            raise ValueError("Nombre y mensaje son obligatorios.")
        if len(mensaje) > MAX_LONGITUD_MENSAJE:
            raise ValueError(f"El mensaje supera {MAX_LONGITUD_MENSAJE} caracteres.")
        item.nombre_mensaje = nombre
        item.mensaje = mensaje
        item.fecha_actualizacion = ahora_iso()
        self.db.commit()
        return item

    def set_active(self, message_id: int, active: bool) -> Mensaje:
        item = self.db.get(Mensaje, message_id)
        if not item:
            raise ValueError("Mensaje no encontrado.")
        if active and self.active_count(item.empresa, exclude_id=item.id) >= MAX_MENSAJES_ACTIVOS:
            raise ValueError(f"Máximo {MAX_MENSAJES_ACTIVOS} mensajes activos por empresa.")
        item.activo = active
        item.fecha_actualizacion = ahora_iso()
        self.db.commit()
        return item

    def list(self, empresa: str = "") -> list[Mensaje]:
        query = self.db.query(Mensaje)
        if empresa:
            query = query.filter(Mensaje.empresa == empresa)
        return query.order_by(Mensaje.empresa.asc(), Mensaje.nombre_mensaje.asc()).all()

    def delete(self, message_id: int) -> Mensaje:
        item = self.db.get(Mensaje, message_id)
        if not item:
            raise ValueError("Mensaje no encontrado.")
        self.db.delete(item)
        self.db.commit()
        return item

    def random_active(self, empresa: str) -> Mensaje | None:
        return (
            self.db.query(Mensaje)
            .filter(Mensaje.empresa == empresa, Mensaje.activo.is_(True))
            .order_by(func.random())
            .first()
        )
