from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from services.utils import asegurar_directorio, sanitizar_nombre_archivo


class CardService:
    def __init__(self, output_root: Path):
        self.output_root = asegurar_directorio(output_root)

    def _font(self, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        candidates = [
            Path("C:/Windows/Fonts/arialnb.ttf"),
            Path("C:/Windows/Fonts/arialn.ttf"),
            Path("C:/Windows/Fonts/arialbd.ttf"),
            Path("C:/Windows/Fonts/arial.ttf"),
        ]
        for candidate in candidates:
            if candidate.exists():
                return ImageFont.truetype(str(candidate), size=size)
        return ImageFont.load_default()

    def _fit_font(self, draw: ImageDraw.ImageDraw, text: str, max_width: int, start_size: int) -> ImageFont.ImageFont:
        size = start_size
        while size > 12:
            font = self._font(size)
            bbox = draw.textbbox((0, 0), text, font=font)
            if bbox[2] - bbox[0] <= max_width:
                return font
            size -= 2
        return self._font(size)

    def _wrap_text(self, draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_width: int) -> list[str]:
        words = text.split()
        lines: list[str] = []
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            bbox = draw.textbbox((0, 0), candidate, font=font)
            if bbox[2] - bbox[0] <= max_width:
                current = candidate
            else:
                if current:
                    lines.append(current)
                current = word
        if current:
            lines.append(current)
        return lines[:2]

    def generate(self, template_path: str | Path, nombre: str) -> Path:
        template = Image.open(template_path).convert("RGBA")
        width, height = template.size
        draw = ImageDraw.Draw(template)

        name = nombre.upper()
        max_width = int(width * 0.34)
        font = self._fit_font(draw, name, max_width, int(width * 0.026))
        lines = self._wrap_text(draw, name, font, max_width)

        line_heights = []
        line_widths = []
        for line in lines:
            bbox = draw.textbbox((0, 0), line, font=font)
            line_widths.append(bbox[2] - bbox[0])
            line_heights.append(bbox[3] - bbox[1])

        total_height = sum(line_heights) + (len(lines) - 1) * int(width * 0.008)

        # Ubicación del recuadro bajo "QUERIDO(A)" en las plantillas actuales.
        center_x = int(width * 0.30)
        center_y = int(height * 0.455)
        y = int(center_y - total_height / 2)

        for index, line in enumerate(lines):
            text_width = line_widths[index]
            x = int(center_x - text_width / 2)
            draw.text((x, y), line, font=font, fill=(20, 20, 20, 255))
            y += line_heights[index] + int(width * 0.008)

        output_name = f"tarjeta-{sanitizar_nombre_archivo(nombre)}.jpg"
        output = self.output_root / output_name
        rgb = Image.new("RGB", template.size, (255, 255, 255))
        rgb.paste(template, mask=template.split()[3])
        rgb.save(output, "JPEG", quality=88, optimize=True)
        return output
