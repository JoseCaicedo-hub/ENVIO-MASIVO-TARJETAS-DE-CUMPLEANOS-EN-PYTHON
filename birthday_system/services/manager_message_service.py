from __future__ import annotations

from sqlalchemy.orm import Session

from models import MensajeJefe
from services.utils import ahora_iso


class ManagerMessageService:
    def __init__(self, db: Session):
        self.db = db

    def get(self, id_colaborador: str) -> MensajeJefe | None:
        return self.db.get(MensajeJefe, id_colaborador)

    def get_text(self, id_colaborador: str) -> str:
        item = self.get(id_colaborador)
        return item.mensaje if item else ""

    def by_employee_ids(self, ids: list[str]) -> dict[str, str]:
        if not ids:
            return {}
        rows = self.db.query(MensajeJefe).filter(MensajeJefe.id_colaborador.in_(ids)).all()
        return {row.id_colaborador: row.mensaje for row in rows}

    def save(self, id_colaborador: str, mensaje: str) -> MensajeJefe:
        item = self.get(id_colaborador)
        if item:
            item.mensaje = mensaje
            item.updated_at = ahora_iso()
        else:
            item = MensajeJefe(
                id_colaborador=id_colaborador,
                mensaje=mensaje,
                updated_at=ahora_iso(),
            )
            self.db.add(item)
        self.db.commit()
        return item
