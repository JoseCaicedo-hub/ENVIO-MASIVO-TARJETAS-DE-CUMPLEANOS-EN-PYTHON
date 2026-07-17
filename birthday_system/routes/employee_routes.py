from __future__ import annotations

from datetime import date

from flask import Blueprint, current_app, flash, jsonify, redirect, render_template, request, send_file, url_for

from database import SessionLocal
from services.draft_service import DraftService
from services.card_service import CardService
from services.employee_service import EmployeeService
from services.manager_contact_service import ManagerContactService
from services.history_service import HistoryService
from services.manager_message_service import ManagerMessageService
from services.message_service import MessageService
from services.template_service import TemplateService


employee_bp = Blueprint("employees", __name__)


def parse_date(value: str) -> date:
    if not value:
        return date.today()
    try:
        return date.fromisoformat(value)
    except ValueError:
        return date.today()


@employee_bp.get("/staff")
def staff():
    fecha = parse_date(request.args.get("fecha", ""))
    birthday_mes = request.args.get("birthday_mes", "")
    filter_values = {
        "q": request.args.get("q", ""),
        "empresa": request.args.get("empresa", ""),
        "ciudad": request.args.get("ciudad", ""),
        "mes": request.args.get("mes", ""),
    }
    with SessionLocal() as db:
        service = EmployeeService(db)
        table = service.list_employees(
            tipo="STAFF",
            search=filter_values["q"],
            empresa=filter_values["empresa"],
            ciudad=filter_values["ciudad"],
            mes=filter_values["mes"],
            page=int(request.args.get("page", "1") or 1),
            per_page=20,
        )
        if birthday_mes:
            birthdays = service.list_employees(
                tipo="STAFF",
                mes=birthday_mes,
                page=1,
                per_page=10000,
            )["items"]
        else:
            birthdays = service.birthdays("STAFF", fecha)
        manager_messages = ManagerMessageService(db).by_employee_ids(
            [emp.id_colaborador for emp in birthdays]
        )
        message_service = MessageService(db)
        company_messages = {}
        for emp in birthdays:
            message = message_service.random_active(emp.empresa)
            company_messages[emp.id_colaborador] = message.mensaje if message else ""
        return render_template(
            "staff.html",
            birthdays=birthdays,
            manager_messages=manager_messages,
            manager_contacts=ManagerContactService(db).list(),
            company_messages=company_messages,
            table=table,
            filters=service.meta_filters("STAFF"),
            filter_values=filter_values,
            birthday_mes=birthday_mes,
            fecha=fecha.isoformat(),
        )


@employee_bp.post("/staff/crear")
def crear_staff():
    with SessionLocal() as db:
        try:
            empleado = EmployeeService(db).create_staff({
                "nombre": request.form.get("nombre", ""),
                "fecha_nacimiento": request.form.get("fecha_nacimiento", ""),
                "correo": request.form.get("correo", ""),
                "empresa": request.form.get("empresa", ""),
                "cargo": request.form.get("cargo", ""),
                "ciudad": request.form.get("ciudad", ""),
            })
            HistoryService(db).log(
                nombre=empleado.nombre,
                empresa=empleado.empresa,
                tipo="STAFF",
                estado="CREADO",
                detalle="Registro Staff creado manualmente",
            )
            flash("Registro Staff creado correctamente.", "success")
        except Exception as exc:
            flash(str(exc), "danger")
    return redirect(request.referrer or url_for("employees.staff"))


@employee_bp.post("/staff/<id_colaborador>/eliminar")
def eliminar_staff(id_colaborador: str):
    with SessionLocal() as db:
        try:
            empleado = EmployeeService(db).delete_staff(id_colaborador)
            HistoryService(db).log(
                nombre=empleado.nombre,
                empresa=empleado.empresa,
                tipo="STAFF",
                estado="ELIMINADO",
                detalle="Registro Staff eliminado manualmente",
            )
            flash("Registro Staff eliminado correctamente.", "success")
        except Exception as exc:
            flash(str(exc), "danger")
    return redirect(request.referrer or url_for("employees.staff"))


@employee_bp.post("/api/staff/jefes")
def api_guardar_contacto_jefe():
    payload = request.get_json(silent=True) or {}
    with SessionLocal() as db:
        try:
            item = ManagerContactService(db).save(
                payload.get("nombre", ""),
                payload.get("area", ""),
                payload.get("telefono", ""),
            )
            return jsonify({
                "exito": True,
                "contacto": {
                    "id": item.id,
                    "nombre": item.nombre,
                    "area": item.area,
                    "telefono": item.telefono,
                },
            })
        except Exception as exc:
            return jsonify({"exito": False, "mensaje": str(exc)}), 400


@employee_bp.get("/mision")
def mision():
    fecha = parse_date(request.args.get("fecha", ""))
    filter_values = {
        "q": request.args.get("q", ""),
        "empresa": request.args.get("empresa", ""),
        "estado": request.args.get("estado", ""),
        "mes": request.args.get("mes", ""),
    }
    with SessionLocal() as db:
        service = EmployeeService(db)
        table = service.list_employees(
            tipo="MISION",
            search=filter_values["q"],
            empresa=filter_values["empresa"],
            mes=filter_values["mes"],
            estado=filter_values["estado"],
            page=int(request.args.get("page", "1") or 1),
            per_page=20,
        )
        return render_template(
            "mision.html",
            birthdays=service.birthdays("MISION", fecha),
            table=table,
            filters=service.meta_filters("MISION"),
            filter_values=filter_values,
            fecha=fecha.isoformat(),
        )


@employee_bp.post("/empleados/<id_colaborador>/borrador")
def crear_borrador(id_colaborador: str):
    with SessionLocal() as db:
        service = EmployeeService(db)
        empleado = service.get(id_colaborador)
        if not empleado:
            return "Colaborador no encontrado", 404
        try:
            mensaje_jefe = request.form.get("mensaje_jefe", "").strip()
            if empleado.tipo_empleado == "STAFF" and mensaje_jefe:
                ManagerMessageService(db).save(id_colaborador, mensaje_jefe)
            DraftService(
                db,
                upload_root=current_app.config["UPLOAD_FOLDER"],
                generated_root=current_app.config["GENERATED_FOLDER"],
            ).create_for_employee(
                empleado,
                saludo=request.form.get("saludo", ""),
                mensaje_override=request.form.get("mensaje", ""),
                manager_message_override=mensaje_jefe,
            )
            flash("Borrador creado correctamente en Outlook.", "success")
        except Exception as exc:
            flash(str(exc), "danger")
    return redirect(request.referrer or url_for("dashboard.dashboard"))


@employee_bp.get("/empleados/<id_colaborador>/tarjeta-preview")
def tarjeta_preview(id_colaborador: str):
    with SessionLocal() as db:
        empleado = EmployeeService(db).get(id_colaborador)
        if not empleado:
            return "Colaborador no encontrado", 404
        plantilla = TemplateService(db, current_app.config["UPLOAD_FOLDER"]).random_active(empleado.empresa)
        if not plantilla:
            return f"No hay plantilla activa para {empleado.empresa}.", 404
        tarjeta = CardService(current_app.config["GENERATED_FOLDER"]).generate(
            plantilla.file_path,
            empleado.nombre,
        )
        return send_file(tarjeta, mimetype="image/jpeg", max_age=0)


@employee_bp.get("/api/mision/cumpleaneros")
def api_mision_cumpleaneros():
    fecha = parse_date(request.args.get("fecha", ""))
    with SessionLocal() as db:
        colaboradores = EmployeeService(db).birthdays("MISION", fecha)
        return jsonify({
            "exito": True,
            "total": len(colaboradores),
            "datos": [
                {
                    "id": emp.id_colaborador,
                    "nombre": emp.nombre,
                    "correo": emp.correo,
                    "empresa": emp.empresa,
                }
                for emp in colaboradores
            ],
        })


@employee_bp.post("/api/empleados/<id_colaborador>/outlook")
def api_outlook_empleado(id_colaborador: str):
    payload = request.get_json(silent=True) or {}
    send = bool(payload.get("send"))
    with SessionLocal() as db:
        empleado = EmployeeService(db).get(id_colaborador)
        if not empleado:
            return jsonify({"exito": False, "mensaje": "Colaborador no encontrado."}), 404
        try:
            result = DraftService(
                db,
                upload_root=current_app.config["UPLOAD_FOLDER"],
                generated_root=current_app.config["GENERATED_FOLDER"],
            ).create_for_employee(
                empleado,
                saludo=payload.get("saludo", ""),
                mensaje_override=payload.get("mensaje", ""),
                send=send,
            )
            return jsonify({"exito": True, "mensaje": result["mensaje"], "datos": result})
        except Exception as exc:
            HistoryService(db).log(
                nombre=empleado.nombre,
                empresa=empleado.empresa,
                tipo="ENVIO_MASIVO" if send else "BORRADOR",
                estado="ERROR",
                detalle=str(exc),
            )
            return jsonify({"exito": False, "mensaje": str(exc)}), 400


@employee_bp.post("/staff/<id_colaborador>/mensaje-jefe")
def guardar_mensaje_jefe_staff(id_colaborador: str):
    mensaje = request.form.get("mensaje_jefe", "").strip()
    with SessionLocal() as db:
        service = EmployeeService(db)
        empleado = service.get(id_colaborador)
        if not empleado or empleado.tipo_empleado != "STAFF":
            return "Colaborador Staff no encontrado", 404
        ManagerMessageService(db).save(id_colaborador, mensaje)
        HistoryService(db).log(
            nombre=empleado.nombre,
            empresa=empleado.empresa,
            tipo="STAFF",
            estado="MENSAJE_JEFE",
            detalle="Mensaje del jefe guardado para el borrador Outlook",
        )
    flash("Mensaje del jefe guardado correctamente.", "success")
    return redirect(request.referrer or url_for("employees.staff"))


@employee_bp.post("/mision/<id_colaborador>/retiro")
def retirar_mision(id_colaborador: str):
    with SessionLocal() as db:
        service = EmployeeService(db)
        empleado = service.mark_retired(id_colaborador)
        HistoryService(db).log(
            nombre=empleado.nombre,
            empresa=empleado.empresa,
            tipo="MISION",
            estado="RETIRADO",
            detalle="Retiro registrado desde aplicación local",
        )
    return redirect(url_for("employees.mision"))
