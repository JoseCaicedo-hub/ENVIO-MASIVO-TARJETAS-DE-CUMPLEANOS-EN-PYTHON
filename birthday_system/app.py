from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, url_for

from database import SessionLocal, init_db
from routes import config_bp, dashboard_bp, employee_bp, history_bp, message_bp, template_bp
from services.avatar_service import find_avatar_file, initials
from services.config_service import ConfigService


BASE_DIR = Path(__file__).resolve().parent


def create_app() -> Flask:
    load_dotenv(BASE_DIR / ".env")
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "dev-local")
    app.config["UPLOAD_FOLDER"] = BASE_DIR / "uploads"
    app.config["GENERATED_FOLDER"] = BASE_DIR / "generated_cards"
    app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

    init_db()
    with SessionLocal() as db:
        ConfigService(db).ensure_defaults()

    app.register_blueprint(dashboard_bp)
    app.register_blueprint(employee_bp)
    app.register_blueprint(template_bp)
    app.register_blueprint(message_bp)
    app.register_blueprint(history_bp)
    app.register_blueprint(config_bp)

    @app.context_processor
    def inject_avatar_helpers():
        def avatar_url(nombre: str) -> str:
            relative = find_avatar_file(BASE_DIR / "static", nombre)
            return url_for("static", filename=relative) if relative else ""

        return {
            "avatar_url": avatar_url,
            "avatar_initials": initials,
        }

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
