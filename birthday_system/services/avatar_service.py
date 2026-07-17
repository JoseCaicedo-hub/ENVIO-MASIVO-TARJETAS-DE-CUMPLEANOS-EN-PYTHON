from __future__ import annotations

from pathlib import Path

from services.utils import normalizar_texto


FEMALE_NAMES = {
    "ANGIE", "ANGELA", "ANA", "ANDREA", "CAMILA", "CAROLINA", "CLAUDIA",
    "DIANA", "ELIANA", "GABRIELA", "GINA", "GLORIA", "JESSICA", "JOHANNA",
    "KAREN", "LAURA", "LORENA", "LUISA", "LUZ", "MARCELA", "MARIA",
    "MARIANA", "MARTA", "NATALIA", "PAOLA", "PATRICIA", "SANDRA",
    "SARA", "SUSANA", "VALENTINA", "VANESSA", "VIVIANA", "YOVANNY",
}

MALE_NAMES = {
    "ALEJANDRO", "ANDRES", "ANTONIO", "BRAYAN", "CARLOS", "CRISTIAN",
    "DANIEL", "DAVID", "DIEGO", "EDILBERTO", "EDUARDO", "FABIO",
    "FERNANDO", "FRANCISCO", "GUSTAVO", "HECTOR", "HERNAN", "HUGO",
    "JAVIER", "JESUS", "JHONATAN", "JORGE", "JOSE", "JUAN", "LEONARDO",
    "LUIS", "MANUEL", "MARTIN", "MIGUEL", "OSCAR", "PEDRO", "RAFAEL",
    "RICARDO", "ROBERTO", "SANTIAGO", "SEBASTIAN", "VICTOR", "WILSON",
}


def guess_gender_key(nombre: str) -> str:
    tokens = [token for token in normalizar_texto(nombre).split(" ") if token]

    if any(token in FEMALE_NAMES for token in tokens):
        return "mujer"
    if any(token in MALE_NAMES for token in tokens):
        return "hombre"

    # Fallback suave: muchos nombres femeninos en español terminan en A.
    meaningful = [token for token in tokens if len(token) > 2]
    if any(token.endswith("A") for token in meaningful):
        return "mujer"
    return "hombre"


def find_avatar_file(static_root: Path, nombre: str) -> str | None:
    gender_key = guess_gender_key(nombre)
    avatar_dir = static_root / "img" / "avatars"
    for extension in (".png", ".jpg", ".jpeg", ".webp"):
        candidate = avatar_dir / f"{gender_key}{extension}"
        if candidate.exists():
            return f"img/avatars/{gender_key}{extension}"
    return None


def initials(nombre: str) -> str:
    tokens = [token for token in normalizar_texto(nombre).split(" ") if token]
    if not tokens:
        return "?"
    if len(tokens) == 1:
        return tokens[0][:2]
    return (tokens[0][0] + tokens[-1][0])[:2]
