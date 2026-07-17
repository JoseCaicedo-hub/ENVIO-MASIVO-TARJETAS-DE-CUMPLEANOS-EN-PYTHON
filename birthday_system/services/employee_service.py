from __future__ import annotations

from datetime import date, datetime
from typing import Any

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from models import Empleado, Retiro
from services.constants import EMPRESAS_CARGA, NOMINAS_STAFF
from services.utils import ahora_iso, convertir_fecha, fecha_para_dia_mes, generar_id_colaborador, normalizar_texto


def normalizar_nomina_staff(nomina: str) -> str:
    nomina_norm = normalizar_texto(nomina)
    for token in (".", ",", "-", "_"):
        nomina_norm = nomina_norm.replace(token, " ")
    words = [word for word in nomina_norm.split() if word not in {"S", "A", "SAS", "SA", "LTDA"}]
    return " ".join(words)


def clasificar_empleado(nomina: str) -> str:
    nomina_norm = normalizar_nomina_staff(nomina)
    staff_nominas = {normalizar_nomina_staff(value) for value in NOMINAS_STAFF}
    return "STAFF" if nomina_norm in staff_nominas else "MISION"


def determinar_estado_mision(retiro: str, aviso: str = "") -> str:
    if retiro:
        return "RETIRADO"
    aviso_norm = normalizar_texto(aviso)
    if any(palabra in aviso_norm for palabra in ("RETIR", "INACT", "NO ACTIVO")):
        return "INACTIVO"
    return "ACTIVO"


class EmployeeService:
    def __init__(self, db: Session):
        self.db = db

    def replace_by_company(self, empresa: str, employees: list[dict[str, Any]]) -> dict[str, int]:
        empresa_norm = normalizar_texto(empresa)
        self.db.query(Empleado).filter(func.upper(Empleado.empresa) == empresa_norm).delete(
            synchronize_session=False
        )
        staff = 0
        mision = 0
        for data in employees:
            empleado = Empleado(**data)
            self.db.add(empleado)
            if empleado.tipo_empleado == "STAFF":
                staff += 1
            else:
                mision += 1
        self.db.commit()
        return {"staff": staff, "mision": mision, "total": staff + mision}

    def delete_company(self, empresa: str) -> int:
        empresa_norm = normalizar_texto(empresa)
        eliminados = self.db.query(Empleado).filter(
            func.upper(Empleado.empresa) == empresa_norm
        ).delete(synchronize_session=False)
        self.db.commit()
        return eliminados

    def create_staff(self, data: dict[str, Any]) -> Empleado:
        nombre = str(data.get("nombre", "")).strip()
        fecha_nacimiento = convertir_fecha(data.get("fecha_nacimiento", ""))
        correo = str(data.get("correo", "")).strip()
        empresa = str(data.get("empresa", "")).strip()
        cargo = str(data.get("cargo", "")).strip()
        ciudad = str(data.get("ciudad", "")).strip()
        if not nombre or not fecha_nacimiento or not empresa:
            raise ValueError("Nombre, fecha de nacimiento y empresa son obligatorios.")

        id_colaborador = generar_id_colaborador(nombre, fecha_nacimiento, empresa)
        if self.db.get(Empleado, id_colaborador):
            raise ValueError("Ya existe un registro Staff con el mismo nombre, fecha y empresa.")

        empleado = Empleado(
            id_colaborador=id_colaborador,
            tipo_empleado="STAFF",
            nombre=nombre,
            fecha_nacimiento=fecha_nacimiento,
            correo=correo,
            nomina=empresa,
            empresa=empresa,
            cargo=cargo,
            ciudad=ciudad,
            retiro="",
            estado="ACTIVO",
            ultimo_envio="",
            fecha_carga=ahora_iso(),
        )
        self.db.add(empleado)
        self.db.commit()
        return empleado

    def delete_staff(self, id_colaborador: str) -> Empleado:
        empleado = self.get(id_colaborador)
        if not empleado or empleado.tipo_empleado != "STAFF":
            raise ValueError("Registro Staff no encontrado.")
        self.db.delete(empleado)
        self.db.commit()
        return empleado

    def list_employees(
        self,
        tipo: str | None = None,
        search: str = "",
        empresa: str = "",
        ciudad: str = "",
        mes: str = "",
        estado: str = "",
        page: int = 1,
        per_page: int = 10,
    ) -> dict[str, Any]:
        query = self.db.query(Empleado)
        if tipo:
            query = query.filter(Empleado.tipo_empleado == tipo)
        if empresa:
            query = query.filter(Empleado.empresa == empresa)
        if ciudad:
            query = query.filter(Empleado.ciudad == ciudad)
        if estado:
            query = query.filter(Empleado.estado == estado)
        if search:
            like = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    Empleado.nombre.ilike(like),
                    Empleado.correo.ilike(like),
                    Empleado.cargo.ilike(like),
                    Empleado.ciudad.ilike(like),
                )
            )

        rows = query.order_by(Empleado.nombre.asc()).all()
        if mes:
            try:
                mes_int = int(mes)
                rows = [
                    row for row in rows
                    if (fecha_para_dia_mes(row.fecha_nacimiento) or (None, None))[1] == mes_int
                ]
            except ValueError:
                pass

        total = len(rows)
        start = max(page - 1, 0) * per_page
        end = start + per_page
        return {
            "items": rows[start:end],
            "total": total,
            "page": page,
            "per_page": per_page,
            "pages": (total + per_page - 1) // per_page if per_page else 1,
        }

    def birthdays(self, tipo: str, fecha: date | None = None) -> list[Empleado]:
        fecha = fecha or date.today()
        objetivo = (fecha.day, fecha.month)
        query = self.db.query(Empleado).filter(Empleado.tipo_empleado == tipo)
        if tipo == "STAFF":
            query = query.filter(or_(Empleado.retiro == "", Empleado.retiro.is_(None)))
        else:
            query = query.filter(
                and_(
                    Empleado.estado == "ACTIVO",
                    or_(Empleado.retiro == "", Empleado.retiro.is_(None)),
                    Empleado.correo != "",
                )
            )
        return [
            row for row in query.order_by(Empleado.nombre.asc()).all()
            if fecha_para_dia_mes(row.fecha_nacimiento) == objetivo
        ]

    def get(self, id_colaborador: str) -> Empleado | None:
        return self.db.get(Empleado, id_colaborador)

    def mark_retired(self, id_colaborador: str, motivo: str = "", usuario: str = "") -> Empleado:
        empleado = self.get(id_colaborador)
        if not empleado:
            raise ValueError("Colaborador no encontrado.")
        fecha = date.today().isoformat()
        empleado.retiro = fecha
        empleado.estado = "RETIRADO"
        empleado.updated_at = datetime.utcnow()
        self.db.add(Retiro(
            id_colaborador=id_colaborador,
            nombre=empleado.nombre,
            motivo=motivo,
            fecha_retiro=fecha,
            usuario=usuario,
        ))
        self.db.commit()
        return empleado

    def dashboard_counts(self) -> dict[str, int]:
        return {
            "cumpleanos_staff_hoy": len(self.birthdays("STAFF")),
            "cumpleanos_mision_hoy": len(self.birthdays("MISION")),
            "total_staff": self.db.query(Empleado).filter(Empleado.tipo_empleado == "STAFF").count(),
            "total_mision": self.db.query(Empleado).filter(Empleado.tipo_empleado == "MISION").count(),
        }

    def meta_filters(self, tipo: str) -> dict[str, list[str]]:
        query = self.db.query(Empleado).filter(Empleado.tipo_empleado == tipo)
        rows = query.all()
        return {
            "empresas": sorted({r.empresa for r in rows if r.empresa}),
            "ciudades": sorted({r.ciudad for r in rows if r.ciudad}),
            "estados": sorted({r.estado for r in rows if r.estado}),
            "empresas_carga": EMPRESAS_CARGA,
        }
