CREATE TABLE IF NOT EXISTS configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL DEFAULT '',
  descripcion TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS empleados (
  id_colaborador TEXT PRIMARY KEY,
  tipo_empleado TEXT NOT NULL CHECK (tipo_empleado IN ('STAFF', 'MISION')),
  nombre TEXT NOT NULL,
  fecha_nacimiento TEXT NOT NULL,
  correo TEXT NOT NULL DEFAULT '',
  nomina TEXT NOT NULL DEFAULT '',
  empresa TEXT NOT NULL DEFAULT '',
  cargo TEXT NOT NULL DEFAULT '',
  ciudad TEXT NOT NULL DEFAULT '',
  retiro TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'ACTIVO',
  ultimo_envio TEXT NOT NULL DEFAULT '',
  fecha_carga TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_empleados_tipo ON empleados(tipo_empleado);
CREATE INDEX IF NOT EXISTS idx_empleados_empresa ON empleados(empresa);
CREATE INDEX IF NOT EXISTS idx_empleados_estado ON empleados(estado);

CREATE TABLE IF NOT EXISTS plantillas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa TEXT NOT NULL,
  nombre_plantilla TEXT NOT NULL,
  file_path TEXT NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1,
  fecha_actualizacion TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_plantillas_empresa ON plantillas(empresa);

CREATE TABLE IF NOT EXISTS mensajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa TEXT NOT NULL,
  nombre_mensaje TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  fecha_actualizacion TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_mensajes_empresa ON mensajes(empresa);

CREATE TABLE IF NOT EXISTS historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  empresa TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT '',
  plantilla TEXT NOT NULL DEFAULT '',
  mensaje TEXT NOT NULL DEFAULT '',
  detalle TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS cargas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa TEXT NOT NULL,
  tipo_archivo TEXT NOT NULL,
  registros_procesados INTEGER NOT NULL DEFAULT 0,
  registros_staff INTEGER NOT NULL DEFAULT 0,
  registros_mision INTEGER NOT NULL DEFAULT 0,
  fecha_carga TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS retiros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_colaborador TEXT NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  motivo TEXT NOT NULL DEFAULT '',
  fecha_retiro TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS mensajes_jefe (
  id_colaborador TEXT PRIMARY KEY,
  mensaje TEXT NOT NULL DEFAULT '',
  token TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
