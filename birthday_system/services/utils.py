from __future__ import annotations

import hashlib
import re
import unicodedata
from datetime import date, datetime
from pathlib import Path
from typing import Any

from dateutil import parser


def normalizar_texto(texto: Any) -> str:
    valor = "" if texto is None else str(texto)
    valor = unicodedata.normalize("NFD", valor)
    valor = "".join(ch for ch in valor if unicodedata.category(ch) != "Mn")
    valor = re.sub(r"\s+", " ", valor).strip().upper()
    return valor


def ahora_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def convertir_fecha(valor: Any) -> str:
    if valor is None:
        return ""
    if isinstance(valor, datetime):
        return valor.date().isoformat()
    if isinstance(valor, date):
        return valor.isoformat()

    texto = str(valor).strip()
    if not texto or texto.lower() in {"nan", "nat", "none"}:
        return ""

    iso_match = re.fullmatch(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})", texto)
    if iso_match:
        try:
            year, month, day = (int(part) for part in iso_match.groups())
            return date(year, month, day).isoformat()
        except ValueError:
            pass

    if re.fullmatch(r"\d+(\.\d+)?", texto):
        try:
            # Excel serial date, using Windows epoch convention.
            base = datetime(1899, 12, 30)
            return datetime.fromordinal(base.toordinal() + int(float(texto))).date().isoformat()
        except Exception:
            pass

    for dayfirst in (True, False):
        try:
            return parser.parse(texto, dayfirst=dayfirst, fuzzy=True).date().isoformat()
        except Exception:
            continue
    return texto


def fecha_para_dia_mes(valor: Any) -> tuple[int, int] | None:
    fecha = convertir_fecha(valor)
    if not fecha:
        return None
    try:
        dt = parser.parse(fecha, dayfirst=False).date()
        return dt.day, dt.month
    except Exception:
        return None


def generar_id_colaborador(nombre: str, fecha_nacimiento: str, nomina: str) -> str:
    texto = "|".join(
        [
            str(nombre or "").strip().upper(),
            str(fecha_nacimiento or "").strip(),
            str(nomina or "").strip(),
        ]
    )
    return hashlib.md5(texto.encode("utf-8")).hexdigest()


def sanitizar_nombre_archivo(nombre: str) -> str:
    base = normalizar_texto(nombre).lower()
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")
    return base or "archivo"


def asegurar_directorio(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    return path
