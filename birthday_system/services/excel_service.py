from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

from services.constants import COLUMNAS_OBLIGATORIAS, EQUIVALENCIAS_ENCABEZADOS
from services.employee_service import clasificar_empleado, determinar_estado_mision
from services.utils import ahora_iso, convertir_fecha, generar_id_colaborador, normalizar_texto


class ExcelService:
    CSV_ENCODINGS = ("utf-8-sig", "utf-8", "cp1252", "latin1")

    def read_file(self, file_path: Path) -> tuple[list[dict[str, Any]], str]:
        suffix = file_path.suffix.lower()
        if suffix == ".csv":
            df = self._read_csv(file_path)
            return df.to_dict(orient="records"), "CSV"
        if suffix in {".xlsx", ".xlsm"}:
            df = pd.read_excel(file_path, engine="openpyxl", dtype=str).fillna("")
            return df.to_dict(orient="records"), "XLSX"
        raise ValueError("Formato no permitido. Use CSV o XLSX.")

    def _read_csv(self, file_path: Path) -> pd.DataFrame:
        last_error: Exception | None = None
        for encoding in self.CSV_ENCODINGS:
            try:
                return pd.read_csv(
                    file_path,
                    sep=None,
                    engine="python",
                    dtype=str,
                    encoding=encoding,
                ).fillna("")
            except UnicodeDecodeError as error:
                last_error = error
                continue
        raise ValueError(
            "No se pudo leer el CSV por codificación. Guárdelo como CSV UTF-8 o Excel XLSX e intente nuevamente."
        ) from last_error

    def map_headers(self, headers: list[str]) -> dict[str, str | None]:
        normalized = {normalizar_texto(h): h for h in headers}
        mapping: dict[str, str | None] = {}
        for field, aliases in EQUIVALENCIAS_ENCABEZADOS.items():
            found = None
            for alias in aliases:
                found = normalized.get(normalizar_texto(alias))
                if found:
                    break
            mapping[field] = found
        return mapping

    def validate_required(self, mapping: dict[str, str | None]) -> list[str]:
        labels = {
            "nombre": "NOMBRE",
            "fecha_nacimiento": "FECHA NACIMIENTO",
            "correo": "CORREO",
            "nomina": "NOMINA",
        }
        return [labels[field] for field in COLUMNAS_OBLIGATORIAS if not mapping.get(field)]

    def get_value(self, row: dict[str, Any], mapping: dict[str, str | None], field: str) -> str:
        column = mapping.get(field)
        if not column:
            return ""
        value = row.get(column, "")
        return "" if value is None else str(value).strip()

    def quality_score(self, record: dict[str, Any]) -> int:
        return sum(
            [
                20 if record.get("correo") else 0,
                10 if record.get("fecha_nacimiento") else 0,
                5 if record.get("nomina") else 0,
                3 if record.get("cargo") else 0,
                3 if record.get("ciudad") else 0,
                2 if not record.get("retiro") else 0,
                1 if record.get("aviso") else 0,
            ]
        )

    def transform(self, rows: list[dict[str, Any]], empresa: str) -> list[dict[str, Any]]:
        if not rows:
            return []
        mapping = self.map_headers(list(rows[0].keys()))
        missing = self.validate_required(mapping)
        if missing:
            raise ValueError("Columnas obligatorias faltantes: " + ", ".join(missing))

        by_id: dict[str, dict[str, Any]] = {}
        fecha_carga = ahora_iso()
        for row in rows:
            nombre = self.get_value(row, mapping, "nombre")
            if not nombre:
                continue
            fecha_nacimiento = convertir_fecha(self.get_value(row, mapping, "fecha_nacimiento"))
            nomina = self.get_value(row, mapping, "nomina")
            retiro = convertir_fecha(self.get_value(row, mapping, "retiro"))
            aviso = self.get_value(row, mapping, "aviso")
            id_colaborador = generar_id_colaborador(nombre, fecha_nacimiento, nomina)
            tipo = clasificar_empleado(nomina)
            record = {
                "id_colaborador": id_colaborador,
                "tipo_empleado": tipo,
                "nombre": nombre,
                "fecha_nacimiento": fecha_nacimiento,
                "correo": self.get_value(row, mapping, "correo"),
                "nomina": nomina,
                "empresa": empresa if tipo == "STAFF" else (empresa or nomina),
                "cargo": self.get_value(row, mapping, "cargo"),
                "ciudad": self.get_value(row, mapping, "ciudad"),
                "retiro": retiro,
                "estado": "ACTIVO" if tipo == "STAFF" else determinar_estado_mision(retiro, aviso),
                "ultimo_envio": "",
                "fecha_carga": fecha_carga,
            }
            if id_colaborador not in by_id or self.quality_score(record) > self.quality_score(by_id[id_colaborador]):
                by_id[id_colaborador] = record
        return list(by_id.values())
