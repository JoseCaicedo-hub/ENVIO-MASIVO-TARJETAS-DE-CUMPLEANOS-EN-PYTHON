from __future__ import annotations

from sqlalchemy import desc
from sqlalchemy.orm import Session

from models import Carga, Historial
from services.utils import ahora_iso


class HistoryService:
    def __init__(self, db: Session):
        self.db = db

    def log(
        self,
        nombre: str = "",
        empresa: str = "",
        tipo: str = "",
        estado: str = "",
        plantilla: str = "",
        mensaje: str = "",
        detalle: str = "",
    ) -> Historial:
        item = Historial(
            fecha=ahora_iso(),
            nombre=nombre or "",
            empresa=empresa or "",
            tipo=tipo or "",
            estado=estado or "",
            plantilla=plantilla or "",
            mensaje=mensaje or "",
            detalle=detalle or "",
        )
        self.db.add(item)
        self.db.commit()
        return item

    def record_load(
        self,
        empresa: str,
        tipo_archivo: str,
        procesados: int,
        staff: int,
        mision: int,
        usuario: str = "",
    ) -> Carga:
        item = Carga(
            empresa=empresa,
            tipo_archivo=tipo_archivo,
            registros_procesados=procesados,
            registros_staff=staff,
            registros_mision=mision,
            fecha_carga=ahora_iso(),
            usuario=usuario,
        )
        self.db.add(item)
        self.db.commit()
        return item

    def latest(self, limit: int = 100) -> list[Historial]:
        return self.db.query(Historial).order_by(desc(Historial.id)).limit(limit).all()

    def latest_loads(self, limit: int = 50) -> list[Carga]:
        return self.db.query(Carga).order_by(desc(Carga.id)).limit(limit).all()
