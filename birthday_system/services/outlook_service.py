from __future__ import annotations

import re
import time
from pathlib import Path


class OutlookService:
    def _application(self):
        try:
            import pythoncom
            import win32com.client
        except ImportError as exc:
            raise RuntimeError("pywin32 no está instalado. Instale dependencias con pip install -r requirements.txt") from exc
        last_error: Exception | None = None
        for attempt in range(5):
            try:
                pythoncom.CoInitialize()
                try:
                    return win32com.client.GetActiveObject("Outlook.Application")
                except Exception:
                    return win32com.client.Dispatch("Outlook.Application")
            except Exception as exc:
                last_error = exc
                time.sleep(0.8 + (attempt * 0.5))
        detail = f" Detalle técnico: {last_error}" if last_error else ""
        raise RuntimeError(
            "No se pudo conectar con Outlook. Verifique que Outlook esté abierto y espere unos segundos antes de intentar nuevamente."
            + detail
        )

    def validate_ready(self, outlook=None) -> dict:
        outlook = outlook or self._application()
        namespace = outlook.GetNamespace("MAPI")
        accounts = list(namespace.Accounts)
        if not accounts:
            raise RuntimeError("No se encontró una cuenta Outlook configurada.")
        return {
            "exito": True,
            "cuentas": [str(account.SmtpAddress or account.DisplayName) for account in accounts],
        }

    def list_accounts(self) -> list[str]:
        outlook = self._application()
        namespace = outlook.GetNamespace("MAPI")
        accounts = []
        for account in namespace.Accounts:
            accounts.append(str(account.SmtpAddress or account.DisplayName))
        return accounts

    def _resolve_account(self, outlook, smtp: str = ""):
        if not smtp:
            return None
        namespace = outlook.GetNamespace("MAPI")
        smtp_norm = smtp.strip().lower()
        for account in namespace.Accounts:
            if str(account.SmtpAddress or "").strip().lower() == smtp_norm:
                return account
        raise ValueError(f"La cuenta Outlook '{smtp}' no está configurada en este equipo.")

    def _signature_has_content(self, html: str) -> bool:
        html = html or ""
        text = re.sub(r"<[^>]+>", "", html).replace("&nbsp;", "").strip()
        return bool(text) or "<img" in html.lower()

    def _load_signature(self, mail, timeout_seconds: float = 6.0) -> str:
        mail.Display(False)
        deadline = time.time() + timeout_seconds
        signature = ""
        while time.time() < deadline:
            signature = str(mail.HTMLBody or "")
            if self._signature_has_content(signature):
                return signature
            time.sleep(0.35)
        raise RuntimeError(
            "No se encontró una firma corporativa configurada en Outlook. "
            "Configure una firma predeterminada e intente nuevamente."
        )

    def _prepare_mail(
        self,
        to: str,
        subject: str,
        html_body: str,
        attachment_path: str | Path | None = None,
        account: str = "",
        inline_cid: str = "birthday_card",
    ):
        if not to:
            raise ValueError("El destinatario es obligatorio.")
        outlook = self._application()
        self.validate_ready(outlook)
        mail = outlook.CreateItem(0)
        selected_account = self._resolve_account(outlook, account)
        if selected_account is not None:
            mail.SendUsingAccount = selected_account

        signature = self._load_signature(mail)
        mail.To = to
        mail.Subject = subject
        mail.HTMLBody = html_body + signature
        if attachment_path:
            path = Path(attachment_path)
            if not path.exists():
                raise FileNotFoundError(f"No existe el adjunto: {path}")
            attachment = mail.Attachments.Add(str(path.resolve()))
            try:
                attachment.PropertyAccessor.SetProperty(
                    "http://schemas.microsoft.com/mapi/proptag/0x3712001F",
                    inline_cid,
                )
            except Exception:
                # Si Outlook bloquea Content-ID, queda como adjunto normal.
                pass
        return mail

    def create_draft(
        self,
        to: str,
        subject: str,
        html_body: str,
        attachment_path: str | Path | None = None,
        account: str = "",
        inline_cid: str = "birthday_card",
    ) -> dict:
        mail = self._prepare_mail(to, subject, html_body, attachment_path, account, inline_cid)
        mail.Save()
        try:
            mail.Close(0)
        except Exception:
            pass
        time.sleep(0.8)
        return {
            "exito": True,
            "mensaje": "Borrador creado correctamente en Outlook.",
            "cuenta": account or "Cuenta predeterminada de Outlook",
            "destinatario": to,
            "asunto": subject,
        }

    def send_mail(
        self,
        to: str,
        subject: str,
        html_body: str,
        attachment_path: str | Path | None = None,
        account: str = "",
        inline_cid: str = "birthday_card",
    ) -> dict:
        mail = self._prepare_mail(to, subject, html_body, attachment_path, account, inline_cid)
        mail.Send()
        time.sleep(0.8)
        return {
            "exito": True,
            "mensaje": "Correo enviado correctamente desde Outlook.",
            "cuenta": account or "Cuenta predeterminada de Outlook",
            "destinatario": to,
            "asunto": subject,
        }
