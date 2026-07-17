from __future__ import annotations

import re

from sqlalchemy.orm import Session

from models import ContactoJefe
from services.utils import ahora_iso


def normalizar_telefono_whatsapp(telefono: str) -> str:
    digits = re.sub(r"\D+", "", telefono or "")
    if not digits:
        raise ValueError("El número de teléfono es obligatorio.")
    if len(digits) == 10:
        digits = "57" + digits
    if len(digits) < 10:
        raise ValueError("El número de teléfono no parece válido.")
    return digits


class ManagerContactService:
    def __init__(self, db: Session):
        self.db = db

    def list(self) -> list[ContactoJefe]:
        return self.db.query(ContactoJefe).order_by(ContactoJefe.nombre.asc()).all()

    def save(self, nombre: str, area: str, telefono: str) -> ContactoJefe:
        nombre = (nombre or "").strip()
        area = (area or "").strip()
        telefono_norm = normalizar_telefono_whatsapp(telefono)
        if not nombre:
            raise ValueError("El nombre del jefe es obligatorio.")

        item = self.db.query(ContactoJefe).filter(ContactoJefe.telefono == telefono_norm).first()
        if not item:
            item = ContactoJefe(
                nombre=nombre,
                area=area,
                telefono=telefono_norm,
                fecha_actualizacion=ahora_iso(),
            )
            self.db.add(item)
        else:
            item.nombre = nombre
            item.area = area
            item.fecha_actualizacion = ahora_iso()
        self.db.commit()
        return item
