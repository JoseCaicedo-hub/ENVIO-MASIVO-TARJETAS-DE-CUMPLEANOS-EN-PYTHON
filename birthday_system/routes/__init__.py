from .config_routes import config_bp
from .dashboard_routes import dashboard_bp
from .employee_routes import employee_bp
from .history_routes import history_bp
from .message_routes import message_bp
from .template_routes import template_bp

__all__ = [
    "config_bp",
    "dashboard_bp",
    "employee_bp",
    "history_bp",
    "message_bp",
    "template_bp",
]
