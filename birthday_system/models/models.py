from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


def now_utc() -> datetime:
    return datetime.utcnow()


class Configuracion(Base):
    __tablename__ = "configuracion"

    clave: Mapped[str] = mapped_column(String(120), primary_key=True)
    valor: Mapped[str] = mapped_column(Text, default="")
    descripcion: Mapped[str] = mapped_column(Text, default="")


class Empleado(Base):
    __tablename__ = "empleados"

    id_colaborador: Mapped[str] = mapped_column(String(64), primary_key=True)
    tipo_empleado: Mapped[str] = mapped_column(String(12), index=True)
    nombre: Mapped[str] = mapped_column(String(255))
    fecha_nacimiento: Mapped[str] = mapped_column(String(20))
    correo: Mapped[str] = mapped_column(String(255), default="")
    nomina: Mapped[str] = mapped_column(String(120), default="")
    empresa: Mapped[str] = mapped_column(String(120), default="", index=True)
    cargo: Mapped[str] = mapped_column(String(255), default="")
    ciudad: Mapped[str] = mapped_column(String(120), default="")
    retiro: Mapped[str] = mapped_column(String(20), default="")
    estado: Mapped[str] = mapped_column(String(20), default="ACTIVO", index=True)
    ultimo_envio: Mapped[str] = mapped_column(String(30), default="")
    fecha_carga: Mapped[str] = mapped_column(String(30), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now_utc, onupdate=now_utc)


class Plantilla(Base):
    __tablename__ = "plantillas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    empresa: Mapped[str] = mapped_column(String(120), index=True)
    nombre_plantilla: Mapped[str] = mapped_column(String(255))
    file_path: Mapped[str] = mapped_column(Text)
    activa: Mapped[bool] = mapped_column(Boolean, default=True)
    fecha_actualizacion: Mapped[str] = mapped_column(String(30))
    usuario: Mapped[str] = mapped_column(String(255), default="")


class Mensaje(Base):
    __tablename__ = "mensajes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    empresa: Mapped[str] = mapped_column(String(120), index=True)
    nombre_mensaje: Mapped[str] = mapped_column(String(255))
    mensaje: Mapped[str] = mapped_column(Text)
    activo: Mapped[bool] = mapped_column(Boolean, default=True)
    fecha_actualizacion: Mapped[str] = mapped_column(String(30))
    usuario: Mapped[str] = mapped_column(String(255), default="")


class Historial(Base):
    __tablename__ = "historial"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    fecha: Mapped[str] = mapped_column(String(30))
    nombre: Mapped[str] = mapped_column(String(255), default="")
    empresa: Mapped[str] = mapped_column(String(120), default="")
    tipo: Mapped[str] = mapped_column(String(80), default="")
    estado: Mapped[str] = mapped_column(String(80), default="")
    plantilla: Mapped[str] = mapped_column(String(255), default="")
    mensaje: Mapped[str] = mapped_column(Text, default="")
    detalle: Mapped[str] = mapped_column(Text, default="")


class Carga(Base):
    __tablename__ = "cargas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    empresa: Mapped[str] = mapped_column(String(120))
    tipo_archivo: Mapped[str] = mapped_column(String(20))
    registros_procesados: Mapped[int] = mapped_column(Integer, default=0)
    registros_staff: Mapped[int] = mapped_column(Integer, default=0)
    registros_mision: Mapped[int] = mapped_column(Integer, default=0)
    fecha_carga: Mapped[str] = mapped_column(String(30))
    usuario: Mapped[str] = mapped_column(String(255), default="")


class Retiro(Base):
    __tablename__ = "retiros"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_colaborador: Mapped[str] = mapped_column(String(64), index=True)
    nombre: Mapped[str] = mapped_column(String(255), default="")
    motivo: Mapped[str] = mapped_column(Text, default="")
    fecha_retiro: Mapped[str] = mapped_column(String(30))
    usuario: Mapped[str] = mapped_column(String(255), default="")


class MensajeJefe(Base):
    __tablename__ = "mensajes_jefe"

    id_colaborador: Mapped[str] = mapped_column(String(64), primary_key=True)
    mensaje: Mapped[str] = mapped_column(Text, default="")
    token: Mapped[str] = mapped_column(String(120), default="")
    expires_at: Mapped[str] = mapped_column(String(30), default="")
    updated_at: Mapped[str] = mapped_column(String(30))


class ContactoJefe(Base):
    __tablename__ = "contactos_jefes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nombre: Mapped[str] = mapped_column(String(255))
    area: Mapped[str] = mapped_column(String(255), default="")
    telefono: Mapped[str] = mapped_column(String(60), index=True)
    fecha_actualizacion: Mapped[str] = mapped_column(String(30))
