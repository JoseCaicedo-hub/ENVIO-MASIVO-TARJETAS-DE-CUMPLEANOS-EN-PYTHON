from __future__ import annotations

import shutil
from pathlib import Path

from PIL import Image
from sqlalchemy import func
from sqlalchemy.orm import Session
from werkzeug.datastructures import FileStorage

from models import Plantilla
from services.constants import MAX_PLANTILLAS_ACTIVAS, MAX_TAMANO_IMAGEN
from services.utils import ahora_iso, asegurar_directorio, sanitizar_nombre_archivo


class TemplateService:
    def __init__(self, db: Session, upload_root: Path):
        self.db = db
        self.upload_root = upload_root

    def _validate_image(self, file: FileStorage) -> None:
        if not file.filename:
            raise ValueError("Debe seleccionar una imagen.")
        suffix = Path(file.filename).suffix.lower()
        if suffix not in {".jpg", ".jpeg", ".png"}:
            raise ValueError("Solo se permiten imágenes JPG, JPEG o PNG.")
        file.stream.seek(0, 2)
        size = file.stream.tell()
        file.stream.seek(0)
        if size > MAX_TAMANO_IMAGEN:
            raise ValueError("La imagen supera el tamaño máximo de 5 MB.")
        try:
            Image.open(file.stream).verify()
        finally:
            file.stream.seek(0)

    def active_count(self, empresa: str, exclude_id: int | None = None) -> int:
        query = self.db.query(Plantilla).filter(Plantilla.empresa == empresa, Plantilla.activa.is_(True))
        if exclude_id:
            query = query.filter(Plantilla.id != exclude_id)
        return query.count()

    def save(self, empresa: str, nombre: str, file: FileStorage, usuario: str = "") -> Plantilla:
        self._validate_image(file)
        if self.active_count(empresa) >= MAX_PLANTILLAS_ACTIVAS:
            raise ValueError(f"Máximo {MAX_PLANTILLAS_ACTIVAS} plantillas activas por empresa.")

        folder = asegurar_directorio(self.upload_root / "templates" / sanitizar_nombre_archivo(empresa))
        timestamp = ahora_iso().replace(":", "").replace(" ", "-")
        filename = f"{sanitizar_nombre_archivo(nombre)}-{timestamp}{Path(file.filename).suffix.lower()}"
        destination = folder / filename
        with destination.open("wb") as fh:
            shutil.copyfileobj(file.stream, fh)

        item = Plantilla(
            empresa=empresa,
            nombre_plantilla=nombre,
            file_path=str(destination),
            activa=True,
            fecha_actualizacion=ahora_iso(),
            usuario=usuario,
        )
        self.db.add(item)
        self.db.commit()
        return item

    def list(self, empresa: str = "") -> list[Plantilla]:
        query = self.db.query(Plantilla)
        if empresa:
            query = query.filter(Plantilla.empresa == empresa)
        return query.order_by(Plantilla.empresa.asc(), Plantilla.nombre_plantilla.asc()).all()

    def set_active(self, template_id: int, active: bool) -> Plantilla:
        item = self.db.get(Plantilla, template_id)
        if not item:
            raise ValueError("Plantilla no encontrada.")
        if active and self.active_count(item.empresa, exclude_id=item.id) >= MAX_PLANTILLAS_ACTIVAS:
            raise ValueError(f"Máximo {MAX_PLANTILLAS_ACTIVAS} plantillas activas por empresa.")
        item.activa = active
        item.fecha_actualizacion = ahora_iso()
        self.db.commit()
        return item

    def replace(self, template_id: int, nombre: str, file: FileStorage) -> Plantilla:
        item = self.db.get(Plantilla, template_id)
        if not item:
            raise ValueError("Plantilla no encontrada.")
        self._validate_image(file)

        old_path = Path(item.file_path)
        folder = asegurar_directorio(self.upload_root / "templates" / sanitizar_nombre_archivo(item.empresa))
        timestamp = ahora_iso().replace(":", "").replace(" ", "-")
        filename = f"{sanitizar_nombre_archivo(nombre or item.nombre_plantilla)}-{timestamp}{Path(file.filename).suffix.lower()}"
        destination = folder / filename
        with destination.open("wb") as fh:
            shutil.copyfileobj(file.stream, fh)

        item.nombre_plantilla = nombre or item.nombre_plantilla
        item.file_path = str(destination)
        item.fecha_actualizacion = ahora_iso()
        self.db.commit()

        if old_path.exists() and old_path != destination:
            old_path.unlink(missing_ok=True)
        return item

    def delete(self, template_id: int) -> Plantilla:
        item = self.db.get(Plantilla, template_id)
        if not item:
            raise ValueError("Plantilla no encontrada.")
        file_path = Path(item.file_path)
        self.db.delete(item)
        self.db.commit()
        if file_path.exists():
            file_path.unlink(missing_ok=True)
        return item

    def random_active(self, empresa: str) -> Plantilla | None:
        return (
            self.db.query(Plantilla)
            .filter(Plantilla.empresa == empresa, Plantilla.activa.is_(True))
            .order_by(func.random())
            .first()
        )
