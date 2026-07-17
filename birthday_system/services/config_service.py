from __future__ import annotations

from sqlalchemy.orm import Session

from models import Configuracion


DEFAULT_CONFIG = {
    "APP_NAME": ("CONTRATE - Tarjetas Automáticas de Cumpleaños", "Nombre de la aplicación"),
    "OUTLOOK_ACCOUNT": ("", "Cuenta Outlook opcional para crear borradores"),
}


class ConfigService:
    def __init__(self, db: Session):
        self.db = db

    def ensure_defaults(self) -> None:
        for clave, (valor, descripcion) in DEFAULT_CONFIG.items():
            existente = self.db.get(Configuracion, clave)
            if not existente:
                self.db.add(Configuracion(clave=clave, valor=valor, descripcion=descripcion))
        self.db.commit()

    def get(self, clave: str, default: str = "") -> str:
        item = self.db.get(Configuracion, clave)
        return item.valor if item else default

    def set(self, clave: str, valor: str, descripcion: str = "") -> Configuracion:
        item = self.db.get(Configuracion, clave)
        if item:
            item.valor = valor
            if descripcion:
                item.descripcion = descripcion
        else:
            item = Configuracion(clave=clave, valor=valor, descripcion=descripcion)
            self.db.add(item)
        self.db.commit()
        return item

    def all(self) -> dict[str, str]:
        self.ensure_defaults()
        return {item.clave: item.valor for item in self.db.query(Configuracion).all()}
