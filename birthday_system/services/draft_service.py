from __future__ import annotations

from html import escape
from pathlib import Path

from sqlalchemy.orm import Session

from models import Empleado
from services.card_service import CardService
from services.config_service import ConfigService
from services.history_service import HistoryService
from services.manager_message_service import ManagerMessageService
from services.message_service import MessageService
from services.outlook_service import OutlookService
from services.template_service import TemplateService
from services.utils import ahora_iso


def build_subject(nombre: str) -> str:
    return f"¡Feliz cumpleaños, {nombre}!"


def html_text(text: str) -> str:
    return "<br>".join(escape(text or "").splitlines())


def validate_recipient_email(email: str, employee_name: str) -> str:
    email = (email or "").strip()
    if not email:
        raise ValueError("El colaborador no tiene correo registrado.")
    if "@" not in email or "." not in email.rsplit("@", 1)[-1]:
        raise ValueError(f"El correo registrado para {employee_name} no parece válido: {email}")
    return email


def build_html_body(
    nombre: str,
    mensaje: str,
    mensaje_jefe: str = "",
    saludo: str = "",
    card_cid: str = "birthday_card",
) -> str:
    saludo = saludo or f"Hola {nombre},"
    nombre_html = escape(nombre.upper())
    saludo_html = html_text(saludo)
    mensaje_html = html_text(mensaje)
    bloque_jefe = ""
    if mensaje_jefe:
        bloque_jefe = f"""
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 8px 0;border-collapse:collapse;">
                            <tr>
                              <td style="padding:15px 18px;background:#fff8f1;border:1px solid #f8d9bc;border-left:5px solid #fc7208;border-radius:10px;font-family:Arial,sans-serif;text-align:left;">
                                <div style="font-size:12px;line-height:16px;color:#fc7208;font-weight:bold;text-transform:uppercase;margin-bottom:7px;">Mensaje de tu lider</div>
                                <div style="font-size:14px;line-height:21px;color:#4b3a31;">{html_text(mensaje_jefe)}</div>
                              </td>
                            </tr>
                          </table>
        """
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fff4ec;border-collapse:collapse;margin:0;padding:0;">
      <tr>
        <td align="center" style="padding:24px 12px;">
          <table role="presentation" width="720" cellpadding="0" cellspacing="0" border="0" style="width:720px;max-width:100%;background:#ffffff;border-collapse:collapse;border:1px solid #f1dfd2;">
            <tr>
              <td align="center" style="padding:18px 42px 12px 42px;background:#ffffff;">
                <img src="cid:{escape(card_cid)}" width="620" alt="Tarjeta de cumpleaños" style="display:block;width:100%;max-width:620px;height:auto;border:0;outline:none;text-decoration:none;">
              </td>
            </tr>
            <tr>
              <td align="center" style="background:#fc7208;padding:18px 46px 16px 46px;font-family:Arial,sans-serif;">
                <div style="font-size:22px;line-height:26px;font-weight:bold;color:#ffffff;text-align:center;">
                  ¡Feliz cumpleaños, {nombre_html}!
                </div>
                <div style="font-size:13px;line-height:19px;color:#fff5ee;text-align:center;margin-top:8px;">
                  Hoy celebramos un dia muy especial.
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 48px 30px 48px;background:#ffffff;font-family:Arial,sans-serif;color:#4b3a31;text-align:left;">
                <p style="margin:0 0 16px 0;font-size:15px;line-height:23px;color:#4b3a31;">{saludo_html}</p>
                <p style="margin:0 0 16px 0;font-size:15px;line-height:23px;color:#4b3a31;">{mensaje_html}</p>
                {bloque_jefe}
                <p style="margin:20px 0 0 0;font-size:15px;line-height:23px;color:#4b3a31;">
                  Esperamos que este nuevo año esté lleno de bienestar, felicidad y muchos éxitos.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    """


class DraftService:
    def __init__(self, db: Session, upload_root: Path, generated_root: Path):
        self.db = db
        self.templates = TemplateService(db, upload_root)
        self.messages = MessageService(db)
        self.manager_messages = ManagerMessageService(db)
        self.cards = CardService(generated_root)
        self.outlook = OutlookService()
        self.config = ConfigService(db)
        self.history = HistoryService(db)

    def create_for_employee(
        self,
        employee: Empleado,
        force_account: str = "",
        saludo: str = "",
        mensaje_override: str = "",
        manager_message_override: str = "",
        send: bool = False,
    ) -> dict:
        recipient = validate_recipient_email(employee.correo, employee.nombre)
        if employee.retiro or employee.estado in {"RETIRADO", "INACTIVO"}:
            raise ValueError("El colaborador no está activo para recibir felicitación.")

        template = self.templates.random_active(employee.empresa)
        if not template:
            raise ValueError(f"No hay plantillas activas para {employee.empresa}.")
        message = self.messages.random_active(employee.empresa)
        if not message:
            raise ValueError(f"No hay mensajes activos para {employee.empresa}.")

        card_path = self.cards.generate(template.file_path, employee.nombre)
        subject = build_subject(employee.nombre)
        manager_message = ""
        if employee.tipo_empleado == "STAFF":
            manager_message = manager_message_override or self.manager_messages.get_text(employee.id_colaborador)
        final_message = mensaje_override or message.mensaje
        html_body = build_html_body(
            employee.nombre,
            final_message,
            manager_message,
            saludo=saludo,
        )
        account = force_account or self.config.get("OUTLOOK_ACCOUNT", "")
        if send:
            result = self.outlook.send_mail(
                to=recipient,
                subject=subject,
                html_body=html_body,
                attachment_path=card_path,
                account=account,
            )
            history_state = "ENVIADO"
            history_type = "ENVIO_MASIVO"
        else:
            result = self.outlook.create_draft(
                to=recipient,
                subject=subject,
                html_body=html_body,
                attachment_path=card_path,
                account=account,
            )
            history_state = "BORRADOR"
            history_type = "BORRADOR"
        self.history.log(
            nombre=employee.nombre,
            empresa=employee.empresa,
            tipo=history_type,
            estado=history_state,
            plantilla=template.nombre_plantilla,
            mensaje=message.nombre_mensaje,
            detalle=f"{result['mensaje']} Destinatario: {recipient}",
        )
        employee.ultimo_envio = ahora_iso()
        self.db.commit()
        return result

    def create_many(self, employees: list[Empleado], send: bool = False) -> dict:
        result = {"exitos": 0, "errores": 0, "detalles": []}
        for employee in employees:
            try:
                self.create_for_employee(employee, send=send)
                result["exitos"] += 1
                result["detalles"].append({"nombre": employee.nombre, "estado": "OK"})
            except Exception as exc:
                result["errores"] += 1
                self.history.log(
                    nombre=employee.nombre,
                    empresa=employee.empresa,
                    tipo="ENVIO_MASIVO" if send else "BORRADOR",
                    estado="ERROR",
                    detalle=str(exc),
                )
                result["detalles"].append({"nombre": employee.nombre, "estado": "ERROR", "detalle": str(exc)})
        return result
