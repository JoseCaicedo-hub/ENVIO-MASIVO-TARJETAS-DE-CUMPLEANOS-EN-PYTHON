/**
 * TARJETAS AUTOMÁTICAS CONTRATE
 * Backend principal — Google Apps Script
 */

/**********************
 * CONFIGURACIÓN
 **********************/

/** Empresa */
var APP_EMPRESA = 'CONTRATE';

/** Nombre de la gestión */
var APP_GESTION = 'Tarjetas Automáticas de Cumpleaños';

/** Nombre visible de la plataforma */
var APP_NOMBRE = APP_EMPRESA + ' — ' + APP_GESTION;

/** Versión inicial del esqueleto */
var APP_VERSION = '1.0.0';

/** Clave en Script Properties para el ID del Spreadsheet */
var PROPIEDAD_SPREADSHEET_ID = 'SPREADSHEET_ID';

/** Clave en Script Properties para la URL pública del despliegue web */
var PROPIEDAD_WEB_APP_URL = 'WEB_APP_URL';

/** Nombre del archivo Google Sheets que se crea automáticamente */
var NOMBRE_SPREADSHEET = 'CONTRATE - Tarjetas Automáticas de Cumpleaños';

/**
 * Escapa texto para inyectarlo de forma segura en plantillas HTML.
 * @param {string} texto
 * @returns {string}
 */
function escaparParaPlantillaHtml_(texto) {
  return String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sirve la aplicación web.
 * @param {Object} e Evento con parámetros de la URL (?accion=...&token=...).
 * @returns {HtmlOutput}
 */
function doGet(e) {
  e = e || {};
  var parametros = e.parameter || {};
  var template = HtmlService.createTemplateFromFile('Index');
  template.accionInicial = escaparParaPlantillaHtml_(parametros.accion || '');
  template.tokenInicial = escaparParaPlantillaHtml_(parametros.token || '');
  return template
    .evaluate()
    .setTitle(APP_NOMBRE)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Permite incluir fragmentos HTML desde otros archivos (uso futuro).
 * @param {string} filename
 * @returns {string}
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Retorna la configuración inicial del sistema.
 * @returns {Object}
 */
function getConfiguracionInicial() {
  asegurarConfigPowerAutomateStaff_();
  asegurarConfigOutlookRemitenteBorradores_();
  var despliegue = verificarDespliegueWebApp();
  var urlPowerAutomate = leerValorConfiguracion_(CLAVE_POWER_AUTOMATE_STAFF_URL) ||
    URL_POWER_AUTOMATE_STAFF_DEFAULT;
  var outlookRemitente = leerValorConfiguracion_(CLAVE_OUTLOOK_REMITENTE_BORRADORES) ||
    obtenerUsuario_();

  return {
    nombre: APP_NOMBRE,
    empresa: APP_EMPRESA,
    gestion: APP_GESTION,
    version: APP_VERSION,
    zonaHoraria: Session.getScriptTimeZone(),
    usuario: Session.getActiveUser().getEmail() || 'usuario@contrate.com',
    fechaServidor: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss'),
    webAppUrl: despliegue.datos ? despliegue.datos.url : '',
    despliegueOk: despliegue.exito,
    powerAutomateStaffUrl: urlPowerAutomate,
    outlookRemitente: outlookRemitente
  };
}

/**
 * Normaliza la URL del despliegue web (sin /u/0/, /u/1/, etc.).
 * @param {string} url
 * @returns {string}
 */
function normalizarUrlWebApp_(url) {
  if (!url) {
    return '';
  }

  var normalizada = String(url).trim();
  normalizada = normalizada.replace(/\/macros\/u\/\d+\//i, '/macros/');
  normalizada = normalizada.replace(/\/dev(\?|#|$)/i, '/exec$1');
  return normalizada;
}

/**
 * Obtiene la URL pública del despliegue web activo.
 * @returns {string}
 */
function obtenerUrlWebApp_() {
  var urlServicio = ScriptApp.getService().getUrl();
  if (urlServicio) {
    var urlNormalizada = normalizarUrlWebApp_(urlServicio);
    PropertiesService.getScriptProperties().setProperty(PROPIEDAD_WEB_APP_URL, urlNormalizada);
    return urlNormalizada;
  }

  var urlGuardada = PropertiesService.getScriptProperties().getProperty(PROPIEDAD_WEB_APP_URL);
  return normalizarUrlWebApp_(urlGuardada || '');
}

/**
 * Verifica que exista un despliegue web utilizable.
 * @returns {Object}
 */
function verificarDespliegueWebApp() {
  try {
    var url = obtenerUrlWebApp_();
    if (!url) {
      return {
        exito: false,
        mensaje: 'No se detectó un despliegue web. Cree una implementación tipo "Aplicación web".',
        datos: {
          url: '',
          instrucciones: [
            'Implementar → Nueva implementación → Aplicación web',
            'Ejecutar como: Yo (tu cuenta)',
            'Quién tiene acceso: Cualquier usuario (o Cualquier usuario con cuenta de Google)',
            'Copie la URL que termina en /exec desde el diálogo de implementación'
          ]
        }
      };
    }

    return {
      exito: true,
      mensaje: 'Despliegue web detectado correctamente.',
      datos: {
        url: url,
        instrucciones: [
          'Use siempre la URL que termina en /exec',
          'No comparta enlaces con /u/0/, /u/1/ o /u/2/ en la ruta',
          'Si cambió el código, cree una nueva versión de la implementación'
        ]
      }
    };
  } catch (error) {
    return {
      exito: false,
      mensaje: error.message,
      datos: { url: '', instrucciones: [] }
    };
  }
}

/**
 * Permite guardar manualmente la URL del despliegue si ScriptApp no la devuelve.
 * @param {string} url
 * @returns {Object}
 */
function guardarUrlWebAppManual(url) {
  try {
    url = normalizarUrlWebApp_(String(url || '').trim());
    if (!url || url.indexOf('script.google.com/macros/s/') === -1) {
      throw new Error('URL no válida. Debe ser una URL de Apps Script que termine en /exec');
    }
    if (url.indexOf('/exec') === -1) {
      throw new Error('La URL debe terminar en /exec (no use /dev).');
    }

    PropertiesService.getScriptProperties().setProperty(PROPIEDAD_WEB_APP_URL, url);
    return {
      exito: true,
      mensaje: 'URL de despliegue guardada correctamente.',
      datos: { url: url }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Verifica la conexión entre cliente y servidor.
 * @returns {Object}
 */
function testConexion() {
  return {
    ok: true,
    mensaje: 'Conexión establecida correctamente.',
    timestamp: new Date().toISOString()
  };
}

/**********************
 * BASE DE DATOS
 **********************/

/** Definición de hojas y encabezados obligatorios */
var HOJAS_SISTEMA = {
  CONFIGURACION: ['CLAVE', 'VALOR', 'DESCRIPCION'],
  STAFF: [
    'ID_COLABORADOR', 'NOMBRE', 'FECHA_NACIMIENTO', 'CORREO', 'NOMINA',
    'EMPRESA', 'CARGO', 'CIUDAD', 'RETIRO', 'FECHA_CARGA'
  ],
  MISION: [
    'ID_COLABORADOR', 'NOMBRE', 'FECHA_NACIMIENTO', 'CORREO', 'NOMINA',
    'EMPRESA_CLIENTE', 'RETIRO', 'ESTADO', 'ULTIMO_ENVIO', 'FECHA_CARGA'
  ],
  MISION_ENVIOS: [
    'FECHA', 'ID_COLABORADOR', 'NOMBRE', 'CORREO', 'EMPRESA', 'RESULTADO', 'RESPUESTA'
  ],
  HISTORIAL: [
    'FECHA', 'NOMBRE', 'EMPRESA', 'TIPO', 'ESTADO', 'PLANTILLA', 'MENSAJE', 'DETALLE'
  ],
  PLANTILLAS: [
    'EMPRESA', 'NOMBRE_PLANTILLA', 'FILE_ID', 'URL_IMAGEN', 'ACTIVA',
    'FECHA_ACTUALIZACION', 'USUARIO'
  ],
  MENSAJES: [
    'EMPRESA', 'NOMBRE_MENSAJE', 'MENSAJE', 'ACTIVO', 'FECHA_ACTUALIZACION', 'USUARIO'
  ],
  RETIROS: [
    'ID_COLABORADOR', 'NOMBRE', 'MOTIVO', 'FECHA_RETIRO', 'USUARIO'
  ],
  CARGAS: [
    'EMPRESA', 'TIPO_ARCHIVO', 'REGISTROS_PROCESADOS', 'REGISTROS_STAFF',
    'REGISTROS_MISION', 'FECHA_CARGA', 'USUARIO'
  ]
};

/** Empresas permitidas para carga RH y plantillas STAFF */
var EMPRESAS_CARGA = ['CONTRATE', 'BPO CONTRATE', 'WORK AND TALENT'];

/** Máximo de plantillas activas por empresa */
var MAX_PLANTILLAS_ACTIVAS = 5;

/** Máximo de mensajes activos por empresa */
var MAX_MENSAJES_ACTIVOS = 5;

/** Longitud máxima recomendada del contenido del mensaje */
var MAX_LONGITUD_MENSAJE = 1000;

/** Nombre de la carpeta en Google Drive para plantillas */
var NOMBRE_CARPETA_PLANTILLAS = 'TARJETAS AUTOMATICAS - PLANTILLAS';

/** Clave Script Properties para ID de carpeta de plantillas */
var PROPIEDAD_CARPETA_PLANTILLAS_ID = 'CARPETA_PLANTILLAS_ID';

/** Tamaño máximo de imagen en bytes (5 MB) */
var MAX_TAMANO_IMAGEN = 5 * 1024 * 1024;

/** Nóminas que clasifican como STAFF */
var NOMINAS_STAFF = ['CONTRATE', 'BPO CONTRATE', 'WORK AND TALENT'];

/** Clave CONFIGURACION para URL de Power Automate STAFF */
var CLAVE_POWER_AUTOMATE_STAFF_URL = 'POWER_AUTOMATE_STAFF_URL';

/** Clave CONFIGURACION para cuenta Outlook donde se crean borradores */
var CLAVE_OUTLOOK_REMITENTE_BORRADORES = 'OUTLOOK_REMITENTE_BORRADORES';

/** URL por defecto del flujo Power Automate STAFF */
var URL_POWER_AUTOMATE_STAFF_DEFAULT =
  'https://default2e8802e00b6849d0857f46e74756f9.74.environment.api.powerplatform.com:443/' +
  'powerautomate/automations/direct/workflows/5b650f59229846a091f3892e01f8e0e6/triggers/manual/paths/invoke' +
  '?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=T5kuaiNY6hT_z7wxhmZh15ViVB1dADUEyQsB7gSmbtI';

/** Clave CONFIGURACION — envío automático Misión */
var CLAVE_MISION_ENVIO_AUTO = 'MISION_ENVIO_AUTO_ACTIVO';
var CLAVE_MISION_ENVIO_HORA = 'MISION_ENVIO_HORA';
var CLAVE_POWER_AUTOMATE_MISION_URL = 'POWER_AUTOMATE_MISION_URL';

/** URL por defecto del flujo Power Automate MISIÓN (envío directo) */
var URL_POWER_AUTOMATE_MISION_DEFAULT =
  'https://default2e8802e00b6849d0857f46e74756f9.74.environment.api.powerplatform.com:443/' +
  'powerautomate/automations/direct/workflows/731dd7cd3bfa44f8bc3f160d407cbaca/triggers/manual/paths/invoke' +
  '?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=8UVicVKFptx7S9DPGXPv9n5C51StqcE9TGmrY2Cgoo4';

var HORA_ENVIO_MISION_DEFAULT = '08:00';
var ZONA_HORARIA_MISION = 'America/Bogota';
var MISION_PAGINA_POR_DEFECTO = 10;
var PROPIEDAD_MISION_ULTIMO_ENVIO_DIA = 'MISION_ULTIMO_ENVIO_DIA';
var PROPIEDAD_MISION_ENVIO_PENDIENTE = 'MISION_ENVIO_PENDIENTE';
var PROPIEDAD_MISION_CRON_ULTIMO_LATIDO = 'MISION_CRON_ULTIMO_LATIDO';
var PROPIEDAD_MISION_CRON_ULTIMO_DETALLE = 'MISION_CRON_ULTIMO_DETALLE';
var VENTANA_MINUTOS_ENVIO_MISION = 15;
var MINUTOS_STALE_COLA_CANVAS_MISION_ = 12;

/** Equivalencias de encabezados para mapeo automático */
var EQUIVALENCIAS_ENCABEZADOS = {
  nombre: ['NOMBRE', 'NOMBRE EMPLEADO', 'EMPLEADO', 'NOMBRES', 'NOMBRE COMPLETO'],
  fechaNacimiento: ['F. NACIMIENTO', 'FECHA NACIMIENTO', 'FECHA DE NACIMIENTO', 'NACIMIENTO', 'F_NACIMIENTO'],
  correo: ['CORREO', 'CORREO ELECTRONICO', 'EMAIL', 'E-MAIL', 'CORREO PERSONAL'],
  nomina: ['NOMINA', 'NÓMINA', 'EMPRESA NOMINA'],
  retiro: ['RETIRO', 'FECHA RETIRO', 'F RETIRO', 'FECHA DE RETIRO'],
  aviso: ['AVISO', 'ESTADO', 'ESTADO EMPLEADO', 'ACTIVO', 'SITUACION', 'ESTATUS'],
  cargo: ['CARGO', 'PUESTO', 'CARGO ACTUAL'],
  ciudad: ['CIUDAD', 'MUNICIPIO', 'SEDE']
};

/**
 * Obtiene el ID del Spreadsheet guardado en Script Properties.
 * @returns {string|null}
 */
function obtenerIdSpreadsheet_() {
  return PropertiesService.getScriptProperties().getProperty(PROPIEDAD_SPREADSHEET_ID);
}

/**
 * Guarda el ID del Spreadsheet en Script Properties.
 * @param {string} id
 */
function guardarIdSpreadsheet_(id) {
  PropertiesService.getScriptProperties().setProperty(PROPIEDAD_SPREADSHEET_ID, id);
}

/**
 * Crea un nuevo Google Spreadsheet para el sistema.
 * @returns {Spreadsheet}
 */
function crearSpreadsheetSistema() {
  var ss = SpreadsheetApp.create(NOMBRE_SPREADSHEET);
  guardarIdSpreadsheet_(ss.getId());

  try {
    var email = Session.getActiveUser().getEmail();
    if (email) {
      ss.addEditor(email);
    }
  } catch (permisoError) {
    Logger.log('No se pudo compartir el Spreadsheet: ' + permisoError.message);
  }

  return ss;
}

/**
 * Obtiene el Spreadsheet del sistema o lo crea si no existe.
 * @param {boolean} crearSiFalta
 * @returns {Object} { ss, creado, url }
 */
function resolverSpreadsheet_(crearSiFalta) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) {
    guardarIdSpreadsheet_(ss.getId());
    return { ss: ss, creado: false, url: ss.getUrl() };
  }

  var idGuardado = obtenerIdSpreadsheet_();
  if (idGuardado) {
    try {
      ss = SpreadsheetApp.openById(idGuardado);
      return { ss: ss, creado: false, url: ss.getUrl() };
    } catch (openError) {
      Logger.log('ID guardado inválido, se creará uno nuevo: ' + openError.message);
      if (!crearSiFalta) {
        throw new Error('La base de datos guardada no es accesible. Ejecute Inicializar sistema.');
      }
    }
  }

  if (!crearSiFalta) {
    throw new Error('No existe base de datos. Ejecute Inicializar sistema.');
  }

  ss = crearSpreadsheetSistema();
  return { ss: ss, creado: true, url: ss.getUrl() };
}

/**
 * Retorna el Spreadsheet del sistema (debe existir previamente).
 * @returns {Spreadsheet}
 */
function obtenerSpreadsheet() {
  return resolverSpreadsheet_(false).ss;
}

/**
 * Elimina la hoja en blanco por defecto si ya existen hojas del sistema.
 * @param {Spreadsheet} ss
 */
function eliminarHojaPorDefecto_(ss) {
  var hojas = ss.getSheets();
  if (hojas.length <= 1) {
    return;
  }

  var hojaDefault = hojas[0];
  var nombre = hojaDefault.getName();
  if ((nombre === 'Hoja 1' || nombre === 'Sheet1') && hojaDefault.getLastRow() === 0) {
    ss.deleteSheet(hojaDefault);
  }
}

/**
 * Escribe valores iniciales en CONFIGURACION si solo tiene encabezados.
 * @param {Spreadsheet} ss
 */
function escribirConfiguracionInicial_(ss) {
  var hoja = ss.getSheetByName('CONFIGURACION');
  if (!hoja || hoja.getLastRow() > 1) {
    return;
  }

  var fecha = Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    'dd/MM/yyyy HH:mm:ss'
  );

  var datos = [
    ['SPREADSHEET_ID', ss.getId(), 'Identificador de la base de datos'],
    ['SPREADSHEET_URL', ss.getUrl(), 'URL del archivo en Google Drive'],
    ['VERSION', APP_VERSION, 'Versión del sistema'],
    ['EMPRESA', APP_EMPRESA, 'Nombre de la empresa'],
    ['GESTION', APP_GESTION, 'Nombre de la gestión'],
    ['FECHA_INSTALACION', fecha, 'Fecha de instalación inicial'],
    [
      CLAVE_POWER_AUTOMATE_STAFF_URL,
      URL_POWER_AUTOMATE_STAFF_DEFAULT,
      'URL del flujo Power Automate para borradores Outlook STAFF'
    ],
    [CLAVE_MISION_ENVIO_AUTO, 'false', 'Envío automático diario Misión (true/false)'],
    [CLAVE_MISION_ENVIO_HORA, HORA_ENVIO_MISION_DEFAULT, 'Hora de envío automático Misión (HH:mm)'],
    [
      CLAVE_POWER_AUTOMATE_MISION_URL,
      URL_POWER_AUTOMATE_MISION_DEFAULT,
      'URL del flujo Power Automate para envío directo Misión'
    ]
  ];

  // getRange(fila, columna, numFilas, numColumnas)
  hoja.getRange(2, 1, datos.length, datos[0].length).setValues(datos);
}

/**
 * Escribe encabezados solo si la hoja está completamente vacía.
 * @param {Sheet} hoja
 * @param {string[]} encabezados
 * @returns {boolean}
 */
function escribirEncabezadosSiVacia_(hoja, encabezados) {
  if (hoja.getLastRow() > 0) {
    return false;
  }
  hoja.getRange(1, 1, 1, encabezados.length).setValues([encabezados]);
  hoja.setFrozenRows(1);
  hoja.getRange(1, 1, 1, encabezados.length).setFontWeight('bold');
  return true;
}

/**
 * Valida que la fila 1 coincida con los encabezados esperados.
 * @param {Sheet} hoja
 * @param {string[]} encabezadosEsperados
 * @returns {Object}
 */
function validarEncabezadosHoja_(hoja, encabezadosEsperados) {
  if (hoja.getLastRow() === 0) {
    return { valido: true, mensaje: 'Hoja vacía, pendiente de encabezados.' };
  }

  var encabezadosActuales = hoja.getRange(1, 1, 1, encabezadosEsperados.length).getValues()[0];
  for (var i = 0; i < encabezadosEsperados.length; i++) {
    var actual = String(encabezadosActuales[i] || '').trim().toUpperCase();
    var esperado = String(encabezadosEsperados[i]).trim().toUpperCase();
    if (actual !== esperado) {
      return {
        valido: false,
        mensaje: 'Encabezado incorrecto en columna ' + (i + 1) + ': se esperaba "' + esperado + '".'
      };
    }
  }
  return { valido: true, mensaje: 'Estructura correcta.' };
}

/**
 * Verifica y crea las hojas requeridas del sistema.
 * Crea el Google Spreadsheet automáticamente si no existe.
 * No elimina información existente.
 * @returns {Object}
 */
function inicializarBaseDeDatos() {
  var resultado = {
    exito: true,
    hojasCreadas: [],
    encabezadosEscritos: [],
    advertencias: [],
    spreadsheetCreado: false,
    spreadsheetUrl: '',
    spreadsheetId: ''
  };

  try {
    var resolucion = resolverSpreadsheet_(true);
    var ss = resolucion.ss;
    resultado.spreadsheetCreado = resolucion.creado;
    resultado.spreadsheetUrl = resolucion.url;
    resultado.spreadsheetId = ss.getId();

    for (var nombreHoja in HOJAS_SISTEMA) {
      if (!HOJAS_SISTEMA.hasOwnProperty(nombreHoja)) {
        continue;
      }

      var encabezados = HOJAS_SISTEMA[nombreHoja];
      var hoja = ss.getSheetByName(nombreHoja);

      if (!hoja) {
        hoja = ss.insertSheet(nombreHoja);
        resultado.hojasCreadas.push(nombreHoja);
      }

      if (escribirEncabezadosSiVacia_(hoja, encabezados)) {
        resultado.encabezadosEscritos.push(nombreHoja);
      } else {
        var validacion = validarEncabezadosHoja_(hoja, encabezados);
        if (!validacion.valido) {
          resultado.advertencias.push(nombreHoja + ': ' + validacion.mensaje);
        }
      }
    }

    eliminarHojaPorDefecto_(ss);
    escribirConfiguracionInicial_(ss);
  } catch (error) {
    resultado.exito = false;
    resultado.advertencias.push(error.message);
  }

  return resultado;
}

/**
 * Valida que todas las hojas obligatorias existan.
 * @returns {Object}
 */
function validarEstructura() {
  var hojasFaltantes = [];

  try {
    var ss = obtenerSpreadsheet();

    for (var nombreHoja in HOJAS_SISTEMA) {
      if (!HOJAS_SISTEMA.hasOwnProperty(nombreHoja)) {
        continue;
      }
      if (!ss.getSheetByName(nombreHoja)) {
        hojasFaltantes.push(nombreHoja);
      }
    }
  } catch (error) {
    return {
      exito: false,
      hojasFaltantes: hojasFaltantes,
      error: error.message
    };
  }

  return {
    exito: hojasFaltantes.length === 0,
    hojasFaltantes: hojasFaltantes
  };
}

/**
 * Inserta un registro en la hoja HISTORIAL.
 * @param {string} nombre
 * @param {string} empresa
 * @param {string} tipo
 * @param {string} estado
 * @param {string} plantilla
 * @param {string} mensaje
 * @param {string} detalle
 */
function registrarHistorial(nombre, empresa, tipo, estado, plantilla, mensaje, detalle) {
  try {
    var ss = obtenerSpreadsheet();
    var hoja = ss.getSheetByName('HISTORIAL');

    if (!hoja) {
      throw new Error('La hoja HISTORIAL no existe. Ejecute inicializarBaseDeDatos().');
    }

    var fecha = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone(),
      'dd/MM/yyyy HH:mm:ss'
    );

    hoja.appendRow([
      fecha,
      nombre || '',
      empresa || '',
      tipo || '',
      estado || '',
      plantilla || '',
      mensaje || '',
      detalle || ''
    ]);
  } catch (error) {
    Logger.log('Error en registrarHistorial: ' + error.message);
    throw error;
  }
}

/**
 * Genera un identificador único MD5 para un colaborador.
 * @param {string} nombre
 * @param {string} fechaNacimiento
 * @param {string} nomina
 * @returns {string}
 */
function generarIdColaborador(nombre, fechaNacimiento, nomina) {
  var texto = [
    String(nombre || '').trim().toUpperCase(),
    String(fechaNacimiento || '').trim(),
    String(nomina || '').trim()
  ].join('|');

  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.MD5,
    texto,
    Utilities.Charset.UTF_8
  );

  return digest.map(function (byte) {
    var valor = byte < 0 ? byte + 256 : byte;
    return ('0' + valor.toString(16)).slice(-2);
  }).join('');
}

/**
 * Ejecuta el proceso completo de instalación de la base de datos.
 * @returns {Object}
 */
function ejecutarInstalacion() {
  var resultado = {
    exito: false,
    mensaje: '',
    hojasCreadas: [],
    encabezadosEscritos: [],
    hojasFaltantes: [],
    advertencias: [],
    spreadsheetCreado: false,
    spreadsheetUrl: '',
    spreadsheetId: ''
  };

  try {
    var init = inicializarBaseDeDatos();
    resultado.hojasCreadas = init.hojasCreadas || [];
    resultado.encabezadosEscritos = init.encabezadosEscritos || [];
    resultado.advertencias = init.advertencias || [];
    resultado.spreadsheetCreado = init.spreadsheetCreado || false;
    resultado.spreadsheetUrl = init.spreadsheetUrl || '';
    resultado.spreadsheetId = init.spreadsheetId || '';

    if (!init.exito) {
      resultado.mensaje = init.advertencias.join(' ') || 'Error al inicializar la base de datos.';
      Logger.log(JSON.stringify(resultado));
      return resultado;
    }

    var validacion = validarEstructura();
    resultado.hojasFaltantes = validacion.hojasFaltantes || [];

    if (!validacion.exito) {
      resultado.mensaje = 'Faltan hojas: ' + resultado.hojasFaltantes.join(', ');
      Logger.log(JSON.stringify(resultado));
      return resultado;
    }

    if (resultado.spreadsheetCreado) {
      resultado.mensaje = 'Base de datos creada en Google Sheets correctamente.';
    } else if (resultado.advertencias.length > 0) {
      resultado.exito = true;
      resultado.mensaje = 'Instalación completada con advertencias de estructura.';
    } else {
      resultado.exito = true;
      resultado.mensaje = 'Instalación completada correctamente.';
    }

    try {
      registrarHistorial(
        'Sistema',
        APP_EMPRESA,
        'INSTALACION',
        'EXITO',
        '',
        '',
        'Hojas creadas: ' + (resultado.hojasCreadas.length ? resultado.hojasCreadas.join(', ') : 'ninguna')
      );
    } catch (historialError) {
      resultado.advertencias.push('No se pudo registrar en HISTORIAL: ' + historialError.message);
    }

    Logger.log('Instalación exitosa: ' + JSON.stringify(resultado));
  } catch (error) {
    resultado.exito = false;
    resultado.mensaje = error.message;
    Logger.log('Error en ejecutarInstalacion: ' + error.message);
  }

  return resultado;
}

/**********************
 * DASHBOARD
 **********************/

/**
 * Retorna los KPI del dashboard.
 * @returns {Object}
 */
function getDashboardData() {
  try {
    var staffDash = actualizarDashboardStaff();
    var totalStaff = staffDash.exito && staffDash.datos ? staffDash.datos.total : 0;

    var misionDash = obtenerResumenMisionDashboard_();

    return {
      cumpleanosStaffHoy: totalStaff,
      cumpleanosMisionHoy: misionDash.cumpleanosHoy,
      borradoresPendientes: 0,
      correosEnviadosHoy: misionDash.enviosHoy,
      errores: misionDash.erroresHoy,
      actualizado: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm')
    };
  } catch (error) {
    Logger.log('Error en getDashboardData: ' + error.message);
    return {
      cumpleanosStaffHoy: 0,
      cumpleanosMisionHoy: 0,
      borradoresPendientes: 0,
      correosEnviadosHoy: 0,
      errores: 1,
      actualizado: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm')
    };
  }
}

/**********************
 * CARGA RH
 **********************/

/**
 * Normaliza texto: mayúsculas, sin tildes, espacios unificados.
 * @param {string} texto
 * @returns {string}
 */
function normalizarTexto(texto) {
  return String(texto || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Retorna el nombre canónico de empresa según texto normalizado.
 * @param {string} empresa
 * @returns {string}
 */
function obtenerEmpresaCanonica_(empresa) {
  var normalizada = normalizarTexto(empresa);
  for (var i = 0; i < EMPRESAS_CARGA.length; i++) {
    if (normalizarTexto(EMPRESAS_CARGA[i]) === normalizada) {
      return EMPRESAS_CARGA[i];
    }
  }
  return empresa;
}

/**
 * Valida que la empresa pertenezca al catálogo permitido.
 * @param {string} empresa
 */
function validarEmpresaCarga_(empresa) {
  var canonica = obtenerEmpresaCanonica_(empresa);
  if (EMPRESAS_CARGA.indexOf(canonica) === -1) {
    throw new Error('Empresa no válida. Seleccione CONTRATE, BPO CONTRATE o WORK AND TALENT.');
  }
  return canonica;
}

/**
 * Obtiene el email del usuario activo.
 * @returns {string}
 */
function obtenerUsuario_() {
  return Session.getActiveUser().getEmail() || 'usuario@contrate.com';
}

/**
 * Obtiene fecha/hora formateada para registros.
 * @returns {string}
 */
function obtenerFechaHora_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
}

/**
 * Convierte distintos formatos de fecha a dd/MM/yyyy.
 * @param {*} valor
 * @returns {string}
 */
function convertirFecha(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'dd/MM/yyyy');
  }

  if (valor === null || valor === undefined || valor === '') {
    return '';
  }

  if (typeof valor === 'number' && valor > 20000) {
    var fechaExcel = new Date(Math.round((valor - 25569) * 86400 * 1000));
    if (!isNaN(fechaExcel.getTime())) {
      return Utilities.formatDate(fechaExcel, Session.getScriptTimeZone(), 'dd/MM/yyyy');
    }
  }

  var texto = String(valor).trim();
  if (!texto) {
    return '';
  }

  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(texto)) {
    return texto;
  }

  if (/^\d{4}-\d{2}-\d{2}/.test(texto)) {
    var partesIso = texto.substring(0, 10).split('-');
    return partesIso[2] + '/' + partesIso[1] + '/' + partesIso[0];
  }

  var intento = new Date(texto);
  if (!isNaN(intento.getTime())) {
    return Utilities.formatDate(intento, Session.getScriptTimeZone(), 'dd/MM/yyyy');
  }

  return texto;
}

/**
 * Mapea encabezados del archivo a campos internos.
 * @param {Array} encabezados
 * @returns {Object}
 */
function mapearEncabezados(encabezados) {
  var mapa = {};
  var faltantesOpcionales = [];

  for (var campo in EQUIVALENCIAS_ENCABEZADOS) {
    if (!EQUIVALENCIAS_ENCABEZADOS.hasOwnProperty(campo)) {
      continue;
    }
    mapa[campo] = -1;
    var aliasLista = EQUIVALENCIAS_ENCABEZADOS[campo];

    for (var c = 0; c < encabezados.length; c++) {
      var encNorm = normalizarTexto(encabezados[c]);
      for (var a = 0; a < aliasLista.length; a++) {
        if (encNorm === normalizarTexto(aliasLista[a])) {
          mapa[campo] = c;
          break;
        }
      }
      if (mapa[campo] !== -1) {
        break;
      }
    }
  }

  return mapa;
}

/**
 * Valida que existan las columnas obligatorias en el mapa.
 * @param {Object} mapa
 * @returns {Object}
 */
function validarColumnasObligatorias(mapa) {
  var obligatorias = ['nombre', 'fechaNacimiento', 'correo', 'nomina'];
  var etiquetas = {
    nombre: 'NOMBRE',
    fechaNacimiento: 'FECHA NACIMIENTO',
    correo: 'CORREO',
    nomina: 'NOMINA'
  };
  var faltantes = [];

  for (var i = 0; i < obligatorias.length; i++) {
    var clave = obligatorias[i];
    if (mapa[clave] === undefined || mapa[clave] < 0) {
      faltantes.push(etiquetas[clave]);
    }
  }

  return {
    valido: faltantes.length === 0,
    columnasFaltantes: faltantes
  };
}

/**
 * Clasifica un colaborador según el valor de NOMINA.
 * @param {string} nomina
 * @returns {string} STAFF | MISION
 */
function clasificarEmpleado(nomina) {
  var nominaNorm = normalizarTexto(nomina);
  for (var i = 0; i < NOMINAS_STAFF.length; i++) {
    if (nominaNorm === normalizarTexto(NOMINAS_STAFF[i])) {
      return 'STAFF';
    }
  }
  return 'MISION';
}

/**
 * Detecta delimitador CSV (coma o punto y coma).
 * @param {string} texto
 * @returns {string}
 */
function detectarDelimitadorCSV_(texto) {
  var primeraLinea = String(texto).split(/\r?\n/)[0] || '';
  var comas = (primeraLinea.match(/,/g) || []).length;
  var puntos = (primeraLinea.match(/;/g) || []).length;
  return puntos > comas ? ';' : ',';
}

/**
 * Procesa archivo CSV desde base64.
 * @param {string} contenidoBase64
 * @returns {Object}
 */
function procesarCSV(contenidoBase64) {
  try {
    var bytes = Utilities.base64Decode(contenidoBase64);
    var texto = Utilities.newBlob(bytes).getDataAsString('UTF-8');

    if (!texto || texto.trim() === '') {
      try {
        texto = Utilities.newBlob(bytes).getDataAsString('ISO-8859-1');
      } catch (e) {
        texto = '';
      }
    }

    if (!texto || texto.trim() === '') {
      return { exito: false, mensaje: 'El archivo CSV está vacío.', datos: [] };
    }

    var delimitador = detectarDelimitadorCSV_(texto);
    var datos = Utilities.parseCsv(texto, delimitador);

    return { exito: true, mensaje: 'CSV procesado.', datos: datos, tipoArchivo: 'CSV' };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: [], errores: [error.message] };
  }
}

/**
 * Elimina archivos temporales de Drive.
 * @param {Array<string>} ids
 */
function limpiarArchivosTemporales_(ids) {
  if (!ids || !ids.length) {
    return;
  }
  for (var i = 0; i < ids.length; i++) {
    if (!ids[i]) {
      continue;
    }
    try {
      if (typeof Drive !== 'undefined' && Drive.Files) {
        Drive.Files.remove(ids[i]);
      }
    } catch (e1) {
      try {
        DriveApp.getFileById(ids[i]).setTrashed(true);
      } catch (e2) {
        Logger.log('No se pudo eliminar temporal ' + ids[i] + ': ' + e2.message);
      }
    }
  }
}

/**
 * Procesa archivo XLSX mediante conversión temporal en Drive.
 * Requiere activar el servicio avanzado "Drive API" en el proyecto.
 * @param {string} contenidoBase64
 * @param {string} nombreArchivo
 * @returns {Object}
 */
function procesarXLSX(contenidoBase64, nombreArchivo) {
  var idsTemporales = [];

  try {
    if (typeof Drive === 'undefined' || !Drive.Files) {
      throw new Error(
        'Para archivos XLSX active el servicio avanzado Drive API en el editor de Apps Script ' +
        '(Servicios > Drive API). Alternativamente, cargue el archivo en formato CSV.'
      );
    }

    var blob = Utilities.newBlob(
      Utilities.base64Decode(contenidoBase64),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      nombreArchivo
    );

    var recurso = {
      title: 'TEMP_CARGA_' + new Date().getTime(),
      mimeType: MimeType.GOOGLE_SHEETS
    };

    var archivo = Drive.Files.insert(recurso, blob, { convert: true });
    idsTemporales.push(archivo.id);

    var ssTemp = SpreadsheetApp.openById(archivo.id);
    var hoja = ssTemp.getSheets()[0];
    var datos = hoja.getDataRange().getValues();

    if (!datos || datos.length === 0) {
      return { exito: false, mensaje: 'El archivo Excel está vacío.', datos: [] };
    }

    return { exito: true, mensaje: 'XLSX procesado.', datos: datos, tipoArchivo: 'XLSX' };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: [], errores: [error.message] };
  } finally {
    limpiarArchivosTemporales_(idsTemporales);
  }
}

/**
 * Identifica extensión y delega el procesamiento del archivo.
 * @param {string} contenidoBase64
 * @param {string} nombreArchivo
 * @returns {Object}
 */
function procesarArchivo(contenidoBase64, nombreArchivo) {
  var extension = String(nombreArchivo || '').split('.').pop().toLowerCase();

  if (extension === 'csv') {
    return procesarCSV(contenidoBase64);
  }
  if (extension === 'xlsx') {
    return procesarXLSX(contenidoBase64, nombreArchivo);
  }

  return {
    exito: false,
    mensaje: 'Formato no soportado. Utilice CSV o XLSX.',
    datos: []
  };
}

/**
 * Extrae valor de fila según índice del mapa.
 * @param {Array} fila
 * @param {Object} mapa
 * @param {string} campo
 * @returns {string}
 */
function obtenerValorFila_(fila, mapa, campo) {
  var indice = mapa[campo];
  if (indice === undefined || indice < 0) {
    return '';
  }
  return String(fila[indice] === undefined || fila[indice] === null ? '' : fila[indice]).trim();
}

/**
 * Puntaje de completitud para elegir el mejor registro entre duplicados.
 * @param {Object} reg
 * @returns {number}
 */
function puntajeCalidadRegistroCarga_(reg) {
  var puntos = 0;
  if (reg.correo) {
    puntos += 20;
  }
  if (reg.fechaNac) {
    puntos += 10;
  }
  if (reg.nomina) {
    puntos += 5;
  }
  if (reg.cargo) {
    puntos += 3;
  }
  if (reg.ciudad) {
    puntos += 3;
  }
  if (!reg.retiro) {
    puntos += 2;
  }
  if (reg.aviso) {
    puntos += 1;
  }
  return puntos;
}

/**
 * Construye objeto intermedio desde una fila del archivo.
 * @param {Array} fila
 * @param {Object} mapa
 * @returns {Object}
 */
function registroIntermedioDesdeFila_(fila, mapa) {
  return {
    nombre: obtenerValorFila_(fila, mapa, 'nombre'),
    fechaNac: convertirFecha(obtenerValorFila_(fila, mapa, 'fechaNacimiento')),
    correo: obtenerValorFila_(fila, mapa, 'correo'),
    nomina: obtenerValorFila_(fila, mapa, 'nomina'),
    retiro: convertirFecha(obtenerValorFila_(fila, mapa, 'retiro')),
    cargo: obtenerValorFila_(fila, mapa, 'cargo'),
    ciudad: obtenerValorFila_(fila, mapa, 'ciudad'),
    aviso: obtenerValorFila_(fila, mapa, 'aviso')
  };
}

/**
 * Transforma filas del archivo en registros STAFF y MISIÓN.
 * @param {Array<Array>} datos
 * @param {Object} mapa
 * @param {string} empresa
 * @param {string} fechaCarga
 * @returns {Object}
 */
function transformarRegistros_(datos, mapa, empresa, fechaCarga) {
  var staff = [];
  var mision = [];
  var porId = {};

  for (var r = 1; r < datos.length; r++) {
    var fila = datos[r];
    if (!fila || fila.join('').trim() === '') {
      continue;
    }

    var reg = registroIntermedioDesdeFila_(fila, mapa);
    if (!reg.nombre) {
      continue;
    }

    var id = generarIdColaborador(reg.nombre, reg.fechaNac, reg.nomina);
    reg.id = id;

    if (porId[id]) {
      if (puntajeCalidadRegistroCarga_(reg) > puntajeCalidadRegistroCarga_(porId[id])) {
        porId[id] = reg;
      }
      continue;
    }

    porId[id] = reg;
  }

  for (var clave in porId) {
    if (!porId.hasOwnProperty(clave)) {
      continue;
    }

    var item = porId[clave];
    if (clasificarEmpleado(item.nomina) === 'STAFF') {
      staff.push([
        item.id, item.nombre, item.fechaNac, item.correo, item.nomina,
        empresa, item.cargo, item.ciudad, item.retiro, fechaCarga
      ]);
    } else {
      var estado = determinarEstadoMision_(item.retiro, item.aviso);
      mision.push([
        item.id, item.nombre, item.fechaNac, item.correo, item.nomina,
        empresa, item.retiro, estado, '', fechaCarga
      ]);
    }
  }

  return {
    staff: staff,
    mision: mision,
    registrosProcesados: staff.length + mision.length,
    errores: []
  };
}

/**
 * Elimina registros de una hoja filtrando por valor de columna.
 * @param {string} nombreHoja
 * @param {number} indiceColumna - base 1
 * @param {string} empresa
 * @returns {number}
 */
function eliminarRegistrosPorEmpresa_(nombreHoja, indiceColumna, empresa) {
  var hoja = obtenerSpreadsheet().getSheetByName(nombreHoja);
  if (!hoja) {
    throw new Error('No existe la hoja ' + nombreHoja);
  }

  var ultimaFila = hoja.getLastRow();
  if (ultimaFila <= 1) {
    return 0;
  }

  var ultimaCol = hoja.getLastColumn();
  var datos = leerFilasDatos_(hoja, ultimaCol);
  var empresaNorm = normalizarTexto(empresa);
  var conservar = [];
  var eliminados = 0;

  for (var i = 0; i < datos.length; i++) {
    if (normalizarTexto(datos[i][indiceColumna - 1]) === empresaNorm) {
      eliminados++;
    } else {
      conservar.push(datos[i]);
    }
  }

  // getRange(fila, columna, numFilas, numColumnas) — el 3er argumento es cantidad de filas, no fila final.
  hoja.getRange(2, 1, datos.length, ultimaCol).clearContent();
  if (conservar.length > 0) {
    hoja.getRange(2, 1, conservar.length, conservar[0].length).setValues(conservar);
  }

  return eliminados;
}

/**
 * Guarda registros STAFF reemplazando la base de la empresa.
 * @param {string} empresa
 * @param {Array<Array>} registros
 * @param {string} fechaCarga
 * @returns {Object}
 */
function guardarStaff(empresa, registros, fechaCarga) {
  try {
    eliminarRegistrosPorEmpresa_('STAFF', 6, empresa);

    if (!registros || registros.length === 0) {
      return { exito: true, insertados: 0 };
    }

    var hoja = obtenerSpreadsheet().getSheetByName('STAFF');
    var filaInicio = hoja.getLastRow() <= 1 ? 2 : hoja.getLastRow() + 1;
    // getRange(fila, columna, numFilas, numColumnas)
    hoja.getRange(filaInicio, 1, registros.length, registros[0].length).setValues(registros);

    return { exito: true, insertados: registros.length };
  } catch (error) {
    return { exito: false, mensaje: error.message, insertados: 0 };
  }
}

/**
 * Guarda registros MISIÓN reemplazando la base de la empresa.
 * @param {string} empresa
 * @param {Array<Array>} registros
 * @param {string} fechaCarga
 * @returns {Object}
 */
function guardarMision(empresa, registros, fechaCarga) {
  try {
    eliminarRegistrosPorEmpresa_('MISION', 6, empresa);

    if (!registros || registros.length === 0) {
      return { exito: true, insertados: 0 };
    }

    asegurarEstructuraMision_();
    var hoja = obtenerSpreadsheet().getSheetByName('MISION');
    var filaInicio = hoja.getLastRow() <= 1 ? 2 : hoja.getLastRow() + 1;
    // getRange(fila, columna, numFilas, numColumnas)
    hoja.getRange(filaInicio, 1, registros.length, registros[0].length).setValues(registros);

    return { exito: true, insertados: registros.length };
  } catch (error) {
    return { exito: false, mensaje: error.message, insertados: 0 };
  }
}

/**
 * Asegura que la hoja CARGAS exista con encabezados actualizados.
 * @returns {Sheet}
 */
function asegurarHojaCargas_() {
  var ss = obtenerSpreadsheet();
  var esperados = HOJAS_SISTEMA.CARGAS;
  var hoja = ss.getSheetByName('CARGAS');

  if (!hoja) {
    hoja = ss.insertSheet('CARGAS');
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
    return hoja;
  }

  if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
    return hoja;
  }

  var actual = normalizarTexto(hoja.getRange(1, 2).getValue());
  if (actual === 'REGISTROS' || hoja.getLastColumn() < esperados.length) {
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
  }

  return hoja;
}

/**
 * Convierte valores de celda a texto seguro para JSON del cliente.
 * @param {*} valor
 * @returns {string|number}
 */
function formatearCeldaParaJson_(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return '';
  }
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
  }
  if (typeof valor === 'number') {
    return valor;
  }
  return String(valor);
}

/**
 * Lee filas de datos de una hoja (sin encabezado).
 * @param {Sheet} hoja
 * @param {number} numColumnas
 * @returns {Array<Array>}
 */
function leerFilasDatos_(hoja, numColumnas) {
  var ultimaFila = hoja.getLastRow();
  if (ultimaFila <= 1) {
    return [];
  }
  var numFilas = ultimaFila - 1;
  var numCols = Math.max(numColumnas, hoja.getLastColumn());
  return hoja.getRange(2, 1, numFilas, numCols).getValues();
}

/**
 * Acumula cargas leyendo solo columnas de empresa y fecha (más rápido).
 * @param {Spreadsheet} ss
 * @param {string} nombreHoja
 * @param {number} colEmpresa
 * @param {number} colFecha
 * @param {boolean} esStaff
 * @param {Object} mapaCargas
 */
function acumularCargasDesdeHoja_(ss, nombreHoja, colEmpresa, colFecha, esStaff, mapaCargas) {
  var hoja = ss.getSheetByName(nombreHoja);
  if (!hoja || hoja.getLastRow() <= 1) {
    return;
  }

  var numFilas = hoja.getLastRow() - 1;
  var colEmpresas = hoja.getRange(2, colEmpresa, numFilas, 1).getValues();
  var colFechas = hoja.getRange(2, colFecha, numFilas, 1).getValues();

  for (var i = 0; i < colEmpresas.length; i++) {
    var empresa = String(colEmpresas[i][0] || '').trim();
    var fecha = formatearCeldaParaJson_(colFechas[i][0]);
    if (!empresa || !fecha) {
      continue;
    }

    var clave = normalizarTexto(empresa) + '|' + fecha;
    if (!mapaCargas[clave]) {
      mapaCargas[clave] = {
        empresa: empresa,
        fecha: fecha,
        staff: 0,
        mision: 0
      };
    }

    if (esStaff) {
      mapaCargas[clave].staff++;
    } else {
      mapaCargas[clave].mision++;
    }
  }
}

/**
 * Reconstruye el historial de CARGAS a partir de STAFF y MISIÓN si está vacío.
 * @returns {Object}
 */
function sincronizarHistorialCargas() {
  var resultado = { exito: false, mensaje: '', registros: 0 };

  try {
    var hojaCargas = asegurarHojaCargas_();
    if (hojaCargas.getLastRow() > 1) {
      resultado.exito = true;
      resultado.mensaje = 'El historial ya contiene registros.';
      return resultado;
    }

    var ss = obtenerSpreadsheet();
    var mapaCargas = {};

    acumularCargasDesdeHoja_(ss, 'STAFF', 6, 10, true, mapaCargas);
    acumularCargasDesdeHoja_(ss, 'MISION', 6, 8, false, mapaCargas);

    var filas = [];
    for (var clave in mapaCargas) {
      if (!mapaCargas.hasOwnProperty(clave)) {
        continue;
      }
      var carga = mapaCargas[clave];
      filas.push([
        carga.empresa,
        'SINCRONIZADO',
        carga.staff + carga.mision,
        carga.staff,
        carga.mision,
        carga.fecha,
        obtenerUsuario_()
      ]);
    }

    if (filas.length > 0) {
      hojaCargas.getRange(2, 1, filas.length, filas[0].length).setValues(filas);
    }

    resultado.exito = true;
    resultado.registros = filas.length;
    resultado.mensaje = filas.length > 0
      ? 'Historial sincronizado: ' + filas.length + ' registro(s).'
      : 'No hay datos en STAFF/MISIÓN para sincronizar.';
  } catch (error) {
    resultado.mensaje = error.message;
    Logger.log('Error sincronizarHistorialCargas: ' + error.message);
  }

  return resultado;
}

/**
 * Registra una carga en la hoja CARGAS.
 * @param {string} empresa
 * @param {string} tipoArchivo
 * @param {number} procesados
 * @param {number} staff
 * @param {number} mision
 * @returns {Object}
 */
function registrarCarga(empresa, tipoArchivo, procesados, staff, mision) {
  try {
    var hoja = asegurarHojaCargas_();
    var fila = [
      empresa,
      tipoArchivo,
      procesados,
      staff,
      mision,
      obtenerFechaHora_(),
      obtenerUsuario_()
    ];
    var filaDestino = hoja.getLastRow() <= 1 ? 2 : hoja.getLastRow() + 1;
    hoja.getRange(filaDestino, 1, 1, fila.length).setValues([fila]);
    return { exito: true };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Retorna el historial de cargas registradas.
 * @returns {Object}
 */
function obtenerHistorialCargas() {
  try {
    var hoja = asegurarHojaCargas_();
    var ultimaFila = hoja.getLastRow();

    if (ultimaFila <= 1) {
      return { exito: true, cargas: [], requiereSincronizacion: true };
    }

    var numCols = HOJAS_SISTEMA.CARGAS.length;
    var encabezados = hoja.getRange(1, 1, 1, numCols).getValues()[0];
    var formatoNuevo = normalizarTexto(encabezados[1]) === 'TIPO_ARCHIVO';
    var colsLeer = formatoNuevo ? numCols : Math.min(4, hoja.getLastColumn());
    var datos = leerFilasDatos_(hoja, colsLeer);
    var cargas = [];

    for (var i = datos.length - 1; i >= 0; i--) {
      var fila = datos[i];
      if (String(fila[0] || '').trim() === '') {
        continue;
      }

      if (formatoNuevo) {
        cargas.push({
          empresa: formatearCeldaParaJson_(fila[0]),
          tipoArchivo: formatearCeldaParaJson_(fila[1]),
          registrosProcesados: formatearCeldaParaJson_(fila[2]),
          staff: formatearCeldaParaJson_(fila[3]),
          mision: formatearCeldaParaJson_(fila[4]),
          fecha: formatearCeldaParaJson_(fila[5]),
          usuario: formatearCeldaParaJson_(fila[6])
        });
      } else {
        cargas.push({
          empresa: formatearCeldaParaJson_(fila[0]),
          tipoArchivo: 'N/D',
          registrosProcesados: formatearCeldaParaJson_(fila[1]),
          staff: '',
          mision: '',
          fecha: formatearCeldaParaJson_(fila[2]),
          usuario: formatearCeldaParaJson_(fila[3])
        });
      }
    }

    return { exito: true, cargas: cargas, requiereSincronizacion: false };
  } catch (error) {
    Logger.log('Error obtenerHistorialCargas: ' + error.message);
    return { exito: false, mensaje: error.message, cargas: [] };
  }
}

/**
 * Elimina la base cargada para una empresa en STAFF y MISIÓN.
 * @param {string} empresa
 * @returns {Object}
 */
function eliminarBaseEmpresa(empresa) {
  var resultado = {
    exito: false,
    mensaje: '',
    staffEliminados: 0,
    misionEliminados: 0
  };

  try {
    empresa = validarEmpresaCarga_(empresa);
    resultado.staffEliminados = eliminarRegistrosPorEmpresa_('STAFF', 6, empresa);
    resultado.misionEliminados = eliminarRegistrosPorEmpresa_('MISION', 6, empresa);

    registrarHistorial(
      'Carga RH',
      empresa,
      'ELIMINACION',
      'EXITO',
      '',
      '',
      'Staff eliminados: ' + resultado.staffEliminados +
      ', Misión eliminados: ' + resultado.misionEliminados
    );

    resultado.exito = true;
    resultado.mensaje = 'Base eliminada correctamente para ' + empresa + '.';
  } catch (error) {
    resultado.mensaje = error.message;
    try {
      registrarHistorial('Carga RH', empresa || '', 'ELIMINACION', 'ERROR', '', '', error.message);
    } catch (e) {
      Logger.log(e.message);
    }
  }

  return resultado;
}

/**
 * Punto de entrada: recibe archivo en base64 y procesa la carga masiva.
 * @param {string} nombreArchivo
 * @param {string} contenidoBase64
 * @param {string} empresa
 * @returns {Object}
 */
function subirArchivo(nombreArchivo, contenidoBase64, empresa) {
  var resultado = {
    exito: false,
    mensaje: '',
    registrosProcesados: 0,
    staff: 0,
    mision: 0,
    errores: []
  };

  try {
    if (!nombreArchivo || !contenidoBase64) {
      throw new Error('Debe seleccionar un archivo válido.');
    }

    empresa = validarEmpresaCarga_(empresa);
    var fechaCarga = obtenerFechaHora_();

    var parseado = procesarArchivo(contenidoBase64, nombreArchivo);
    if (!parseado.exito) {
      throw new Error(parseado.mensaje || 'No se pudo procesar el archivo.');
    }

    var datos = parseado.datos;
    if (!datos || datos.length < 2) {
      throw new Error('El archivo no contiene registros para procesar.');
    }

    var mapa = mapearEncabezados(datos[0]);
    var validacion = validarColumnasObligatorias(mapa);
    if (!validacion.valido) {
      throw new Error('Columnas obligatorias faltantes: ' + validacion.columnasFaltantes.join(', '));
    }

    var transformado = transformarRegistros_(datos, mapa, empresa, fechaCarga);
    resultado.errores = transformado.errores;

    var resStaff = guardarStaff(empresa, transformado.staff, fechaCarga);
    if (!resStaff.exito) {
      throw new Error(resStaff.mensaje || 'Error al guardar STAFF.');
    }

    var resMision = guardarMision(empresa, transformado.mision, fechaCarga);
    if (!resMision.exito) {
      throw new Error(resMision.mensaje || 'Error al guardar MISIÓN.');
    }

    resultado.registrosProcesados = transformado.registrosProcesados;
    resultado.staff = resStaff.insertados;
    resultado.mision = resMision.insertados;

    var resCarga = registrarCarga(
      empresa,
      parseado.tipoArchivo || 'CSV',
      resultado.registrosProcesados,
      resultado.staff,
      resultado.mision
    );
    if (!resCarga.exito) {
      throw new Error(resCarga.mensaje || 'No se pudo registrar la carga en el historial.');
    }

    registrarHistorial(
      'Carga RH',
      empresa,
      'CARGA',
      'EXITO',
      '',
      parseado.tipoArchivo || '',
      'Procesados: ' + resultado.registrosProcesados +
      ', Staff: ' + resultado.staff + ', Misión: ' + resultado.mision
    );

    resultado.exito = true;
    resultado.mensaje = 'Carga completada correctamente.';
  } catch (error) {
    resultado.mensaje = error.message;
    resultado.errores.push(error.message);
    try {
      registrarHistorial(
        'Carga RH',
        empresa || '',
        'CARGA',
        'ERROR',
        '',
        nombreArchivo || '',
        error.message
      );
    } catch (e) {
      Logger.log(e.message);
    }
  }

  return resultado;
}

/**
 * Retorna empresas disponibles para el selector del frontend.
 * @returns {Object}
 */
function obtenerEmpresasCarga() {
  return { exito: true, empresas: EMPRESAS_CARGA };
}

/**********************
 * PLANTILLAS
 **********************/

/**
 * Asegura estructura de la hoja PLANTILLAS.
 * @returns {Sheet}
 */
function asegurarHojaPlantillas_() {
  var ss = obtenerSpreadsheet();
  var esperados = HOJAS_SISTEMA.PLANTILLAS;
  var hoja = ss.getSheetByName('PLANTILLAS');

  if (!hoja) {
    hoja = ss.insertSheet('PLANTILLAS');
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
    return hoja;
  }

  var colFileId = normalizarTexto(hoja.getRange(1, 3).getValue());
  if (hoja.getLastRow() === 0 || colFileId !== 'FILE_ID') {
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
  }

  return hoja;
}

/**
 * Obtiene o crea la carpeta de plantillas en Google Drive.
 * @returns {Folder}
 */
function obtenerCarpetaPlantillas() {
  var props = PropertiesService.getScriptProperties();
  var idGuardado = props.getProperty(PROPIEDAD_CARPETA_PLANTILLAS_ID);

  if (idGuardado) {
    try {
      return DriveApp.getFolderById(idGuardado);
    } catch (error) {
      Logger.log('Carpeta guardada no accesible: ' + error.message);
    }
  }

  var iterador = DriveApp.getFoldersByName(NOMBRE_CARPETA_PLANTILLAS);
  if (iterador.hasNext()) {
    var existente = iterador.next();
    props.setProperty(PROPIEDAD_CARPETA_PLANTILLAS_ID, existente.getId());
    return existente;
  }

  var carpeta = DriveApp.createFolder(NOMBRE_CARPETA_PLANTILLAS);
  props.setProperty(PROPIEDAD_CARPETA_PLANTILLAS_ID, carpeta.getId());
  return carpeta;
}

/**
 * Construye URL de vista previa para un archivo en Drive.
 * @param {string} fileId
 * @returns {string}
 */
function construirUrlVistaPrevia_(fileId) {
  if (!fileId) {
    return '';
  }
  return 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w600';
}

/**
 * Retorna URL de vista previa para el cliente.
 * @param {string} fileId
 * @returns {Object}
 */
function obtenerUrlVistaPrevia(fileId) {
  try {
    if (!fileId) {
      throw new Error('FILE_ID no proporcionado.');
    }
    return { exito: true, url: construirUrlVistaPrevia_(fileId) };
  } catch (error) {
    return { exito: false, mensaje: error.message, url: '' };
  }
}

/**
 * Determina si un valor representa estado activo.
 * @param {*} valor
 * @returns {boolean}
 */
function esPlantillaActiva_(valor) {
  var texto = normalizarTexto(valor);
  return texto === 'SI' || texto === 'TRUE' || texto === '1' || texto === 'ACTIVA';
}

/**
 * Valida extensión y tamaño de imagen.
 * @param {string} nombreArchivo
 * @param {string} archivoBase64
 */
function validarArchivoImagen_(nombreArchivo, archivoBase64) {
  if (!nombreArchivo || !archivoBase64) {
    throw new Error('Debe seleccionar una imagen válida.');
  }

  var extension = String(nombreArchivo).split('.').pop().toLowerCase();
  if (['jpg', 'jpeg', 'png'].indexOf(extension) === -1) {
    throw new Error('Solo se permiten imágenes JPG, JPEG o PNG.');
  }

  var bytes = Utilities.base64Decode(archivoBase64);
  if (bytes.length > MAX_TAMANO_IMAGEN) {
    throw new Error('La imagen supera el tamaño máximo de 5 MB.');
  }

  return bytes;
}

/**
 * Obtiene MIME type según extensión.
 * @param {string} nombreArchivo
 * @returns {string}
 */
function obtenerMimeImagen_(nombreArchivo) {
  var extension = String(nombreArchivo).split('.').pop().toLowerCase();
  if (extension === 'png') {
    return 'image/png';
  }
  return 'image/jpeg';
}

/**
 * Guarda imagen en la carpeta de plantillas y la hace visible por enlace.
 * @param {string} archivoBase64
 * @param {string} nombreArchivo
 * @param {string} empresa
 * @returns {File}
 */
function subirImagenPlantilla_(archivoBase64, nombreArchivo, empresa) {
  var bytes = validarArchivoImagen_(nombreArchivo, archivoBase64);
  var carpeta = obtenerCarpetaPlantillas();
  var subcarpeta = obtenerSubcarpetaEmpresa_(carpeta, empresa);
  var nombreSeguro = normalizarTexto(empresa).replace(/\s+/g, '_') + '_' +
    new Date().getTime() + '_' + nombreArchivo;
  var blob = Utilities.newBlob(bytes, obtenerMimeImagen_(nombreArchivo), nombreSeguro);
  var archivo = subcarpeta.createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return archivo;
}

/**
 * Obtiene o crea subcarpeta por empresa dentro de plantillas.
 * @param {Folder} carpeta
 * @param {string} empresa
 * @returns {Folder}
 */
function obtenerSubcarpetaEmpresa_(carpeta, empresa) {
  var nombre = normalizarTexto(empresa);
  var hijas = carpeta.getFoldersByName(nombre);
  if (hijas.hasNext()) {
    return hijas.next();
  }
  return carpeta.createFolder(empresa);
}

/**
 * Elimina archivo de Drive de forma segura.
 * @param {string} fileId
 */
function eliminarArchivoDrive_(fileId) {
  if (!fileId) {
    return;
  }
  try {
    DriveApp.getFileById(fileId).setTrashed(true);
  } catch (error) {
    Logger.log('No se pudo eliminar archivo ' + fileId + ': ' + error.message);
  }
}

/**
 * Lee todas las plantillas de la hoja.
 * @returns {Array<Object>}
 */
function leerTodasPlantillas_() {
  var hoja = asegurarHojaPlantillas_();
  var ultimaFila = hoja.getLastRow();
  if (ultimaFila <= 1) {
    return [];
  }

  var numCols = HOJAS_SISTEMA.PLANTILLAS.length;
  var numFilas = ultimaFila - 1;
  var datos = hoja.getRange(2, 1, numFilas, numCols).getValues();
  var plantillas = [];

  for (var i = 0; i < datos.length; i++) {
    var fila = datos[i];
    if (String(fila[0] || '').trim() === '') {
      continue;
    }
    var fileId = String(fila[2] || '').trim();
    plantillas.push({
      fila: i + 2,
      empresa: formatearCeldaParaJson_(fila[0]),
      nombrePlantilla: formatearCeldaParaJson_(fila[1]),
      fileId: fileId,
      urlImagen: formatearCeldaParaJson_(fila[3]),
      activa: esPlantillaActiva_(fila[4]),
      fechaActualizacion: formatearCeldaParaJson_(fila[5]),
      usuario: formatearCeldaParaJson_(fila[6]),
      urlVistaPrevia: construirUrlVistaPrevia_(fileId)
    });
  }

  return plantillas;
}

/**
 * Obtiene plantilla por número de fila.
 * @param {number} fila
 * @returns {Object|null}
 */
function obtenerPlantillaPorFila_(fila) {
  var plantillas = leerTodasPlantillas_();
  for (var i = 0; i < plantillas.length; i++) {
    if (plantillas[i].fila === Number(fila)) {
      return plantillas[i];
    }
  }
  return null;
}

/**
 * Valida cantidad de plantillas activas por empresa.
 * @param {string} empresa
 * @param {number} excluirFila
 * @returns {Object}
 */
function validarCantidadPlantillas(empresa, excluirFila) {
  empresa = obtenerEmpresaCanonica_(empresa);
  var plantillas = leerTodasPlantillas_();
  var activas = 0;

  for (var i = 0; i < plantillas.length; i++) {
    var p = plantillas[i];
    if (normalizarTexto(p.empresa) !== normalizarTexto(empresa)) {
      continue;
    }
    if (excluirFila && p.fila === Number(excluirFila)) {
      continue;
    }
    if (p.activa) {
      activas++;
    }
  }

  return {
    exito: activas < MAX_PLANTILLAS_ACTIVAS,
    activas: activas,
    maximo: MAX_PLANTILLAS_ACTIVAS,
    disponibles: Math.max(0, MAX_PLANTILLAS_ACTIVAS - activas)
  };
}

/**
 * Registra acción de plantillas en HISTORIAL.
 * @param {string} accion
 * @param {string} empresa
 * @param {string} nombrePlantilla
 * @param {string} estado
 * @param {string} detalle
 */
function registrarHistorialPlantillas(accion, empresa, nombrePlantilla, estado, detalle) {
  registrarHistorial(
    'Plantillas',
    empresa || '',
    accion || 'PLANTILLA',
    estado || 'INFO',
    nombrePlantilla || '',
    '',
    detalle || ''
  );
}

/**
 * Retorna plantillas, opcionalmente filtradas por empresa.
 * @param {string} empresa
 * @returns {Object}
 */
function obtenerPlantillas(empresa) {
  try {
    var plantillas = leerTodasPlantillas_();

    if (empresa) {
      var empresaNorm = normalizarTexto(empresa);
      plantillas = plantillas.filter(function (p) {
        return normalizarTexto(p.empresa) === empresaNorm;
      });
    }

    return {
      exito: true,
      plantillas: plantillas,
      empresas: EMPRESAS_CARGA,
      maxActivas: MAX_PLANTILLAS_ACTIVAS
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, plantillas: [] };
  }
}

/**
 * Guarda una nueva plantilla.
 * @param {string} empresa
 * @param {string} nombrePlantilla
 * @param {string} archivoBase64
 * @param {string} nombreArchivo
 * @returns {Object}
 */
function guardarPlantilla(empresa, nombrePlantilla, archivoBase64, nombreArchivo) {
  try {
    empresa = validarEmpresaCarga_(empresa);
    nombrePlantilla = String(nombrePlantilla || '').trim();
    if (!nombrePlantilla) {
      throw new Error('El nombre de la plantilla es obligatorio.');
    }

    var plantillas = leerTodasPlantillas_();
    for (var i = 0; i < plantillas.length; i++) {
      if (normalizarTexto(plantillas[i].empresa) === normalizarTexto(empresa) &&
          normalizarTexto(plantillas[i].nombrePlantilla) === normalizarTexto(nombrePlantilla)) {
        throw new Error('Ya existe una plantilla con ese nombre para la empresa seleccionada.');
      }
    }

    var validacion = validarCantidadPlantillas(empresa);
    if (!validacion.exito) {
      throw new Error('La empresa ya tiene ' + MAX_PLANTILLAS_ACTIVAS + ' plantillas activas.');
    }

    var archivo = subirImagenPlantilla_(archivoBase64, nombreArchivo, empresa);
    var fileId = archivo.getId();
    var urlImagen = archivo.getUrl();
    var hoja = asegurarHojaPlantillas_();
    var filaDestino = hoja.getLastRow() <= 1 ? 2 : hoja.getLastRow() + 1;
    var registro = [
      empresa,
      nombrePlantilla,
      fileId,
      urlImagen,
      'SI',
      obtenerFechaHora_(),
      obtenerUsuario_()
    ];

    hoja.getRange(filaDestino, 1, 1, registro.length).setValues([registro]);

    registrarHistorialPlantillas(
      'PLANTILLA',
      empresa,
      nombrePlantilla,
      'EXITO',
      'Plantilla creada. FILE_ID: ' + fileId
    );

    return {
      exito: true,
      mensaje: 'Plantilla registrada correctamente.',
      fila: filaDestino,
      fileId: fileId,
      urlVistaPrevia: construirUrlVistaPrevia_(fileId)
    };
  } catch (error) {
    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Reemplaza la imagen de una plantilla existente.
 * @param {number} fila
 * @param {string} archivoBase64
 * @param {string} nombreArchivo
 * @returns {Object}
 */
function reemplazarPlantilla(fila, archivoBase64, nombreArchivo) {
  var empresa = '';
  var nombrePlantilla = '';

  try {
    var plantilla = obtenerPlantillaPorFila_(fila);
    if (!plantilla) {
      throw new Error('Plantilla no encontrada.');
    }

    empresa = plantilla.empresa;
    nombrePlantilla = plantilla.nombrePlantilla;

    var archivoNuevo = subirImagenPlantilla_(archivoBase64, nombreArchivo, empresa);
    var fileIdNuevo = archivoNuevo.getId();
    eliminarArchivoDrive_(plantilla.fileId);

    var hoja = asegurarHojaPlantillas_();
    var urlImagen = archivoNuevo.getUrl();
    hoja.getRange(fila, 3, 1, 2).setValues([[fileIdNuevo, urlImagen]]);
    hoja.getRange(fila, 6, 1, 2).setValues([[
      obtenerFechaHora_(),
      obtenerUsuario_()
    ]]);

    registrarHistorialPlantillas(
      'PLANTILLA',
      empresa,
      nombrePlantilla,
      'EXITO',
      'Imagen reemplazada. Nuevo FILE_ID: ' + fileIdNuevo
    );

    return {
      exito: true,
      mensaje: 'Plantilla reemplazada correctamente.',
      fileId: fileIdNuevo,
      urlVistaPrevia: construirUrlVistaPrevia_(fileIdNuevo)
    };
  } catch (error) {
    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Activa una plantilla verificando el límite por empresa.
 * @param {number} fila
 * @returns {Object}
 */
function activarPlantilla(fila) {
  var empresa = '';
  var nombrePlantilla = '';

  try {
    var plantilla = obtenerPlantillaPorFila_(fila);
    if (!plantilla) {
      throw new Error('Plantilla no encontrada.');
    }

    empresa = plantilla.empresa;
    nombrePlantilla = plantilla.nombrePlantilla;

    if (plantilla.activa) {
      return { exito: true, mensaje: 'La plantilla ya está activa.' };
    }

    var validacion = validarCantidadPlantillas(empresa, fila);
    if (!validacion.exito) {
      throw new Error('No se puede activar: máximo ' + MAX_PLANTILLAS_ACTIVAS + ' plantillas activas por empresa.');
    }

    var hoja = asegurarHojaPlantillas_();
    hoja.getRange(fila, 5, 1, 3).setValues([['SI', obtenerFechaHora_(), obtenerUsuario_()]]);

    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'EXITO', 'Plantilla activada.');

    return { exito: true, mensaje: 'Plantilla activada correctamente.' };
  } catch (error) {
    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Desactiva una plantilla.
 * @param {number} fila
 * @returns {Object}
 */
function desactivarPlantilla(fila) {
  var empresa = '';
  var nombrePlantilla = '';

  try {
    var plantilla = obtenerPlantillaPorFila_(fila);
    if (!plantilla) {
      throw new Error('Plantilla no encontrada.');
    }

    empresa = plantilla.empresa;
    nombrePlantilla = plantilla.nombrePlantilla;

    var hoja = asegurarHojaPlantillas_();
    hoja.getRange(fila, 5, 1, 3).setValues([['NO', obtenerFechaHora_(), obtenerUsuario_()]]);

    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'EXITO', 'Plantilla desactivada.');

    return { exito: true, mensaje: 'Plantilla desactivada correctamente.' };
  } catch (error) {
    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Elimina una plantilla y su archivo en Drive.
 * @param {number} fila
 * @returns {Object}
 */
function eliminarPlantilla(fila) {
  var empresa = '';
  var nombrePlantilla = '';

  try {
    var plantilla = obtenerPlantillaPorFila_(fila);
    if (!plantilla) {
      throw new Error('Plantilla no encontrada.');
    }

    empresa = plantilla.empresa;
    nombrePlantilla = plantilla.nombrePlantilla;

    eliminarArchivoDrive_(plantilla.fileId);

    var hoja = asegurarHojaPlantillas_();
    if (hoja.getLastRow() >= fila) {
      hoja.deleteRows(fila, 1);
    }

    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'EXITO', 'Plantilla eliminada.');

    return { exito: true, mensaje: 'Plantilla eliminada correctamente.' };
  } catch (error) {
    registrarHistorialPlantillas('PLANTILLA', empresa, nombrePlantilla, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**********************
 * MENSAJES
 **********************/

/**
 * Asegura estructura de la hoja MENSAJES.
 * @returns {Sheet}
 */
function asegurarHojaMensajes_() {
  var ss = obtenerSpreadsheet();
  var esperados = HOJAS_SISTEMA.MENSAJES;
  var hoja = ss.getSheetByName('MENSAJES');

  if (!hoja) {
    hoja = ss.insertSheet('MENSAJES');
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
    return hoja;
  }

  if (hoja.getLastRow() === 0 || hoja.getLastColumn() < esperados.length) {
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
  }

  return hoja;
}

/**
 * Determina si un registro está activo (mensajes/plantillas).
 * @param {*} valor
 * @returns {boolean}
 */
function esMensajeActivo_(valor) {
  var texto = normalizarTexto(valor);
  return texto === 'SI' || texto === 'TRUE' || texto === '1' || texto === 'ACTIVO';
}

/**
 * Parsea fecha en formato dd/MM/yyyy HH:mm:ss.
 * @param {string} texto
 * @returns {Date}
 */
function parsearFechaHora_(texto) {
  var partes = String(texto || '').trim().split(' ');
  if (partes.length < 2) {
    return new Date(0);
  }
  var fecha = partes[0].split('/');
  var hora = partes[1].split(':');
  if (fecha.length < 3) {
    return new Date(0);
  }
  return new Date(
    Number(fecha[2]),
    Number(fecha[1]) - 1,
    Number(fecha[0]),
    Number(hora[0] || 0),
    Number(hora[1] || 0),
    Number(hora[2] || 0)
  );
}

/**
 * Valida campos de un mensaje institucional.
 * @param {string} nombreMensaje
 * @param {string} mensaje
 */
function validarCamposMensaje_(nombreMensaje, mensaje) {
  if (!String(nombreMensaje || '').trim()) {
    throw new Error('El nombre del mensaje es obligatorio.');
  }
  if (!String(mensaje || '').trim()) {
    throw new Error('El contenido del mensaje es obligatorio.');
  }
  if (String(mensaje).length > MAX_LONGITUD_MENSAJE) {
    throw new Error('El mensaje supera la longitud máxima de ' + MAX_LONGITUD_MENSAJE + ' caracteres.');
  }
}

/**
 * Lee todos los mensajes de la hoja.
 * @returns {Array<Object>}
 */
function leerTodosMensajes_() {
  var hoja = asegurarHojaMensajes_();
  var ultimaFila = hoja.getLastRow();
  if (ultimaFila <= 1) {
    return [];
  }

  var numCols = HOJAS_SISTEMA.MENSAJES.length;
  var numFilas = ultimaFila - 1;
  var datos = hoja.getRange(2, 1, numFilas, numCols).getValues();
  var mensajes = [];

  for (var i = 0; i < datos.length; i++) {
    var fila = datos[i];
    if (String(fila[0] || '').trim() === '') {
      continue;
    }
    mensajes.push({
      fila: i + 2,
      empresa: formatearCeldaParaJson_(fila[0]),
      nombreMensaje: formatearCeldaParaJson_(fila[1]),
      mensaje: formatearCeldaParaJson_(fila[2]),
      activo: esMensajeActivo_(fila[3]),
      fechaActualizacion: formatearCeldaParaJson_(fila[4]),
      usuario: formatearCeldaParaJson_(fila[5])
    });
  }

  return mensajes;
}

/**
 * Obtiene mensaje por número de fila.
 * @param {number} fila
 * @returns {Object|null}
 */
function obtenerMensajePorFila_(fila) {
  var mensajes = leerTodosMensajes_();
  for (var i = 0; i < mensajes.length; i++) {
    if (mensajes[i].fila === Number(fila)) {
      return mensajes[i];
    }
  }
  return null;
}

/**
 * Valida cantidad de mensajes activos por empresa.
 * @param {string} empresa
 * @param {number} excluirFila
 * @returns {Object}
 */
function validarCantidadMensajes(empresa, excluirFila) {
  empresa = obtenerEmpresaCanonica_(empresa);
  var mensajes = leerTodosMensajes_();
  var activos = 0;

  for (var i = 0; i < mensajes.length; i++) {
    var m = mensajes[i];
    if (normalizarTexto(m.empresa) !== normalizarTexto(empresa)) {
      continue;
    }
    if (excluirFila && m.fila === Number(excluirFila)) {
      continue;
    }
    if (m.activo) {
      activos++;
    }
  }

  return {
    exito: activos < MAX_MENSAJES_ACTIVOS,
    activos: activos,
    maximo: MAX_MENSAJES_ACTIVOS,
    disponibles: Math.max(0, MAX_MENSAJES_ACTIVOS - activos)
  };
}

/**
 * Registra acción de mensajes en HISTORIAL.
 * @param {string} accion
 * @param {string} empresa
 * @param {string} nombreMensaje
 * @param {string} estado
 * @param {string} detalle
 */
function registrarHistorialMensajes(accion, empresa, nombreMensaje, estado, detalle) {
  registrarHistorial(
    'Mensajes',
    empresa || '',
    accion || 'MENSAJE',
    estado || 'INFO',
    nombreMensaje || '',
    '',
    detalle || ''
  );
}

/**
 * Ordena mensajes por fecha de actualización descendente.
 * @param {Array<Object>} mensajes
 * @returns {Array<Object>}
 */
function ordenarMensajesPorFecha_(mensajes) {
  return mensajes.sort(function (a, b) {
    return parsearFechaHora_(b.fechaActualizacion) - parsearFechaHora_(a.fechaActualizacion);
  });
}

/**
 * Retorna el catálogo de mensajes institucionales de ejemplo.
 * @returns {Array<Object>}
 */
function obtenerCatalogoMensajesEjemplo_() {
  return [
  {
    empresa: 'CONTRATE',
    nombre: 'Cumpleaños cálido CONTRATE',
    mensaje: '¡Feliz cumpleaños! En CONTRATE celebramos tu vida y agradecemos tu compromiso cada día. ' +
      'Que este nuevo año esté lleno de salud, alegría y logros junto a quienes más quieres. ' +
      '¡Disfruta tu día especial!'
  },
  {
    empresa: 'CONTRATE',
    nombre: 'Cumpleaños institucional CONTRATE',
    mensaje: 'En este día tan especial, CONTRATE te envía un cordial saludo de feliz cumpleaños. ' +
      'Valoramos tu dedicación y el aporte que haces a nuestro equipo. ' +
      'Te deseamos un excelente año con nuevas oportunidades y momentos inolvidables.'
  },
  {
    empresa: 'CONTRATE',
    nombre: 'Cumpleaños celebración CONTRATE',
    mensaje: '¡Muchas felicidades en tu cumpleaños! Que hoy y siempre encuentres motivos para sonreír. ' +
      'Desde CONTRATE te deseamos un día maravilloso rodeado de cariño, ' +
      'y un futuro próspero en lo personal y profesional.'
  },
  {
    empresa: 'BPO CONTRATE',
    nombre: 'Cumpleaños cálido BPO CONTRATE',
    mensaje: '¡Feliz cumpleaños! BPO CONTRATE se une a la celebración de tu vida y te reconoce ' +
      'por tu esfuerzo y profesionalismo. Que este nuevo año te traiga bienestar, ' +
      'éxitos y la compañía de las personas que más significan para ti.'
  },
  {
    empresa: 'BPO CONTRATE',
    nombre: 'Cumpleaños institucional BPO CONTRATE',
    mensaje: 'Con alegría, BPO CONTRATE te saluda en tu cumpleaños. ' +
      'Agradecemos tu dedicación y el valor que aportas cada día a nuestra organización. ' +
      'Te deseamos un día lleno de buenos momentos y un año lleno de bendiciones.'
  },
  {
    empresa: 'BPO CONTRATE',
    nombre: 'Cumpleaños celebración BPO CONTRATE',
    mensaje: '¡Muchas felicidades! Que este día esté lleno de alegría y gratitud. ' +
      'BPO CONTRATE te desea un excelente cumpleaños y un camino de crecimiento ' +
      'tanto en tu vida personal como en tu carrera profesional.'
  },
  {
    empresa: 'WORK AND TALENT',
    nombre: 'Cumpleaños cálido WORK AND TALENT',
    mensaje: '¡Feliz cumpleaños! WORK AND TALENT celebra contigo este día tan especial. ' +
      'Gracias por tu talento, entrega y compromiso. ' +
      'Que el nuevo año te traiga salud, prosperidad y momentos felices junto a tu familia y amigos.'
  },
  {
    empresa: 'WORK AND TALENT',
    nombre: 'Cumpleaños institucional WORK AND TALENT',
    mensaje: 'En WORK AND TALENT te enviamos nuestros mejores deseos en tu cumpleaños. ' +
      'Reconocemos tu aporte y te animamos a seguir brillando. ' +
      '¡Que tengas un día extraordinario y un año lleno de oportunidades!'
  },
  {
    empresa: 'WORK AND TALENT',
    nombre: 'Cumpleaños celebración WORK AND TALENT',
    mensaje: '¡Muchas felicidades! WORK AND TALENT te desea un cumpleaños lleno de alegría y un año ' +
      'repleto de logros. Disfruta tu día al máximo; mereces cada instante de felicidad.'
  }
  ];
}

/**
 * Siembra mensajes de ejemplo que aún no existan (no borra los actuales).
 * @returns {number} Cantidad de mensajes creados
 */
function sembrarMensajesEjemplo_() {
  var existentes = leerTodosMensajes_();
  var clavesExistentes = {};

  for (var e = 0; e < existentes.length; e++) {
    var clave = normalizarTexto(existentes[e].empresa) + '|' +
      normalizarTexto(existentes[e].nombreMensaje);
    clavesExistentes[clave] = true;
  }

  var ejemplos = obtenerCatalogoMensajesEjemplo_();
  var hoja = asegurarHojaMensajes_();
  var fecha = obtenerFechaHora_();
  var usuario = obtenerUsuario_();
  var filasNuevas = [];

  for (var i = 0; i < ejemplos.length; i++) {
    var claveEjemplo = normalizarTexto(ejemplos[i].empresa) + '|' +
      normalizarTexto(ejemplos[i].nombre);
    if (clavesExistentes[claveEjemplo]) {
      continue;
    }

    var activo = validarCantidadMensajes(ejemplos[i].empresa).exito ? 'SI' : 'NO';
    filasNuevas.push([
      ejemplos[i].empresa,
      ejemplos[i].nombre,
      ejemplos[i].mensaje,
      activo,
      fecha,
      usuario
    ]);
  }

  if (filasNuevas.length === 0) {
    return 0;
  }

  var filaInicio = hoja.getLastRow() <= 1 ? 2 : hoja.getLastRow() + 1;
  hoja.getRange(filaInicio, 1, filasNuevas.length, filasNuevas[0].length).setValues(filasNuevas);

  registrarHistorialMensajes(
    'MENSAJE',
    'Sistema',
    'Mensajes de ejemplo',
    'EXITO',
    'Se agregaron ' + filasNuevas.length + ' mensajes institucionales de cumpleaños.'
  );

  return filasNuevas.length;
}

/**
 * Ejecuta manualmente la siembra de mensajes de ejemplo.
 * @returns {Object}
 */
function crearMensajesEjemplo() {
  try {
    var creados = sembrarMensajesEjemplo_();
    return {
      exito: true,
      mensaje: creados > 0
        ? 'Se agregaron ' + creados + ' mensajes de ejemplo.'
        : 'Los mensajes de ejemplo ya estaban registrados.',
      creados: creados
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, creados: 0 };
  }
}

/**
 * Retorna mensajes, opcionalmente filtrados por empresa.
 * @param {string} empresa
 * @returns {Object}
 */
function obtenerMensajes(empresa) {
  try {
    sembrarMensajesEjemplo_();
    var mensajes = leerTodosMensajes_();

    if (empresa) {
      var empresaNorm = normalizarTexto(empresa);
      mensajes = mensajes.filter(function (m) {
        return normalizarTexto(m.empresa) === empresaNorm;
      });
    }

    mensajes = ordenarMensajesPorFecha_(mensajes);

    return {
      exito: true,
      mensajes: mensajes,
      empresas: EMPRESAS_CARGA,
      maxActivos: MAX_MENSAJES_ACTIVOS,
      maxLongitud: MAX_LONGITUD_MENSAJE
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, mensajes: [] };
  }
}

/**
 * Guarda un nuevo mensaje institucional.
 * @param {string} empresa
 * @param {string} nombreMensaje
 * @param {string} mensaje
 * @returns {Object}
 */
function guardarMensaje(empresa, nombreMensaje, mensaje) {
  try {
    empresa = validarEmpresaCarga_(empresa);
    nombreMensaje = String(nombreMensaje || '').trim();
    mensaje = String(mensaje || '').trim();
    validarCamposMensaje_(nombreMensaje, mensaje);

    var existentes = leerTodosMensajes_();
    for (var i = 0; i < existentes.length; i++) {
      if (normalizarTexto(existentes[i].empresa) === normalizarTexto(empresa) &&
          normalizarTexto(existentes[i].nombreMensaje) === normalizarTexto(nombreMensaje)) {
        throw new Error('Ya existe un mensaje con ese nombre para la empresa seleccionada.');
      }
    }

    var validacion = validarCantidadMensajes(empresa);
    if (!validacion.exito) {
      throw new Error('La empresa ya tiene ' + MAX_MENSAJES_ACTIVOS + ' mensajes activos.');
    }

    var hoja = asegurarHojaMensajes_();
    var filaDestino = hoja.getLastRow() <= 1 ? 2 : hoja.getLastRow() + 1;
    var registro = [
      empresa,
      nombreMensaje,
      mensaje,
      'SI',
      obtenerFechaHora_(),
      obtenerUsuario_()
    ];

    hoja.getRange(filaDestino, 1, 1, registro.length).setValues([registro]);

    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'EXITO', 'Mensaje creado.');

    return {
      exito: true,
      mensaje: 'Mensaje guardado correctamente.',
      fila: filaDestino
    };
  } catch (error) {
    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Edita nombre y contenido de un mensaje.
 * @param {number} fila
 * @param {string} nombreMensaje
 * @param {string} mensaje
 * @returns {Object}
 */
function editarMensaje(fila, nombreMensaje, mensaje) {
  var empresa = '';
  var nombreAnterior = '';

  try {
    var registro = obtenerMensajePorFila_(fila);
    if (!registro) {
      throw new Error('Mensaje no encontrado.');
    }

    empresa = registro.empresa;
    nombreAnterior = registro.nombreMensaje;
    nombreMensaje = String(nombreMensaje || '').trim();
    mensaje = String(mensaje || '').trim();
    validarCamposMensaje_(nombreMensaje, mensaje);

    var todos = leerTodosMensajes_();
    for (var i = 0; i < todos.length; i++) {
      if (todos[i].fila !== Number(fila) &&
          normalizarTexto(todos[i].empresa) === normalizarTexto(empresa) &&
          normalizarTexto(todos[i].nombreMensaje) === normalizarTexto(nombreMensaje)) {
        throw new Error('Ya existe otro mensaje con ese nombre para la empresa.');
      }
    }

    var hoja = asegurarHojaMensajes_();
    hoja.getRange(fila, 2, 1, 2).setValues([[nombreMensaje, mensaje]]);
    hoja.getRange(fila, 5, 1, 2).setValues([[obtenerFechaHora_(), obtenerUsuario_()]]);

    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'EXITO', 'Mensaje editado.');

    return { exito: true, mensaje: 'Mensaje actualizado correctamente.' };
  } catch (error) {
    registrarHistorialMensajes('MENSAJE', empresa, nombreAnterior, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Activa un mensaje validando el límite por empresa.
 * @param {number} fila
 * @returns {Object}
 */
function activarMensaje(fila) {
  var empresa = '';
  var nombreMensaje = '';

  try {
    var registro = obtenerMensajePorFila_(fila);
    if (!registro) {
      throw new Error('Mensaje no encontrado.');
    }

    empresa = registro.empresa;
    nombreMensaje = registro.nombreMensaje;

    if (registro.activo) {
      return { exito: true, mensaje: 'El mensaje ya está activo.' };
    }

    var validacion = validarCantidadMensajes(empresa, fila);
    if (!validacion.exito) {
      throw new Error('No se puede activar: máximo ' + MAX_MENSAJES_ACTIVOS + ' mensajes activos por empresa.');
    }

    var hoja = asegurarHojaMensajes_();
    hoja.getRange(fila, 4, 1, 3).setValues([['SI', obtenerFechaHora_(), obtenerUsuario_()]]);

    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'EXITO', 'Mensaje activado.');

    return { exito: true, mensaje: 'Mensaje activado correctamente.' };
  } catch (error) {
    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Desactiva un mensaje.
 * @param {number} fila
 * @returns {Object}
 */
function desactivarMensaje(fila) {
  var empresa = '';
  var nombreMensaje = '';

  try {
    var registro = obtenerMensajePorFila_(fila);
    if (!registro) {
      throw new Error('Mensaje no encontrado.');
    }

    empresa = registro.empresa;
    nombreMensaje = registro.nombreMensaje;

    var hoja = asegurarHojaMensajes_();
    hoja.getRange(fila, 4, 1, 3).setValues([['NO', obtenerFechaHora_(), obtenerUsuario_()]]);

    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'EXITO', 'Mensaje desactivado.');

    return { exito: true, mensaje: 'Mensaje desactivado correctamente.' };
  } catch (error) {
    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Elimina un mensaje de la hoja.
 * @param {number} fila
 * @returns {Object}
 */
function eliminarMensaje(fila) {
  var empresa = '';
  var nombreMensaje = '';

  try {
    var registro = obtenerMensajePorFila_(fila);
    if (!registro) {
      throw new Error('Mensaje no encontrado.');
    }

    empresa = registro.empresa;
    nombreMensaje = registro.nombreMensaje;

    var hoja = asegurarHojaMensajes_();
    if (hoja.getLastRow() >= fila) {
      hoja.deleteRows(fila, 1);
    }

    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'EXITO', 'Mensaje eliminado.');

    return { exito: true, mensaje: 'Mensaje eliminado correctamente.' };
  } catch (error) {
    registrarHistorialMensajes('MENSAJE', empresa, nombreMensaje, 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Selecciona aleatoriamente una plantilla activa de la empresa.
 * @param {string} empresa
 * @returns {Object}
 */
function obtenerPlantillaAleatoria(empresa) {
  try {
    empresa = validarEmpresaCarga_(empresa);
    var activas = leerTodasPlantillas_().filter(function (p) {
      return normalizarTexto(p.empresa) === normalizarTexto(empresa) && p.activa;
    });

    if (activas.length === 0) {
      return {
        exito: false,
        mensaje: 'No hay plantillas activas para la empresa ' + empresa + '.'
      };
    }

    var indice = Math.floor(Math.random() * activas.length);
    var seleccionada = activas[indice];

    return {
      exito: true,
      mensaje: 'Plantilla seleccionada correctamente.',
      datos: seleccionada
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Obtiene imagen de plantilla en Base64 para uso en Canvas / Power Automate.
 * @param {string} fileId
 * @returns {Object}
 */
function obtenerImagenPlantillaBase64(fileId) {
  try {
    if (!fileId) {
      throw new Error('FILE_ID de plantilla no proporcionado.');
    }

    var blob = DriveApp.getFileById(String(fileId).trim()).getBlob();
    var mime = blob.getContentType() || 'image/png';
    var base64 = Utilities.base64Encode(blob.getBytes());

    return {
      exito: true,
      mensaje: 'Imagen obtenida correctamente.',
      datos: {
        base64: base64,
        mime: mime,
        dataUrl: 'data:' + mime + ';base64,' + base64
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: null };
  }
}

/** Layout del nombre sobre la plantilla (igual que canvas en Index.html) */
var LAYOUT_NOMBRE_TARJETA_MISION_ = {
  centerXRatio: 0.30,
  centerYRatio: 0.46,
  maxAnchoRatio: 0.36,
  fuenteMaxRatio: 0.034,
  fuenteMinRatio: 0.017,
  maxLineas: 2
};

/** Límite base64 inline en HTML (versión que funcionaba en Outlook) */
var MAX_BASE64_INLINE_CORREO_ = 150000;

var ANCHO_MAX_TARJETA_CORREO_MISION_ = 600;

/**
 * Exporta una diapositiva vía Slides API (más fiable que /export/png en triggers).
 * @param {string} presentationId
 * @param {string} pageObjectId
 * @returns {Blob}
 */
function exportarSlideComoImagen_(presentationId, pageObjectId) {
  var token = ScriptApp.getOAuthToken();
  var thumbUrl = 'https://slides.googleapis.com/v1/presentations/' + presentationId +
    '/pages/' + pageObjectId + '/thumbnail?thumbnailProperties.thumbnailSize=LARGE';
  var ultimoError = '';

  for (var intento = 0; intento < 5; intento++) {
    if (intento > 0) {
      Utilities.sleep(1500 * intento);
    }

    var thumbResp = UrlFetchApp.fetch(thumbUrl, {
      headers: { Authorization: 'Bearer ' + token },
      muteHttpExceptions: true
    });

    if (thumbResp.getResponseCode() !== 200) {
      ultimoError = 'Thumbnail API ' + thumbResp.getResponseCode() + ': ' + thumbResp.getContentText();
      continue;
    }

    var thumbData = JSON.parse(thumbResp.getContentText() || '{}');
    if (!thumbData.contentUrl) {
      ultimoError = 'Thumbnail sin contentUrl.';
      continue;
    }

    var imgResp = UrlFetchApp.fetch(thumbData.contentUrl, { muteHttpExceptions: true });
    if (imgResp.getResponseCode() === 200) {
      return imgResp.getBlob().setName('tarjeta-mision.png');
    }
    ultimoError = 'Descarga imagen ' + imgResp.getResponseCode();
  }

  throw new Error(ultimoError || 'No se pudo exportar la diapositiva.');
}

/**
 * Exporta presentación como PNG (respaldo).
 * @param {string} presentationId
 * @returns {Blob}
 */
function exportarPresentacionComoPng_(presentationId) {
  var url = 'https://docs.google.com/presentation/d/' + presentationId + '/export/png';
  var token = ScriptApp.getOAuthToken();
  var ultimoCodigo = 0;
  var ultimoCuerpo = '';

  for (var intento = 0; intento < 4; intento++) {
    if (intento > 0) {
      Utilities.sleep(1200 * intento);
    }

    var response = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      muteHttpExceptions: true
    });

    ultimoCodigo = response.getResponseCode();
    if (ultimoCodigo === 200) {
      return response.getBlob().setName('tarjeta-mision.png');
    }
    ultimoCuerpo = response.getContentText() || '';
  }

  throw new Error('No se pudo exportar la tarjeta como imagen (' + ultimoCodigo + '). ' + ultimoCuerpo);
}

/**
 * Comprime la imagen generada para adjunto/cuerpo de correo Outlook.
 * @param {Blob} blob
 * @param {string} nombre
 * @returns {Object}
 */
function optimizarBlobTarjetaMision_(blob, nombre) {
  var slug = sanitizarNombreArchivoMision_(nombre);
  var temp = DriveApp.createFile(blob.setName('tmp-tarjeta-' + slug + '.png'));

  try {
    var optimizado = temp.getThumbnail();
    if (!optimizado) {
      optimizado = blob;
    }

    var bytes = optimizado.getBytes();
    var mime = optimizado.getContentType() || 'image/jpeg';
    if (mime.indexOf('jpeg') === -1 && mime.indexOf('jpg') === -1 && mime.indexOf('png') === -1) {
      mime = 'image/jpeg';
    }

    var extension = mime.indexOf('png') !== -1 ? '.png' : '.jpg';
    var maxBytes = 450000;
    if (bytes.length > maxBytes) {
      throw new Error(
        'La tarjeta generada supera el tamaño permitido para correo (' +
        Math.round(bytes.length / 1024) + ' KB).'
      );
    }

    return {
      base64: Utilities.base64Encode(bytes),
      mime: mime.indexOf('png') !== -1 ? 'image/png' : 'image/jpeg',
      archivoNombre: 'tarjeta-' + slug + extension
    };
  } finally {
    temp.setTrashed(true);
  }
}

/**
 * Genera tarjeta con nombre usando Google Slides (envío automático sin navegador).
 * @param {string} fileId
 * @param {string} nombre
 * @returns {Object}
 */
function generarTarjetaMisionConSlides_(fileId, nombre) {
  nombre = String(nombre || '').trim();
  if (!nombre) {
    throw new Error('Nombre obligatorio para generar la tarjeta.');
  }

  var imagenBlob = DriveApp.getFileById(String(fileId).trim()).getBlob();
  var pres = SlidesApp.create('_tmp_tarjeta_mision_' + new Date().getTime());
  var presId = pres.getId();

  try {
    var slide = pres.getSlides()[0];
    var elementos = slide.getPageElements();
    for (var e = elementos.length - 1; e >= 0; e--) {
      elementos[e].remove();
    }

    var pageW = pres.getPageWidth();
    var pageH = pres.getPageHeight();
    var imagen = slide.insertImage(imagenBlob);
    var escala = pageW / imagen.getWidth();

    if (imagen.getHeight() * escala > pageH) {
      escala = pageH / imagen.getHeight();
    }

    imagen.setWidth(imagen.getWidth() * escala);
    imagen.setHeight(imagen.getHeight() * escala);
    imagen.setLeft((pageW - imagen.getWidth()) / 2);
    imagen.setTop((pageH - imagen.getHeight()) / 2);

    var layout = LAYOUT_NOMBRE_TARJETA_MISION_;
    var imgLeft = imagen.getLeft();
    var imgTop = imagen.getTop();
    var imgW = imagen.getWidth();
    var imgH = imagen.getHeight();
    var boxW = imgW * layout.maxAnchoRatio;
    var fontSize = Math.max(Math.round(imgH * layout.fuenteMinRatio), Math.round(imgH * layout.fuenteMaxRatio));
    var centerX = imgLeft + (imgW * layout.centerXRatio);
    var centerY = imgTop + (imgH * layout.centerYRatio);
    var boxH = fontSize * layout.maxLineas * 1.35;
    var left = centerX - (boxW / 2);
    var top = centerY - (boxH / 2);

    var caja = slide.insertTextBox(nombre.toUpperCase(), left, top, boxW, boxH);
    var texto = caja.getText();
    var parrafos = texto.getParagraphs();
    for (var p = 0; p < parrafos.length; p++) {
      parrafos[p].getRange().getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
    }
    var estilo = texto.getTextStyle();
    estilo.setBold(true);
    estilo.setForegroundColor('#1f2933');
    estilo.setFontFamily('Arial');
    estilo.setFontSize(fontSize);

    var pageId = slide.getObjectId();
    Utilities.sleep(2000);

    var exportBlob = null;
    try {
      exportBlob = exportarSlideComoImagen_(presId, pageId);
    } catch (errorThumb) {
      exportBlob = exportarPresentacionComoPng_(presId);
    }

    var resultado = optimizarBlobTarjetaMision_(exportBlob, nombre);
    try {
      DriveApp.getFileById(presId).setTrashed(true);
    } catch (ignoreTrash) {}
    return resultado;
  } catch (error) {
    try {
      DriveApp.getFileById(presId).setTrashed(true);
    } catch (ignoreTrash2) {}
    throw error;
  }
}

/**
 * Tarjeta solo con plantilla (sin nombre dibujado) — último respaldo del automático.
 * @param {string} fileId
 * @param {string} nombre
 * @returns {Object}
 */
function generarTarjetaMisionSoloPlantilla_(fileId, nombre) {
  var blob = DriveApp.getFileById(String(fileId).trim()).getBlob();
  return optimizarBlobTarjetaMision_(blob, nombre);
}

/**
 * Genera imagen de tarjeta en servidor con varios métodos.
 * @param {string} fileId
 * @param {string} nombre
 * @returns {Object}
 */
function generarTarjetaMisionParaEnvioServidor_(fileId, nombre) {
  var errores = [];

  try {
    return generarTarjetaMisionConSlides_(fileId, nombre);
  } catch (errorSlides) {
    errores.push('Slides: ' + errorSlides.message);
  }

  try {
    return generarTarjetaMisionSoloPlantilla_(fileId, nombre);
  } catch (errorPlantilla) {
    errores.push('Plantilla: ' + errorPlantilla.message);
    throw new Error(errores.join(' | '));
  }
}

/**
 * Selecciona aleatoriamente un mensaje activo de la empresa.
 * @param {string} empresa
 * @returns {Object}
 */
function obtenerMensajeAleatorio(empresa) {
  try {
    empresa = validarEmpresaCarga_(empresa);
    var activos = leerTodosMensajes_().filter(function (m) {
      return normalizarTexto(m.empresa) === normalizarTexto(empresa) && m.activo;
    });

    if (activos.length === 0) {
      return {
        exito: false,
        mensaje: 'No hay mensajes activos para la empresa ' + empresa + '.'
      };
    }

    var indice = Math.floor(Math.random() * activos.length);
    var seleccionado = activos[indice];

    return {
      exito: true,
      mensaje: 'Mensaje seleccionado correctamente.',
      datos: seleccionado
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Selecciona aleatoriamente un mensaje institucional activo de la empresa.
 * @param {string} empresa
 * @returns {Object}
 */
function obtenerMensajeInstitucionalAleatorio(empresa) {
  try {
    var resultado = obtenerMensajeAleatorio(empresa);
    if (!resultado.exito) {
      return resultado;
    }

    var seleccionado = resultado.datos;
    return {
      exito: true,
      mensaje: resultado.mensaje,
      datos: {
        fila: seleccionado.fila,
        empresa: seleccionado.empresa,
        nombreMensaje: seleccionado.nombreMensaje,
        mensaje: seleccionado.mensaje
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**********************
 * STAFF
 **********************/

// guardarStaff() definido en CARGA RH

/** TTL Cache mensaje del jefe: 7 días en segundos */
var TTL_MENSAJE_JEFE_SEG = 604800;

/** Prefijo de clave en CacheService para mensajes del jefe */
var PREFIJO_CACHE_MENSAJE_JEFE = 'MENSAJE_JEFE_';

/** Prefijo de clave en CacheService para tokens de enlace del jefe */
var PREFIJO_CACHE_TOKEN_JEFE = 'TOKEN_JEFE_';

/** Registros por página en la tabla STAFF */
var STAFF_PAGINA_POR_DEFECTO = 10;

/**
 * Registra eventos del módulo STAFF en HISTORIAL.
 * @param {string} nombre
 * @param {string} empresa
 * @param {string} tipo
 * @param {string} estado
 * @param {string} detalle
 */
function registrarHistorialStaff_(nombre, empresa, tipo, estado, detalle) {
  registrarHistorial(nombre, empresa, 'STAFF', estado, '', tipo, detalle || '');
}

/**
 * Genera la clave de caché para el mensaje del jefe.
 * @param {string} idColaborador
 * @returns {string}
 */
function claveCacheMensajeJefe_(idColaborador) {
  return PREFIJO_CACHE_MENSAJE_JEFE + String(idColaborador || '').trim();
}

/**
 * Extrae día y mes de una fecha de nacimiento.
 * @param {*} valorFecha
 * @returns {Object|null}
 */
function extraerDiaMes_(valorFecha) {
  var fechaStr = convertirFecha(valorFecha);
  if (!fechaStr) {
    return null;
  }

  var partes = fechaStr.split('/');
  if (partes.length !== 3) {
    return null;
  }

  var dia = parseInt(partes[0], 10);
  var mes = parseInt(partes[1], 10);
  if (isNaN(dia) || isNaN(mes)) {
    return null;
  }

  return { dia: dia, mes: mes };
}

/**
 * Obtiene el mes de cumpleaños (1-12) de una fecha.
 * @param {*} valorFecha
 * @returns {number}
 */
function extraerMesCumpleanos_(valorFecha) {
  var dm = extraerDiaMes_(valorFecha);
  return dm ? dm.mes : 0;
}

/**
 * Indica si el colaborador tiene fecha de retiro registrada.
 * @param {*} retiro
 * @returns {boolean}
 */
function estaRetiradoStaff_(retiro) {
  return String(retiro || '').trim() !== '';
}

/**
 * Extrae día y mes de una fecha de consulta (input HTML o hoy).
 * @param {string} [fechaConsulta] - Formato YYYY-MM-DD
 * @returns {{dia: number, mes: number}}
 */
function extraerDiaMesDeConsulta_(fechaConsulta) {
  var texto = String(fechaConsulta || '').trim();

  if (texto) {
    var iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      return {
        dia: parseInt(iso[3], 10),
        mes: parseInt(iso[2], 10)
      };
    }

    var partes = texto.split(/[\/\-\.]/);
    if (partes.length >= 3) {
      return {
        dia: parseInt(partes[0], 10),
        mes: parseInt(partes[1], 10)
      };
    }
  }

  var hoy = new Date();
  return {
    dia: hoy.getDate(),
    mes: hoy.getMonth() + 1
  };
}

/**
 * Etiqueta legible para la fecha consultada en cumpleaños.
 * @param {string} [fechaConsulta]
 * @returns {string}
 */
function formatearEtiquetaCumpleConsulta_(fechaConsulta) {
  var texto = String(fechaConsulta || '').trim();
  var hoy = new Date();
  var dmHoy = { dia: hoy.getDate(), mes: hoy.getMonth() + 1 };
  var dm = extraerDiaMesDeConsulta_(fechaConsulta);

  if (!texto && dm.dia === dmHoy.dia && dm.mes === dmHoy.mes) {
    return 'hoy';
  }
  if (texto && dm.dia === dmHoy.dia && dm.mes === dmHoy.mes) {
    return 'hoy';
  }

  var pad = function (n) {
    return n < 10 ? '0' + n : String(n);
  };

  if (texto.match(/^(\d{4})-(\d{2})-(\d{2})$/)) {
    var iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return pad(parseInt(iso[3], 10)) + '/' + pad(parseInt(iso[2], 10)) + '/' + iso[1];
  }

  return pad(dm.dia) + '/' + pad(dm.mes);
}

/**
 * Compara día y mes de nacimiento contra una fecha de consulta.
 * @param {*} fechaNacimiento
 * @param {string} [fechaConsulta] - YYYY-MM-DD o vacío para hoy
 * @returns {boolean}
 */
function esCumpleanosEnFecha_(fechaNacimiento, fechaConsulta) {
  var dmNac = extraerDiaMes_(fechaNacimiento);
  if (!dmNac) {
    return false;
  }

  var dmRef = extraerDiaMesDeConsulta_(fechaConsulta);
  return dmNac.dia === dmRef.dia && dmNac.mes === dmRef.mes;
}

/**
 * Compara día y mes de nacimiento contra la fecha actual.
 * @param {*} fechaNacimiento
 * @returns {boolean}
 */
function esCumpleanosHoy_(fechaNacimiento) {
  return esCumpleanosEnFecha_(fechaNacimiento, '');
}

/**
 * Mapea una fila de la hoja STAFF a objeto estructurado.
 * @param {Array} fila
 * @param {number} numeroFila
 * @returns {Object}
 */
function mapearRegistroStaff_(fila, numeroFila) {
  var fechaNac = convertirFecha(fila[2]);
  return {
    fila: numeroFila,
    idColaborador: formatearCeldaParaJson_(fila[0]),
    nombre: formatearCeldaParaJson_(fila[1]),
    fechaNacimiento: fechaNac,
    correo: formatearCeldaParaJson_(fila[3]),
    nomina: formatearCeldaParaJson_(fila[4]),
    empresa: formatearCeldaParaJson_(fila[5]),
    cargo: formatearCeldaParaJson_(fila[6]),
    ciudad: formatearCeldaParaJson_(fila[7]),
    retiro: convertirFecha(fila[8]),
    fechaCarga: formatearCeldaParaJson_(fila[9]),
    mesCumpleanos: extraerMesCumpleanos_(fila[2])
  };
}

/**
 * Lee todos los registros de la hoja STAFF.
 * @returns {Array<Object>}
 */
function leerTodosStaff_() {
  var ss = obtenerSpreadsheet();
  var hoja = ss.getSheetByName('STAFF');
  if (!hoja) {
    return [];
  }

  var filas = leerFilasDatos_(hoja, 10);
  var registros = [];

  for (var i = 0; i < filas.length; i++) {
    registros.push(mapearRegistroStaff_(filas[i], i + 2));
  }

  return registros;
}

/**
 * Construye metadatos de filtros (empresas y ciudades únicas).
 * @param {Array<Object>} registros
 * @returns {Object}
 */
function extraerMetaFiltrosStaff_(registros) {
  var empresas = {};
  var ciudades = {};

  for (var i = 0; i < registros.length; i++) {
    var emp = String(registros[i].empresa || '').trim();
    var ciu = String(registros[i].ciudad || '').trim();
    if (emp) {
      empresas[emp] = true;
    }
    if (ciu) {
      ciudades[ciu] = true;
    }
  }

  return {
    empresas: Object.keys(empresas).sort(),
    ciudades: Object.keys(ciudades).sort()
  };
}

/**
 * Formato reducido para tarjetas de cumpleaños.
 * @param {Object} reg
 * @returns {Object}
 */
function colaboradorParaCumpleanos_(reg) {
  var correo = String(reg.correo || '').trim();
  return {
    idColaborador: reg.idColaborador,
    nombre: reg.nombre,
    empresa: reg.empresa,
    cargo: reg.cargo,
    correo: correo,
    fechaNacimiento: reg.fechaNacimiento,
    sinCorreo: !correo
  };
}

/**
 * Formato para tabla de base general STAFF.
 * @param {Object} reg
 * @returns {Object}
 */
function colaboradorParaTabla_(reg) {
  var correo = String(reg.correo || '').trim();
  return {
    idColaborador: reg.idColaborador,
    nombre: reg.nombre,
    empresa: reg.empresa,
    cargo: reg.cargo,
    ciudad: reg.ciudad,
    correo: correo,
    fechaNacimiento: reg.fechaNacimiento,
    mesCumpleanos: reg.mesCumpleanos,
    sinCorreo: !correo
  };
}

/**
 * Lee mensaje del jefe desde CacheService.
 * @param {string} idColaborador
 * @returns {Object|null}
 */
function obtenerMensajeJefeInterno_(idColaborador) {
  var json = CacheService.getScriptCache().get(claveCacheMensajeJefe_(idColaborador));
  if (!json) {
    return null;
  }

  try {
    return JSON.parse(json);
  } catch (parseError) {
    return null;
  }
}

/**
 * Retorna colaboradores STAFF que cumplen años en la fecha indicada.
 * @param {string} [fechaConsulta] - YYYY-MM-DD; vacío = hoy
 * @returns {Object}
 */
function obtenerCumpleanerosStaffHoy(fechaConsulta) {
  try {
    var todos = leerTodosStaff_();
    var cumpleaneros = [];
    var etiqueta = formatearEtiquetaCumpleConsulta_(fechaConsulta);

    for (var i = 0; i < todos.length; i++) {
      var reg = todos[i];
      if (estaRetiradoStaff_(reg.retiro)) {
        continue;
      }
      if (!esCumpleanosEnFecha_(reg.fechaNacimiento, fechaConsulta)) {
        continue;
      }

      var item = colaboradorParaCumpleanos_(reg);
      var mensajeJefe = obtenerMensajeJefeInterno_(reg.idColaborador);
      item.tieneMensajeJefe = !!(mensajeJefe && mensajeJefe.mensaje);
      cumpleaneros.push(item);
    }

    return {
      exito: true,
      mensaje: cumpleaneros.length > 0
        ? 'Se encontraron ' + cumpleaneros.length + ' cumpleañero(s) Staff para el ' + etiqueta + '.'
        : 'No hay cumpleañeros Staff para el ' + etiqueta + '.',
      datos: cumpleaneros,
      fechaConsulta: etiqueta,
      actualizado: obtenerFechaHora_()
    };
  } catch (error) {
    registrarHistorialStaff_('Consulta cumpleaños', '', 'CUMPLEANOS_HOY', 'ERROR', error.message);
    return { exito: false, mensaje: error.message, datos: [] };
  }
}

/**
 * Retorna la base completa de colaboradores STAFF.
 * @returns {Object}
 */
function obtenerBaseStaff() {
  try {
    var registros = leerTodosStaff_();
    var datos = [];

    for (var i = 0; i < registros.length; i++) {
      datos.push(colaboradorParaTabla_(registros[i]));
    }

    return {
      exito: true,
      mensaje: 'Base Staff cargada correctamente.',
      datos: datos,
      meta: extraerMetaFiltrosStaff_(registros),
      total: datos.length,
      actualizado: obtenerFechaHora_()
    };
  } catch (error) {
    registrarHistorialStaff_('Base Staff', '', 'CONSULTA', 'ERROR', error.message);
    return { exito: false, mensaje: error.message, datos: [], meta: {}, total: 0 };
  }
}

/**
 * Filtra y pagina la base STAFF.
 * @param {Object} filtros
 * @returns {Object}
 */
function filtrarStaff(filtros) {
  try {
    filtros = filtros || {};
    var registros = leerTodosStaff_();
    var todos = [];

    for (var i = 0; i < registros.length; i++) {
      todos.push(colaboradorParaTabla_(registros[i]));
    }

    var busqueda = normalizarTexto(filtros.busqueda || '');
    var empresa = filtros.empresa || '';
    var ciudad = filtros.ciudad || '';
    var mes = parseInt(filtros.mes, 10);
    var pagina = Math.max(1, parseInt(filtros.pagina, 10) || 1);
    var porPagina = Math.max(
      5,
      Math.min(50, parseInt(filtros.porPagina, 10) || STAFF_PAGINA_POR_DEFECTO)
    );

    var filtrados = [];

    for (var j = 0; j < todos.length; j++) {
      var reg = todos[j];

      if (empresa && normalizarTexto(reg.empresa) !== normalizarTexto(empresa)) {
        continue;
      }
      if (ciudad && normalizarTexto(reg.ciudad) !== normalizarTexto(ciudad)) {
        continue;
      }
      if (!isNaN(mes) && mes >= 1 && mes <= 12 && reg.mesCumpleanos !== mes) {
        continue;
      }
      if (busqueda) {
        var textoBusqueda = normalizarTexto([
          reg.nombre, reg.empresa, reg.cargo, reg.ciudad, reg.correo, reg.fechaNacimiento
        ].join(' '));
        if (textoBusqueda.indexOf(busqueda) === -1) {
          continue;
        }
      }

      filtrados.push(reg);
    }

    filtrados.sort(function (a, b) {
      return normalizarTexto(a.nombre).localeCompare(normalizarTexto(b.nombre));
    });

    var total = filtrados.length;
    var totalPaginas = Math.max(1, Math.ceil(total / porPagina));
    if (pagina > totalPaginas) {
      pagina = totalPaginas;
    }

    var inicio = (pagina - 1) * porPagina;
    var paginaDatos = filtrados.slice(inicio, inicio + porPagina);

    return {
      exito: true,
      mensaje: 'Filtro aplicado correctamente.',
      datos: paginaDatos,
      paginacion: {
        pagina: pagina,
        porPagina: porPagina,
        total: total,
        totalPaginas: totalPaginas
      },
      meta: extraerMetaFiltrosStaff_(registros),
      actualizado: obtenerFechaHora_()
    };
  } catch (error) {
    registrarHistorialStaff_('Filtro Staff', '', 'FILTRO', 'ERROR', error.message);
    return {
      exito: false,
      mensaje: error.message,
      datos: [],
      paginacion: { pagina: 1, porPagina: STAFF_PAGINA_POR_DEFECTO, total: 0, totalPaginas: 1 },
      meta: {}
    };
  }
}

/**
 * Guarda temporalmente el mensaje del jefe en caché (7 días).
 * @param {string} idColaborador
 * @param {string} mensaje
 * @returns {Object}
 */
function guardarMensajeJefe(idColaborador, mensaje) {
  try {
    if (!idColaborador) {
      throw new Error('ID de colaborador requerido.');
    }

    mensaje = String(mensaje || '').trim();
    if (!mensaje) {
      throw new Error('El mensaje no puede estar vacío.');
    }

    var payload = {
      idColaborador: String(idColaborador).trim(),
      mensaje: mensaje,
      fechaGuardado: obtenerFechaHora_(),
      usuario: obtenerUsuario_()
    };

    CacheService.getScriptCache().put(
      claveCacheMensajeJefe_(idColaborador),
      JSON.stringify(payload),
      TTL_MENSAJE_JEFE_SEG
    );

    var nombreColaborador = String(idColaborador);
    var registros = leerTodosStaff_();
    for (var i = 0; i < registros.length; i++) {
      if (registros[i].idColaborador === idColaborador) {
        nombreColaborador = registros[i].nombre;
        break;
      }
    }

    registrarHistorialStaff_(
      nombreColaborador,
      '',
      'MENSAJE_JEFE',
      'EXITO',
      'Mensaje del jefe guardado en caché por 7 días.'
    );

    return {
      exito: true,
      mensaje: 'Mensaje del jefe guardado correctamente.',
      datos: payload
    };
  } catch (error) {
    registrarHistorialStaff_('Mensaje jefe', '', 'MENSAJE_JEFE', 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Consulta el mensaje del jefe previamente almacenado.
 * @param {string} idColaborador
 * @returns {Object}
 */
function obtenerMensajeJefe(idColaborador) {
  try {
    if (!idColaborador) {
      throw new Error('ID de colaborador requerido.');
    }

    var datos = obtenerMensajeJefeInterno_(idColaborador);

    return {
      exito: true,
      mensaje: datos
        ? 'Mensaje del jefe recuperado.'
        : 'No hay mensaje guardado para este colaborador.',
      datos: datos || {
        idColaborador: String(idColaborador).trim(),
        mensaje: ''
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: null };
  }
}

/**
 * Genera la clave de caché para token de enlace del jefe.
 * @param {string} token
 * @returns {string}
 */
function claveCacheTokenJefe_(token) {
  return PREFIJO_CACHE_TOKEN_JEFE + String(token || '').trim();
}

/**
 * Lee los datos asociados a un token de enlace del jefe.
 * @param {string} token
 * @returns {Object|null}
 */
function obtenerDatosTokenMensajeJefe_(token) {
  var json = CacheService.getScriptCache().get(claveCacheTokenJefe_(token));
  if (!json) {
    return null;
  }

  try {
    return JSON.parse(json);
  } catch (parseError) {
    return null;
  }
}

/**
 * Genera un enlace público temporal para que el jefe escriba el mensaje.
 * @param {string} idColaborador
 * @returns {Object}
 */
function generarEnlaceMensajeJefe(idColaborador) {
  try {
    idColaborador = String(idColaborador || '').trim();
    if (!idColaborador) {
      throw new Error('ID de colaborador requerido.');
    }

    var colaborador = obtenerStaffPorId_(idColaborador);
    if (!colaborador) {
      throw new Error('Colaborador no encontrado.');
    }
    if (estaRetiradoStaff_(colaborador.retiro)) {
      throw new Error('El colaborador no está disponible para felicitación.');
    }

    var token = Utilities.getUuid().replace(/-/g, '');
    var payload = {
      idColaborador: idColaborador,
      nombre: colaborador.nombre,
      empresa: colaborador.empresa,
      creado: obtenerFechaHora_()
    };

    CacheService.getScriptCache().put(
      claveCacheTokenJefe_(token),
      JSON.stringify(payload),
      TTL_MENSAJE_JEFE_SEG
    );

    var urlBase = obtenerUrlWebApp_();
    if (!urlBase) {
      throw new Error(
        'No se pudo obtener la URL de la aplicación. ' +
        'Vaya a Configuración → Despliegue web y pegue la URL /exec de su implementación.'
      );
    }

    var separador = urlBase.indexOf('?') >= 0 ? '&' : '?';
    var enlace = normalizarUrlWebApp_(urlBase) + separador +
      'accion=mensajeJefe&token=' + encodeURIComponent(token);

    return {
      exito: true,
      mensaje: 'Enlace generado correctamente.',
      datos: {
        enlace: enlace,
        token: token,
        nombre: colaborador.nombre,
        empresa: colaborador.empresa
      }
    };
  } catch (error) {
    registrarHistorialStaff_('Enlace jefe', '', 'MENSAJE_JEFE', 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Genera el texto para solicitar mensaje al jefe, incluyendo enlace público.
 * @param {string} idColaborador
 * @param {string} nombre
 * @returns {Object}
 */
function copiarTextoSolicitudJefe(idColaborador, nombre) {
  try {
    idColaborador = String(idColaborador || '').trim();
    nombre = String(nombre || '').trim();

    if (!idColaborador) {
      throw new Error('ID de colaborador requerido.');
    }

    if (!nombre) {
      var colaborador = obtenerStaffPorId_(idColaborador);
      nombre = colaborador ? colaborador.nombre : idColaborador;
    }

    var enlaceRes = generarEnlaceMensajeJefe(idColaborador);
    if (!enlaceRes.exito) {
      throw new Error(enlaceRes.mensaje || 'No se pudo generar el enlace.');
    }

    var enlace = enlaceRes.datos.enlace;
    var texto = 'Hola. Queremos preparar una felicitación especial de cumpleaños para ' + nombre +
      '. ¿Podrías compartirnos unas palabras o un mensaje personalizado para incluirlo en su tarjeta?\n\n' +
      'Puede escribir su mensaje directamente en el siguiente enlace (válido por 7 días):\n' + enlace;

    registrarHistorialStaff_(
      nombre,
      enlaceRes.datos.empresa || '',
      'MENSAJE_JEFE',
      'EXITO',
      'Enlace de solicitud generado para el jefe.'
    );

    return {
      exito: true,
      mensaje: 'Texto y enlace generados correctamente.',
      datos: {
        texto: texto,
        nombre: nombre,
        enlace: enlace,
        token: enlaceRes.datos.token
      }
    };
  } catch (error) {
    registrarHistorialStaff_(nombre || String(idColaborador), '', 'MENSAJE_JEFE', 'ERROR', error.message);
    return { exito: false, mensaje: error.message, datos: null };
  }
}

/**
 * Carga datos del panel público para que el jefe escriba el mensaje.
 * @param {string} token
 * @returns {Object}
 */
function obtenerPanelMensajeJefe(token) {
  try {
    token = String(token || '').trim();
    if (!token) {
      throw new Error('Token de enlace no proporcionado.');
    }

    var datosToken = obtenerDatosTokenMensajeJefe_(token);
    if (!datosToken) {
      throw new Error('El enlace no es válido o ha expirado. Solicite uno nuevo al equipo de RRHH.');
    }

    var mensajeGuardado = obtenerMensajeJefeInterno_(datosToken.idColaborador);

    return {
      exito: true,
      mensaje: 'Panel cargado correctamente.',
      datos: {
        nombreColaborador: datosToken.nombre,
        empresa: datosToken.empresa,
        mensajeActual: mensajeGuardado ? mensajeGuardado.mensaje : ''
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: null };
  }
}

/**
 * Guarda el mensaje enviado por el jefe desde el enlace público.
 * @param {string} token
 * @param {string} mensaje
 * @returns {Object}
 */
function enviarMensajeJefeDesdeEnlace(token, mensaje) {
  try {
    token = String(token || '').trim();
    if (!token) {
      throw new Error('Token de enlace no proporcionado.');
    }

    var datosToken = obtenerDatosTokenMensajeJefe_(token);
    if (!datosToken) {
      throw new Error('El enlace no es válido o ha expirado.');
    }

    mensaje = String(mensaje || '').trim();
    if (!mensaje) {
      throw new Error('Escriba un mensaje antes de enviar.');
    }

    var payload = {
      idColaborador: datosToken.idColaborador,
      mensaje: mensaje,
      fechaGuardado: obtenerFechaHora_(),
      usuario: 'Jefe (enlace)'
    };

    CacheService.getScriptCache().put(
      claveCacheMensajeJefe_(datosToken.idColaborador),
      JSON.stringify(payload),
      TTL_MENSAJE_JEFE_SEG
    );

    registrarHistorialStaff_(
      datosToken.nombre,
      datosToken.empresa || '',
      'MENSAJE_JEFE',
      'EXITO',
      'Mensaje del jefe recibido vía enlace público.'
    );

    return {
      exito: true,
      mensaje: '¡Gracias! Su mensaje fue guardado y se incluirá en la tarjeta de cumpleaños.',
      datos: payload
    };
  } catch (error) {
    registrarHistorialStaff_('Enlace jefe', '', 'MENSAJE_JEFE', 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Busca un colaborador STAFF por ID.
 * @param {string} idColaborador
 * @returns {Object|null}
 */
function obtenerStaffPorId_(idColaborador) {
  var id = String(idColaborador || '').trim();
  if (!id) {
    return null;
  }

  var registros = leerTodosStaff_();
  for (var i = 0; i < registros.length; i++) {
    if (String(registros[i].idColaborador) === id) {
      return registros[i];
    }
  }

  return null;
}

/**
 * Formatea plantilla para respuesta de felicitación.
 * @param {Object} plantilla
 * @returns {Object}
 */
function formatearPlantillaFelicitacion_(plantilla) {
  if (!plantilla) {
    return null;
  }

  return {
    fila: plantilla.fila,
    empresa: plantilla.empresa,
    nombrePlantilla: plantilla.nombrePlantilla,
    fileId: plantilla.fileId,
    urlImagen: plantilla.urlImagen,
    urlVistaPrevia: plantilla.urlVistaPrevia || construirUrlVistaPrevia_(plantilla.fileId)
  };
}

/**
 * Obtiene todos los datos necesarios para preparar una felicitación Staff.
 * @param {string} idColaborador
 * @returns {Object}
 */
function obtenerDatosFelicitacionStaff(idColaborador) {
  var nombre = '';
  var empresa = '';

  try {
    if (!idColaborador) {
      throw new Error('ID de colaborador requerido.');
    }

    var colaborador = obtenerStaffPorId_(idColaborador);
    if (!colaborador) {
      throw new Error('Colaborador STAFF no encontrado.');
    }

    if (estaRetiradoStaff_(colaborador.retiro)) {
      throw new Error('El colaborador tiene fecha de retiro y no puede recibir felicitación.');
    }

    nombre = colaborador.nombre;
    empresa = colaborador.empresa;

    var plantillaRes = obtenerPlantillaAleatoria(empresa);
    if (!plantillaRes.exito) {
      throw new Error(plantillaRes.mensaje);
    }

    var mensajeRes = obtenerMensajeInstitucionalAleatorio(empresa);
    if (!mensajeRes.exito) {
      throw new Error(mensajeRes.mensaje);
    }

    var mensajeJefeData = obtenerMensajeJefeInterno_(idColaborador);
    var correo = String(colaborador.correo || '').trim();

    return {
      exito: true,
      mensaje: 'Datos de felicitación preparados correctamente.',
      datos: {
        idColaborador: colaborador.idColaborador,
        nombre: colaborador.nombre,
        empresa: colaborador.empresa,
        correo: correo,
        cargo: colaborador.cargo,
        sinCorreo: !correo,
        plantilla: formatearPlantillaFelicitacion_(plantillaRes.datos),
        mensajeInstitucional: mensajeRes.datos.mensaje,
        nombreMensajeInstitucional: mensajeRes.datos.nombreMensaje,
        mensajeJefe: mensajeJefeData ? mensajeJefeData.mensaje : ''
      }
    };
  } catch (error) {
    registrarHistorialStaff_(nombre || String(idColaborador), empresa, 'FELICITACION', 'ERROR', error.message);
    return { exito: false, mensaje: error.message, datos: null };
  }
}

/**
 * Registra en HISTORIAL la apertura de vista previa de felicitación.
 * @param {string} idColaborador
 * @param {Object} resumen
 * @returns {Object}
 */
function registrarVistaPrevia(idColaborador, resumen) {
  try {
    resumen = resumen || {};
    var colaborador = obtenerStaffPorId_(idColaborador);
    var nombre = colaborador ? colaborador.nombre : String(idColaborador);
    var empresa = colaborador ? colaborador.empresa : (resumen.empresa || '');

    registrarHistorial(
      nombre,
      empresa,
      'STAFF',
      'Vista previa',
      resumen.plantilla || '',
      resumen.mensaje || '',
      'Vista previa de felicitación abierta.'
    );

    return { exito: true, mensaje: 'Vista previa registrada en historial.' };
  } catch (error) {
    registrarHistorialStaff_('Vista previa', '', 'FELICITACION', 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Registra en HISTORIAL la generación de una felicitación Staff.
 * @param {string} nombre
 * @param {string} empresa
 * @param {string} plantilla
 * @param {string} mensaje
 * @returns {Object}
 */
function registrarFelicitacionGenerada(nombre, empresa, plantilla, mensaje) {
  try {
    registrarHistorial(
      nombre || '',
      empresa || '',
      'STAFF',
      'Felicitación generada',
      plantilla || '',
      mensaje || '',
      'Tarjeta PNG generada desde HTML Canvas.'
    );

    return { exito: true, mensaje: 'Felicitación registrada en historial.' };
  } catch (error) {
    registrarHistorialStaff_(nombre || 'Felicitación', empresa || '', 'FELICITACION', 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Actualiza métricas Staff para el dashboard.
 * @returns {Object}
 */
function actualizarDashboardStaff() {
  try {
    var resultado = obtenerCumpleanerosStaffHoy();

    return {
      exito: true,
      mensaje: 'Dashboard Staff actualizado.',
      datos: {
        total: (resultado.datos || []).length,
        cumpleaneros: resultado.datos || [],
        actualizado: obtenerFechaHora_()
      }
    };
  } catch (error) {
    registrarHistorialStaff_('Dashboard Staff', '', 'DASHBOARD', 'ERROR', error.message);
    return {
      exito: false,
      mensaje: error.message,
      datos: { total: 0, cumpleaneros: [], actualizado: obtenerFechaHora_() }
    };
  }
}

/**********************
 * POWER AUTOMATE / OUTLOOK
 **********************/

/**
 * Lee un valor de la hoja CONFIGURACION por clave.
 * @param {string} clave
 * @returns {string}
 */
function formatearValorCeldaConfig_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    if (valor.getFullYear() < 2000) {
      return Utilities.formatDate(valor, ZONA_HORARIA_MISION, 'HH:mm');
    }
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
  }
  return String(valor || '').trim();
}

/**
 * Normaliza una hora de configuración (HH:mm) desde texto o fecha de hoja.
 * @param {*} valor
 * @returns {string}
 */
function normalizarHoraMision_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, ZONA_HORARIA_MISION, 'HH:mm');
  }
  var texto = String(valor || '').trim().replace(/^'/, '');
  if (/^\d{2}:\d{2}$/.test(texto)) {
    return texto;
  }
  var coincidencia = texto.match(/(\d{1,2}):(\d{2})/);
  if (coincidencia) {
    var horas = coincidencia[1];
    var minutos = coincidencia[2];
    return (horas.length === 1 ? '0' : '') + horas + ':' + minutos;
  }
  return HORA_ENVIO_MISION_DEFAULT;
}

/**
 * Minutos transcurridos desde medianoche (hora Colombia HH:mm).
 * @param {string} horaTexto
 * @returns {number}
 */
function minutosDelDiaMision_(horaTexto) {
  var partes = normalizarHoraMision_(horaTexto).split(':');
  return (parseInt(partes[0], 10) * 60) + parseInt(partes[1], 10);
}

/**
 * Indica si la hora actual está dentro de la ventana programada.
 * @param {string} horaActual
 * @param {string} horaConfig
 * @param {number} [ventanaMinutos]
 * @returns {boolean}
 */
function horaMisionEnVentana_(horaActual, horaConfig, ventanaMinutos) {
  ventanaMinutos = ventanaMinutos || VENTANA_MINUTOS_ENVIO_MISION;
  var actual = minutosDelDiaMision_(horaActual);
  var config = minutosDelDiaMision_(horaConfig);
  return actual >= config && actual < (config + ventanaMinutos);
}

/**
 * Registra latido del cron para diagnóstico en el panel.
 * @param {string} detalle
 */
function registrarLatidoCronMision_(detalle) {
  var props = PropertiesService.getScriptProperties();
  props.setProperty(
    PROPIEDAD_MISION_CRON_ULTIMO_LATIDO,
    Utilities.formatDate(new Date(), ZONA_HORARIA_MISION, 'dd/MM/yyyy HH:mm:ss')
  );
  props.setProperty(PROPIEDAD_MISION_CRON_ULTIMO_DETALLE, String(detalle || '').substring(0, 500));
}

/**
 * Lee estado del último latido del cron Misión.
 * @returns {Object}
 */
function obtenerEstadoLatidoCronMision_() {
  var props = PropertiesService.getScriptProperties();
  return {
    ultimoLatido: props.getProperty(PROPIEDAD_MISION_CRON_ULTIMO_LATIDO) || '',
    ultimoDetalle: props.getProperty(PROPIEDAD_MISION_CRON_ULTIMO_DETALLE) || ''
  };
}

/**
 * Normaliza estructura de cola pendiente Misión.
 * @param {Object|null} pendiente
 * @returns {Object|null}
 */
function normalizarColaPendienteMision_(pendiente) {
  if (!pendiente || !pendiente.items) {
    return null;
  }
  pendiente.indice = pendiente.indice || 0;
  pendiente.exitos = pendiente.exitos || 0;
  pendiente.errores = pendiente.errores || 0;
  pendiente.fallidos = pendiente.fallidos || [];
  pendiente.fase = pendiente.fase || 'CANVAS_FALLBACK';
  pendiente.procesandoCliente = !!pendiente.procesandoCliente;
  pendiente.procesandoDesde = pendiente.procesandoDesde || '';
  return pendiente;
}

/**
 * Persiste la cola pendiente Misión.
 * @param {Object} pendiente
 */
function persistirColaPendienteMision_(pendiente) {
  PropertiesService.getScriptProperties().setProperty(
    PROPIEDAD_MISION_ENVIO_PENDIENTE,
    JSON.stringify(pendiente)
  );
}

/**
 * Construye mapa de colaboradores con envío EXITO hoy.
 * @returns {Object.<string, boolean>}
 */
function construirCacheEnviosExitososHoyMision_() {
  var cache = {};
  var hoy = Utilities.formatDate(new Date(), ZONA_HORARIA_MISION, 'dd/MM/yyyy');
  var historial = obtenerHistorialEnviosMision({ limite: 500 });

  if (historial.exito && historial.datos) {
    for (var i = 0; i < historial.datos.length; i++) {
      var fila = historial.datos[i];
      if (String(fila.fecha).indexOf(hoy) === 0 && normalizarTexto(fila.resultado) === 'EXITO') {
        var id = String(fila.idColaborador || '').trim();
        if (id) {
          cache[id] = true;
        }
      }
    }
  }

  return cache;
}

/**
 * Indica si el colaborador ya recibió correo EXITO hoy.
 * @param {string} idColaborador
 * @param {Object} [cache]
 * @returns {boolean}
 */
function colaboradorYaRecibioCorreoHoyMision_(idColaborador, cache) {
  idColaborador = String(idColaborador || '').trim();
  if (!idColaborador) {
    return false;
  }
  cache = cache || construirCacheEnviosExitososHoyMision_();
  return !!cache[idColaborador];
}

/**
 * Filtra colaboradores sin duplicar por id y excluye ya enviados hoy.
 * @param {Array<Object>} colaboradores
 * @param {Object} [cache]
 * @returns {Array<Object>}
 */
function filtrarColaboradoresPendientesEnvioMision_(colaboradores, cache) {
  cache = cache || construirCacheEnviosExitososHoyMision_();
  var items = [];
  var vistos = {};

  for (var i = 0; i < colaboradores.length; i++) {
    var col = colaboradores[i];
    var id = String(col.idColaborador || '').trim();
    if (!id || vistos[id] || colaboradorYaRecibioCorreoHoyMision_(id, cache)) {
      continue;
    }
    vistos[id] = true;
    items.push(prepararDatosEnvioMision_(col));
  }

  return items;
}

/**
 * Guarda cola canvas para envío automático (único canal de envío real).
 * @param {Array<Object>} colaboradores
 * @param {string} horaConfig
 * @returns {number}
 */
function guardarColaCanvasMision_(colaboradores, horaConfig) {
  var ahora = new Date();
  var diaHoy = Utilities.formatDate(ahora, ZONA_HORARIA_MISION, 'yyyy-MM-dd');
  var items = filtrarColaboradoresPendientesEnvioMision_(colaboradores);

  if (items.length === 0) {
    limpiarEnvioMisionPendiente_();
    return 0;
  }

  persistirColaPendienteMision_({
    dia: diaHoy,
    hora: horaConfig,
    fase: 'CANVAS_FALLBACK',
    items: items,
    indice: 0,
    exitos: 0,
    errores: 0,
    fallidos: [],
    procesandoCliente: false,
    procesandoDesde: '',
    creado: obtenerFechaHora_()
  });

  return items.length;
}

/**
 * Libera el bloqueo de procesamiento canvas (si el cliente falló a mitad de cola).
 */
function liberarProcesamientoCanvasMision_() {
  var pendiente = obtenerEnvioMisionPendiente_();
  if (!pendiente) {
    return;
  }
  pendiente.procesandoCliente = false;
  pendiente.procesandoDesde = '';
  persistirColaPendienteMision_(pendiente);
}

/**
 * Obtiene envíos pendientes del día (fallback canvas).
 * @returns {Object|null}
 */
function obtenerEnvioMisionPendiente_() {
  var raw = PropertiesService.getScriptProperties().getProperty(PROPIEDAD_MISION_ENVIO_PENDIENTE);
  if (!raw) {
    return null;
  }
  try {
    return normalizarColaPendienteMision_(JSON.parse(raw));
  } catch (error) {
    return null;
  }
}

/**
 * Reconvierte cola canvas a servidor para reintentar en la ventana horaria.
 * @param {Object} pendiente
 * @returns {Object}
 */
function reactivarColaServidorMision_(pendiente) {
  if (!pendiente || pendiente.fase !== 'CANVAS_FALLBACK' || !pendiente.items || !pendiente.items.length) {
    return pendiente;
  }

  var reactivada = {
    dia: pendiente.dia,
    hora: pendiente.hora,
    fase: 'SERVIDOR',
    items: pendiente.items.slice(),
    indice: 0,
    exitos: pendiente.exitos || 0,
    errores: 0,
    fallidos: [],
    creado: pendiente.creado || obtenerFechaHora_(),
    reintentos: (pendiente.reintentos || 0) + 1
  };
  persistirColaPendienteMision_(reactivada);
  return reactivada;
}

/**
 * Promueve envíos incompletos del servidor a cola canvas al cerrar la ventana horaria.
 * @param {string} horaConfig
 */
function promoverColaServidorACanvasMision_(horaConfig) {
  var pendiente = obtenerEnvioMisionPendiente_();
  if (!pendiente || pendiente.fase !== 'SERVIDOR') {
    return;
  }

  var restantes = [];
  for (var i = pendiente.indice; i < pendiente.items.length; i++) {
    restantes.push(pendiente.items[i]);
  }

  var paraCanvas = (pendiente.fallidos || []).concat(restantes);
  if (paraCanvas.length === 0) {
    return;
  }

  pendiente.fase = 'CANVAS_FALLBACK';
  pendiente.items = paraCanvas;
  pendiente.indice = 0;
  pendiente.fallidos = [];
  persistirColaPendienteMision_(pendiente);
  registrarLatidoCronMision_(
    'Ventana cerrada (' + horaConfig + '). ' + paraCanvas.length +
    ' envío(s) pendiente(s) para completar al abrir Misión.'
  );
}

/**
 * Finaliza la cola tras procesamiento servidor.
 * @param {Object} pendiente
 * @param {string} diaHoy
 * @param {boolean} ignorarDia
 */
function finalizarColaServidorMision_(pendiente, diaHoy, ignorarDia) {
  var props = PropertiesService.getScriptProperties();
  var exitos = pendiente.exitos;
  var errores = pendiente.errores;

  if (pendiente.fallidos.length > 0) {
    persistirColaPendienteMision_({
      dia: pendiente.dia,
      hora: pendiente.hora,
      fase: 'CANVAS_FALLBACK',
      items: pendiente.fallidos.slice(),
      indice: 0,
      exitos: exitos,
      errores: errores,
      fallidos: [],
      creado: pendiente.creado
    });
    if (!ignorarDia && exitos > 0) {
      props.setProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA, diaHoy);
    }
    registrarLatidoCronMision_(
      'Servidor: ' + exitos + ' OK, ' + errores +
      ' error(es). Pendientes canvas: ' + pendiente.fallidos.length + '.'
    );
    return;
  }

  if (!ignorarDia && exitos > 0) {
    props.setProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA, diaHoy);
  }
  limpiarEnvioMisionPendiente_();
}

/**
 * Limpia la cola de envíos pendientes.
 */
function limpiarEnvioMisionPendiente_() {
  PropertiesService.getScriptProperties().deleteProperty(PROPIEDAD_MISION_ENVIO_PENDIENTE);
}

/**
 * Reinicia bloqueo diario del envío automático (pruebas).
 * @returns {Object}
 */
function limpiarBloqueoEnvioAutomaticoMision() {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA);
  limpiarEnvioMisionPendiente_();
  registrarHistorialMision_('Envío automático', '', 'CONFIG', 'EXITO',
    'Bloqueo diario y cola pendiente reiniciados manualmente.');
  return {
    exito: true,
    mensaje: 'Bloqueo reiniciado. El envío automático puede volver a ejecutarse hoy.'
  };
}

function leerValorConfiguracion_(clave) {
  var ss = obtenerSpreadsheet();
  var hoja = ss.getSheetByName('CONFIGURACION');
  if (!hoja || hoja.getLastRow() <= 1) {
    return '';
  }

  var ultimaFila = hoja.getLastRow();
  var datos = hoja.getRange(2, 1, ultimaFila, 2).getValues();
  var claveNorm = normalizarTexto(clave);

  for (var i = 0; i < datos.length; i++) {
    if (normalizarTexto(datos[i][0]) === claveNorm) {
      return formatearValorCeldaConfig_(datos[i][1]);
    }
  }

  return '';
}

/**
 * Escribe o actualiza un valor en la hoja CONFIGURACION.
 * @param {string} clave
 * @param {string} valor
 * @param {string} descripcion
 */
function escribirValorConfiguracion_(clave, valor, descripcion) {
  var ss = obtenerSpreadsheet();
  var hoja = ss.getSheetByName('CONFIGURACION');
  if (!hoja) {
    throw new Error('La hoja CONFIGURACION no existe.');
  }

  clave = String(clave || '').trim();
  valor = String(valor || '').trim();
  descripcion = String(descripcion || '');

  if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, 3).setValues([['CLAVE', 'VALOR', 'DESCRIPCION']]);
    hoja.setFrozenRows(1);
  }

  if (hoja.getLastRow() <= 1) {
    hoja.appendRow([clave, valor, descripcion]);
    return;
  }

  var numFilas = hoja.getLastRow() - 1;
  var datos = hoja.getRange(2, 1, numFilas, 1).getValues();
  var claveNorm = normalizarTexto(clave);

  for (var i = 0; i < datos.length; i++) {
    if (normalizarTexto(datos[i][0]) === claveNorm) {
      hoja.getRange(i + 2, 2, 1, 2).setValues([[valor, descripcion]]);
      return;
    }
  }

  hoja.appendRow([clave, valor, descripcion]);
}

/**
 * Asegura que exista la URL de Power Automate STAFF en CONFIGURACION.
 */
function asegurarConfigPowerAutomateStaff_() {
  try {
    var actual = leerValorConfiguracion_(CLAVE_POWER_AUTOMATE_STAFF_URL);
    if (actual) {
      return;
    }

    escribirValorConfiguracion_(
      CLAVE_POWER_AUTOMATE_STAFF_URL,
      URL_POWER_AUTOMATE_STAFF_DEFAULT,
      'URL del flujo Power Automate para borradores Outlook STAFF'
    );
  } catch (error) {
    Logger.log('asegurarConfigPowerAutomateStaff_: ' + error.message);
  }
}

/**
 * Asegura que exista la configuración de cuenta Outlook para borradores.
 */
function asegurarConfigOutlookRemitenteBorradores_() {
  try {
    var actual = leerValorConfiguracion_(CLAVE_OUTLOOK_REMITENTE_BORRADORES);
    if (actual) {
      return;
    }

    escribirValorConfiguracion_(
      CLAVE_OUTLOOK_REMITENTE_BORRADORES,
      obtenerUsuario_(),
      'Cuenta Outlook donde Power Automate debe crear los borradores'
    );
  } catch (error) {
    Logger.log('asegurarConfigOutlookRemitenteBorradores_: ' + error.message);
  }
}

/**
 * Obtiene la cuenta Outlook configurada para crear borradores.
 * @returns {string}
 */
function obtenerOutlookRemitenteBorradores_() {
  asegurarConfigOutlookRemitenteBorradores_();
  return leerValorConfiguracion_(CLAVE_OUTLOOK_REMITENTE_BORRADORES) || obtenerUsuario_();
}

/**
 * Guarda la cuenta Outlook donde se crearán los borradores.
 * @param {string} correo
 * @returns {Object}
 */
function guardarOutlookRemitenteBorradores(correo) {
  try {
    correo = String(correo || '').trim().toLowerCase();
    if (!correo || correo.indexOf('@') === -1) {
      throw new Error('Ingrese un correo Outlook válido.');
    }

    escribirValorConfiguracion_(
      CLAVE_OUTLOOK_REMITENTE_BORRADORES,
      correo,
      'Cuenta Outlook donde Power Automate debe crear los borradores'
    );

    return {
      exito: true,
      mensaje: 'Cuenta Outlook para borradores guardada correctamente.',
      datos: { correo: correo }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Retorna la cuenta Outlook configurada para borradores.
 * @returns {Object}
 */
function obtenerOutlookRemitenteBorradores() {
  try {
    var correo = obtenerOutlookRemitenteBorradores_();
    return {
      exito: true,
      mensaje: 'Cuenta Outlook obtenida correctamente.',
      datos: correo
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: '' };
  }
}

/**
 * Restablece la URL por defecto del flujo Power Automate STAFF.
 * @returns {Object}
 */
function restablecerUrlPowerAutomateStaff() {
  try {
    escribirValorConfiguracion_(
      CLAVE_POWER_AUTOMATE_STAFF_URL,
      URL_POWER_AUTOMATE_STAFF_DEFAULT,
      'URL del flujo Power Automate para borradores Outlook STAFF'
    );

    return {
      exito: true,
      mensaje: 'URL de Power Automate restablecida al valor por defecto.',
      datos: { url: URL_POWER_AUTOMATE_STAFF_DEFAULT }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Guarda manualmente la URL del flujo Power Automate STAFF.
 * @param {string} url
 * @returns {Object}
 */
function guardarUrlPowerAutomateStaff(url) {
  try {
    url = String(url || '').trim();
    if (!url || url.indexOf('powerautomate') === -1) {
      throw new Error('URL de Power Automate no válida.');
    }

    escribirValorConfiguracion_(
      CLAVE_POWER_AUTOMATE_STAFF_URL,
      url,
      'URL del flujo Power Automate para borradores Outlook STAFF'
    );

    return {
      exito: true,
      mensaje: 'URL de Power Automate guardada correctamente.',
      datos: { url: url }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Escapa texto para incluirlo de forma segura en HTML de correo.
 * @param {string} texto
 * @returns {string}
 */
function escaparHtmlCorreo_(texto) {
  return String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '<br>');
}

/**
 * Obtiene la configuración completa desde la hoja CONFIGURACION.
 * @returns {Object}
 */
function obtenerConfiguracion() {
  try {
    asegurarConfigPowerAutomateStaff_();
    var ss = obtenerSpreadsheet();
    var hoja = ss.getSheetByName('CONFIGURACION');
    var config = {};

    if (hoja && hoja.getLastRow() > 1) {
      var numFilas = hoja.getLastRow() - 1;
      var datos = hoja.getRange(2, 1, numFilas, 3).getValues();

      for (var i = 0; i < datos.length; i++) {
        var clave = String(datos[i][0] || '').trim();
        if (!clave) {
          continue;
        }
        config[clave] = {
          valor: String(datos[i][1] || '').trim(),
          descripcion: String(datos[i][2] || '').trim()
        };
      }
    }

    return {
      exito: true,
      mensaje: 'Configuración obtenida correctamente.',
      datos: config
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: {} };
  }
}

/**
 * Obtiene la URL del flujo Power Automate para STAFF.
 * @returns {Object}
 */
function obtenerUrlPowerAutomateStaff() {
  try {
    var configRes = obtenerConfiguracion();
    if (!configRes.exito) {
      throw new Error(configRes.mensaje);
    }

    var entrada = configRes.datos[CLAVE_POWER_AUTOMATE_STAFF_URL];
    var url = entrada ? entrada.valor : leerValorConfiguracion_(CLAVE_POWER_AUTOMATE_STAFF_URL);

    if (!url) {
      throw new Error('No se encontró la URL de Power Automate en CONFIGURACION.');
    }

    return {
      exito: true,
      mensaje: 'URL de Power Automate obtenida correctamente.',
      datos: url
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: '' };
  }
}

/**
 * Elimina el prefijo data URL y retorna Base64 puro.
 * @param {string} base64
 * @returns {string}
 */
function limpiarBase64Imagen_(base64) {
  var texto = String(base64 || '').trim();
  if (!texto) {
    return '';
  }

  var indice = texto.indexOf('base64,');
  if (indice !== -1) {
    return texto.substring(indice + 7);
  }

  return texto.replace(/^data:image\/[^;]+;base64,/i, '');
}

/**
 * Construye el asunto del correo de felicitación.
 * @param {string} nombre
 * @returns {string}
 */
function construirAsuntoCorreo(nombre) {
  nombre = String(nombre || '').trim() || 'Colaborador';
  return '\uD83C\uDF89 \u00a1Feliz cumplea\u00f1os, ' + nombre + '!';
}

/**
 * Bloque HTML con la tarjeta embebida en base64 (mismo criterio de la versión que funcionaba).
 * Si la imagen supera el límite, no se inserta en el cuerpo (sigue como adjunto vía Power Automate).
 * @param {string} imagenBase64
 * @param {string} imagenMime
 * @returns {string}
 */
function construirBloqueImagenCorreo_(imagenBase64, imagenMime) {
  imagenBase64 = limpiarBase64Imagen_(imagenBase64);
  if (!imagenBase64 || imagenBase64.length > MAX_BASE64_INLINE_CORREO_) {
    return '';
  }

  imagenMime = String(imagenMime || 'image/jpeg').trim() || 'image/jpeg';

  return '<tr><td align="center" style="padding:24px 24px 8px 24px;">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="552" ' +
      'style="width:552px;max-width:552px;margin:0 auto;">' +
      '<tr><td align="center" style="padding:0;line-height:0;font-size:0;">' +
        '<img src="data:' + imagenMime + ';base64,' + imagenBase64 + '" ' +
          'width="552" alt="Tarjeta de cumplea&ntilde;os" ' +
          'style="display:block;width:552px;max-width:552px;height:auto;margin:0 auto;' +
            'border:0;border-radius:8px;outline:none;text-decoration:none;' +
            '-ms-interpolation-mode:bicubic;" />' +
      '</td></tr>' +
    '</table>' +
  '</td></tr>';
}

/**
 * Construye el cuerpo HTML del correo de felicitación (compatible Outlook).
 * @param {string} nombre
 * @param {string} mensajeInstitucional
 * @param {string} mensajeJefe
 * @param {string} imagenBase64 Base64 puro de la tarjeta (JPEG optimizado para correo)
 * @param {string} imagenMime MIME de la imagen (image/jpeg por defecto)
 * @param {Object} [opciones]
 * @param {boolean} [opciones.incluirFirmaEmpresarial] Si true, añade la firma Vensure integrada
 * @returns {string}
 */
function construirCuerpoCorreo(nombre, mensajeInstitucional, mensajeJefe, imagenBase64, imagenMime, opciones) {
  nombre = String(nombre || '').trim() || 'Colaborador';
  mensajeInstitucional = String(mensajeInstitucional || '').trim();
  mensajeJefe = String(mensajeJefe || '').trim();
  imagenBase64 = limpiarBase64Imagen_(imagenBase64);
  imagenMime = String(imagenMime || 'image/jpeg').trim() || 'image/jpeg';
  opciones = opciones || {};

  var bloqueImagen = construirBloqueImagenCorreo_(imagenBase64, imagenMime);

  var bloqueJefe = '';
  if (mensajeJefe) {
    bloqueJefe =
      '<tr><td style="padding:0 32px 24px 32px;">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" ' +
          'style="background-color:#FFF7ED;border:1px solid #FED7AA;border-radius:8px;">' +
          '<tr><td style="padding:16px 24px 8px 24px;font-family:Arial,Helvetica,sans-serif;' +
            'font-size:13px;line-height:20px;color:#868e96;text-align:center;letter-spacing:2px;">' +
            '&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;' +
          '</td></tr>' +
          '<tr><td style="padding:8px 24px 4px 24px;font-family:Arial,Helvetica,sans-serif;' +
            'font-size:15px;line-height:22px;font-weight:bold;color:#FC7208;">' +
            'Mensaje de tu l&iacute;der' +
          '</td></tr>' +
          '<tr><td style="padding:0 24px 16px 24px;font-family:Arial,Helvetica,sans-serif;' +
            'font-size:15px;line-height:24px;color:#495057;">' +
            escaparHtmlCorreo_(mensajeJefe) +
          '</td></tr>' +
          '<tr><td style="padding:0 24px 16px 24px;font-family:Arial,Helvetica,sans-serif;' +
            'font-size:13px;line-height:20px;color:#868e96;text-align:center;letter-spacing:2px;">' +
            '&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;&#9472;' +
          '</td></tr>' +
        '</table>' +
      '</td></tr>';
  }

  return '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="margin:0;padding:0;background-color:#FFF7ED;">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#FFF7ED;padding:24px 0;">' +
      '<tr><td align="center">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" ' +
          'style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #FED7AA;border-radius:12px;overflow:hidden;">' +
          bloqueImagen +
          '<tr><td style="background-color:#FC7208;padding:28px 32px;text-align:center;">' +
            '<p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:26px;' +
              'line-height:32px;font-weight:bold;color:#ffffff;">' +
              '\u00a1Feliz cumplea\u00f1os, ' + escaparHtmlCorreo_(nombre) + '!' +
            '</p>' +
            '<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:15px;' +
              'line-height:22px;color:#FFE8CC;">Hoy celebramos un d\u00eda muy especial.</p>' +
          '</td></tr>' +
          '<tr><td style="padding:28px 32px 16px 32px;font-family:Arial,Helvetica,sans-serif;' +
            'font-size:16px;line-height:26px;color:#495057;">' +
            escaparHtmlCorreo_(mensajeInstitucional) +
          '</td></tr>' +
          bloqueJefe +
          '<tr><td style="padding:0 32px 28px 32px;font-family:Arial,Helvetica,sans-serif;' +
            'font-size:16px;line-height:26px;color:#495057;">' +
            'Esperamos que este nuevo a\u00f1o est\u00e9 lleno de bienestar, felicidad y muchos \u00e9xitos.' +
          '</td></tr>' +
        '</table>' +
        construirBloqueFirmaCorreo_(opciones.incluirFirmaEmpresarial) +
      '</td></tr>' +
    '</table>' +
  '</body></html>';
}

/**
 * Bloque HTML con la firma empresarial (solo envíos directos Misión).
 * @param {boolean} incluir
 * @returns {string}
 */
function construirBloqueFirmaCorreo_(incluir) {
  if (!incluir) {
    return '';
  }

  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" ' +
    'style="max-width:600px;width:100%;margin:16px auto 0 auto;background-color:#ffffff;">' +
    '<tr><td style="padding:16px 24px 24px 24px;font-family:Arial,Helvetica,sans-serif;' +
      'font-size:14px;line-height:20px;color:#495057;text-align:left;">' +
      obtenerFirmaCorreoHtml_() +
    '</td></tr>' +
  '</table>';
}

/**
 * Columna izquierda de la firma: texto VENSURE (sin imagen).
 * @returns {string}
 */
function construirMarcaVensureTextoFirma_() {
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:20pt;font-weight:bold;' +
    'color:rgb(224,82,6);letter-spacing:2px;line-height:1.2;padding:8px 12px 8px 0;">VENSURE</div>';
}

/**
 * Firma corporativa integrada: VENSURE (texto naranja) + datos de contacto.
 * @returns {string}
 */
function obtenerFirmaCorreoHtml_() {
  return '<table cellspacing="0" cellpadding="0" style="width:570px;max-width:100%;">' +
    '<tbody><tr>' +
      '<td rowspan="2" style="border-right:4px solid rgb(224,82,6);vertical-align:middle;width:160px;">' +
        construirMarcaVensureTextoFirma_() +
      '</td>' +
      '<td style="padding-left:15px;vertical-align:top;color:rgb(108,111,112);width:410px;">' +
        '<div>' +
          '<span style="font-family:arial;font-size:14.6667px;color:rgb(224,82,6);">' +
            '<b>Diana Cristina Monsalve Garcia</b>' +
          '</span>' +
          '<span style="font-family:Arial;font-size:10pt;">' +
            '<b><br><i>Internal Human Resources Manager&nbsp;<br></i></b>' +
          '</span>' +
        '</div>' +
      '</td>' +
    '</tr><tr>' +
      '<td style="padding-left:15px;vertical-align:top;color:rgb(108,111,112);width:410px;">' +
        '<div style="font-family:Arial;font-size:10pt;">' +
          '<span style="color:rgb(224,82,6);">P:</span>&nbsp;604 4441395 ' +
          '<span style="color:rgb(224,82,6);">ext:</span>&nbsp;600<br>' +
          '<span style="color:rgb(224,82,6);">A: </span>' +
          'Calle 16 #55-129 Centro Comercial De Moda Oulet Local 231, Medellin, Colombia. <br>' +
          '<span style="color:rgb(224,82,6);">W: </span>' +
          '<span style="color:rgb(108,111,112);">' +
            '<a href="http://www.vensure.com/" target="_blank" rel="noopener noreferrer" ' +
              'style="color:rgb(108,111,112);text-decoration:none;">Vensure.com</a>' +
          '</span>&nbsp;' +
          '<span style="color:rgb(224,82,6);">|</span> ' +
          '<span style="color:rgb(108,111,112);">' +
            '<a href="https://www.linkedin.com/company/vensure-employer-services/" target="_blank" ' +
              'rel="noopener noreferrer" style="color:rgb(108,111,112);text-decoration:none;">LinkedIn</a>' +
          '</span>&nbsp;' +
          '<span style="color:rgb(224,82,6);">|</span> ' +
          '<span style="color:rgb(108,111,112);">' +
            '<a href="https://www.facebook.com/Vensure" target="_blank" rel="noopener noreferrer" ' +
              'style="color:rgb(108,111,112);text-decoration:none;">Facebook</a>' +
          '</span>&nbsp;' +
          '<span style="color:rgb(224,82,6);">|</span>' +
          '<span style="color:rgb(108,111,112);">&nbsp;' +
            '<a href="https://x.com/vensureHR/" target="_blank" rel="noopener noreferrer" ' +
              'style="color:rgb(108,111,112);text-decoration:none;">X</a>' +
          '</span>&nbsp;' +
          '<span style="color:rgb(224,82,6);">|</span> ' +
          '<span style="color:rgb(108,111,112);">' +
            '<a href="https://www.instagram.com/vensurehr/" target="_blank" rel="noopener noreferrer" ' +
              'style="color:rgb(108,111,112);text-decoration:none;">Instagram</a>' +
          '</span>&nbsp;' +
          '<span style="color:rgb(224,82,6);">|</span>' +
        '</div>' +
      '</td>' +
    '</tr></tbody></table>';
}

/**
 * Registra en HISTORIAL la creación exitosa de un borrador Outlook.
 * @param {string} nombre
 * @param {string} empresa
 * @param {string} asunto
 * @param {string} detalle
 */
function registrarBorradorCreado(nombre, empresa, asunto, detalle) {
  registrarHistorial(
    nombre || '',
    empresa || '',
    'STAFF',
    'Borrador creado',
    '',
    asunto || '',
    detalle || 'Borrador Outlook creado vía Power Automate.'
  );
}

/**
 * Registra en HISTORIAL un error al crear borrador Outlook.
 * @param {string} nombre
 * @param {string} empresa
 * @param {string} error
 */
function registrarErrorBorrador(nombre, empresa, error) {
  registrarHistorial(
    nombre || '',
    empresa || '',
    'STAFF',
    'Error borrador',
    '',
    '',
    String(error || 'Error desconocido al crear borrador.')
  );
}

/**
 * Invoca Power Automate para crear un borrador en Outlook Online.
 * @param {Object} datos
 * @returns {Object}
 */
function crearBorradorOutlook(datos) {
  var nombre = '';
  var empresa = '';

  try {
    datos = datos || {};
    var correo = String(datos.correo || '').trim();
    nombre = String(datos.nombre || '').trim();
    empresa = String(datos.empresa || '').trim();
    var mensajeInstitucional = String(datos.mensajeInstitucional || '').trim();
    var mensajeJefe = String(datos.mensajeJefe || '').trim();
    var imagenBase64 = limpiarBase64Imagen_(datos.imagenBase64);
    var imagenMime = String(datos.imagenMime || 'image/jpeg').trim() || 'image/jpeg';
    var archivoNombre = String(
      datos.archivoNombre || datos.nombreArchivo || 'felicitacion.jpg'
    ).trim();

    if (!correo) {
      throw new Error('El colaborador no tiene correo registrado.');
    }
    if (!nombre) {
      throw new Error('El nombre del colaborador es obligatorio.');
    }
    if (!mensajeInstitucional) {
      throw new Error('El mensaje institucional es obligatorio.');
    }
    if (!imagenBase64) {
      throw new Error('La imagen de la tarjeta es obligatoria.');
    }

    var configRes = obtenerConfiguracion();
    if (!configRes.exito) {
      throw new Error(configRes.mensaje || 'No se pudo leer la configuración.');
    }

    var entradaUrl = configRes.datos[CLAVE_POWER_AUTOMATE_STAFF_URL];
    var urlFlujo = entradaUrl ? entradaUrl.valor : '';

    if (!urlFlujo) {
      throw new Error('No se encontró POWER_AUTOMATE_STAFF_URL en CONFIGURACION.');
    }

    var asunto = construirAsuntoCorreo(nombre);
    var mensaje = construirCuerpoCorreo(
      nombre,
      mensajeInstitucional,
      mensajeJefe,
      imagenBase64,
      imagenMime
    );

    var cuentaRemitente = obtenerOutlookRemitenteBorradores_();
    var payload = {
      correo: correo,
      asunto: asunto,
      mensaje: mensaje,
      archivoNombre: archivoNombre,
      archivoBase64: imagenBase64,
      cuentaRemitente: cuentaRemitente,
      remitente: cuentaRemitente,
      usuarioSolicitante: obtenerUsuario_()
    };

    var response = UrlFetchApp.fetch(urlFlujo, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    var codigo = response.getResponseCode();
    var cuerpoRespuesta = response.getContentText() || '';

    if (codigo < 200 || codigo >= 300) {
      throw new Error(
        'Power Automate respondió con código ' + codigo +
        (cuerpoRespuesta ? ': ' + cuerpoRespuesta : '.')
      );
    }

    registrarBorradorCreado(
      nombre,
      empresa,
      asunto,
      'Borrador Outlook STAFF vía Power Automate (' + codigo + '): ' +
        cuerpoRespuesta.substring(0, 300)
    );

    return {
      exito: true,
      mensaje: 'Borrador creado correctamente.',
      datos: {
        asunto: asunto,
        correo: correo,
        respuesta: cuerpoRespuesta
      }
    };
  } catch (error) {
    var msg = String(error.message || 'No fue posible crear el borrador.');
    if (esErrorPermisoUrlFetch_(msg)) {
      msg = 'Falta autorizar conexiones externas (UrlFetchApp). Vaya a Configuración → ' +
        'Power Automate → "Autorizar conexión externa", acepte los permisos y vuelva a intentar.';
    }
    registrarErrorBorrador(nombre, empresa, msg);
    return {
      exito: false,
      mensaje: msg,
      requiereAutorizacion: esErrorPermisoUrlFetch_(msg)
    };
  }
}

/**
 * Detecta el error de permiso faltante para UrlFetchApp.
 * @param {string} mensaje
 * @returns {boolean}
 */
function esErrorPermisoUrlFetch_(mensaje) {
  var msg = String(mensaje || '');
  return msg.indexOf('script.external_request') !== -1 ||
    (msg.indexOf('UrlFetchApp') !== -1 && msg.toLowerCase().indexOf('permiso') !== -1);
}

/**
 * Solicita autorización para conexiones externas (UrlFetchApp).
 * Ejecutar desde el editor de Apps Script para disparar el diálogo de permisos.
 * @returns {Object}
 */
function probarPermisoConexionExterna() {
  try {
    var response = UrlFetchApp.fetch('https://www.google.com', {
      muteHttpExceptions: true
    });

    Logger.log(response.getResponseCode());

    return {
      exito: true,
      codigo: response.getResponseCode(),
      mensaje: 'Permiso UrlFetchApp autorizado correctamente.'
    };
  } catch (error) {
    Logger.log(error);

    return {
      exito: false,
      mensaje: error.toString()
    };
  }
}

/**
 * TEMPORAL — Fuerza la evaluación del conjunto completo de permisos OAuth.
 * Ejecutar manualmente desde el editor tras revocar accesos si UrlFetchApp falla
 * sin mostrar el diálogo de autorización.
 * @returns {Object}
 */
function forzarSolicitudPermisos() {
  var resultados = {
    session: null,
    spreadsheet: null,
    drive: null,
    urlFetch: null
  };
  var errores = [];

  try {
    var email = Session.getActiveUser().getEmail();
    resultados.session = email || '(sin email — ejecute con cuenta autenticada)';
    Logger.log('Session.getActiveUser: ' + resultados.session);
  } catch (error) {
    resultados.session = 'ERROR';
    errores.push('Session: ' + error.toString());
    Logger.log('Session error: ' + error);
  }

  try {
    var ss = obtenerSpreadsheet();
    resultados.spreadsheet = ss.getName();
    Logger.log('SpreadsheetApp: ' + resultados.spreadsheet);
  } catch (error) {
    resultados.spreadsheet = 'ERROR';
    errores.push('SpreadsheetApp: ' + error.toString());
    Logger.log('SpreadsheetApp error: ' + error);
  }

  try {
    var carpetaRaiz = DriveApp.getRootFolder().getName();
    resultados.drive = carpetaRaiz;
    Logger.log('DriveApp: ' + resultados.drive);
  } catch (error) {
    resultados.drive = 'ERROR';
    errores.push('DriveApp: ' + error.toString());
    Logger.log('DriveApp error: ' + error);
  }

  try {
    var response = UrlFetchApp.fetch('https://www.google.com', {
      muteHttpExceptions: true
    });
    var codigo = response.getResponseCode();
    resultados.urlFetch = codigo;
    Logger.log('UrlFetchApp: ' + codigo);
  } catch (error) {
    resultados.urlFetch = 'ERROR';
    errores.push('UrlFetchApp: ' + error.toString());
    Logger.log('UrlFetchApp error: ' + error);
  }

  if (errores.length > 0) {
    return {
      exito: false,
      mensaje: 'Uno o más servicios fallaron. Revoque accesos del proyecto en Google Account ' +
        'y vuelva a ejecutar esta función para forzar el diálogo de autorización.',
      resultados: resultados,
      errores: errores
    };
  }

  return {
    exito: true,
    mensaje: 'Todos los permisos del manifiesto están activos.',
    resultados: resultados
  };
}

/**********************
 * MISIÓN
 **********************/

// guardarMision() definido en CARGA RH

/**
 * Determina el estado de un colaborador en misión.
 * @param {*} retiro
 * @param {string} aviso
 * @returns {string}
 */
function determinarEstadoMision_(retiro, aviso) {
  if (retiro) {
    return 'RETIRADO';
  }
  var avisoNorm = normalizarTexto(aviso || '');
  if (avisoNorm.indexOf('INACTIV') !== -1 || avisoNorm.indexOf('RETIR') !== -1) {
    return 'INACTIVO';
  }
  return 'ACTIVO';
}

/**
 * Asegura columnas ESTADO y ULTIMO_ENVIO en la hoja MISIÓN.
 */
function asegurarEstructuraMision_() {
  var ss = obtenerSpreadsheet();
  var hoja = ss.getSheetByName('MISION');
  if (!hoja) {
    return;
  }

  var esperados = HOJAS_SISTEMA.MISION;
  if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    return;
  }

  if (hoja.getLastColumn() < esperados.length) {
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
  }
}

/**
 * Asegura la hoja MISION_ENVIOS.
 * @returns {Sheet}
 */
function asegurarHojaMisionEnvios_() {
  var ss = obtenerSpreadsheet();
  var esperados = HOJAS_SISTEMA.MISION_ENVIOS;
  var hoja = ss.getSheetByName('MISION_ENVIOS');

  if (!hoja) {
    hoja = ss.insertSheet('MISION_ENVIOS');
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, esperados.length).setFontWeight('bold');
  } else if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
    hoja.setFrozenRows(1);
  }

  return hoja;
}

/**
 * Registra eventos del módulo Misión en HISTORIAL.
 * @param {string} nombre
 * @param {string} empresa
 * @param {string} tipo
 * @param {string} estado
 * @param {string} detalle
 */
function registrarHistorialMision_(nombre, empresa, tipo, estado, detalle) {
  registrarHistorial(nombre || '', empresa || '', 'MISION', estado || '', '', tipo || '', detalle || '');
}

/**
 * Indica si un valor de celda corresponde a un estado válido de Misión.
 * @param {*} valor
 * @returns {boolean}
 */
function esEstadoMisionValido_(valor) {
  var v = normalizarTexto(valor);
  return v === 'ACTIVO' || v === 'INACTIVO' || v === 'RETIRADO';
}

/**
 * Resuelve el estado a partir de la celda (compatible esquema legado).
 * @param {*} celdaEstado
 * @param {*} retiro
 * @returns {string}
 */
function resolverEstadoMisionCelda_(celdaEstado, retiro) {
  if (celdaEstado instanceof Date) {
    return determinarEstadoMision_(retiro, '');
  }
  var texto = String(celdaEstado || '').trim();
  if (esEstadoMisionValido_(texto)) {
    return normalizarTexto(texto);
  }
  return determinarEstadoMision_(retiro, texto);
}

/**
 * Formatea fecha/hora para mostrar en tabla Misión.
 * @param {*} valor
 * @returns {string}
 */
function formatearFechaMisionTabla_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
  }
  return String(valor || '').trim();
}

/**
 * Mapea una fila de MISIÓN a objeto (compatible esquema legado).
 * @param {Array} fila
 * @returns {Object}
 */
function mapearFilaMision_(fila) {
  fila = fila || [];
  if (fila.length >= 10) {
    var esLegado = fila[7] instanceof Date && !esEstadoMisionValido_(fila[7]);
    return {
      idColaborador: String(fila[0] || '').trim(),
      nombre: String(fila[1] || '').trim(),
      fechaNacimiento: fila[2],
      correo: String(fila[3] || '').trim(),
      nomina: String(fila[4] || '').trim(),
      empresaCliente: String(fila[5] || '').trim(),
      retiro: fila[6],
      estado: resolverEstadoMisionCelda_(fila[7], fila[6]),
      ultimoEnvio: esLegado ? '' : fila[8],
      fechaCarga: esLegado ? fila[7] : fila[9]
    };
  }

  return {
    idColaborador: String(fila[0] || '').trim(),
    nombre: String(fila[1] || '').trim(),
    fechaNacimiento: fila[2],
    correo: String(fila[3] || '').trim(),
    nomina: String(fila[4] || '').trim(),
    empresaCliente: String(fila[5] || '').trim(),
    retiro: fila[6],
    estado: determinarEstadoMision_(fila[6], ''),
    ultimoEnvio: '',
    fechaCarga: fila[7]
  };
}

/**
 * Indica si un colaborador en misión está retirado o inactivo.
 * @param {Object} reg
 * @returns {boolean}
 */
function estaInactivoMision_(reg) {
  if (!reg) {
    return true;
  }
  if (reg.retiro) {
    return true;
  }
  var estado = normalizarTexto(reg.estado || '');
  return estado === 'RETIRADO' || estado === 'INACTIVO';
}

/**
 * Lee todos los registros de la hoja MISIÓN.
 * @returns {Array<Object>}
 */
function leerTodosMision_() {
  asegurarEstructuraMision_();
  var hoja = obtenerSpreadsheet().getSheetByName('MISION');
  if (!hoja || hoja.getLastRow() <= 1) {
    return [];
  }

  var ultimaFila = hoja.getLastRow();
  var numCols = Math.max(hoja.getLastColumn(), HOJAS_SISTEMA.MISION.length);
  var datos = hoja.getRange(2, 1, ultimaFila, numCols).getValues();
  var registros = [];

  for (var i = 0; i < datos.length; i++) {
    var reg = mapearFilaMision_(datos[i]);
    if (reg.nombre) {
      registros.push(reg);
    }
  }

  return registros;
}

/**
 * Formatea registro de misión para tabla del frontend.
 * @param {Object} reg
 * @returns {Object}
 */
function colaboradorMisionParaTabla_(reg) {
  var fechaNac = reg.fechaNacimiento;
  var fechaNacTexto = '';
  var mesCumpleanos = 0;

  if (fechaNac instanceof Date && !isNaN(fechaNac.getTime())) {
    fechaNacTexto = Utilities.formatDate(fechaNac, Session.getScriptTimeZone(), 'dd/MM/yyyy');
    mesCumpleanos = parseInt(Utilities.formatDate(fechaNac, Session.getScriptTimeZone(), 'M'), 10);
  } else if (fechaNac) {
    fechaNacTexto = String(fechaNac);
  }

  return {
    idColaborador: reg.idColaborador,
    nombre: reg.nombre,
    empresa: reg.empresaCliente || reg.nomina,
    nomina: reg.nomina,
    correo: reg.correo,
    fechaNacimiento: fechaNacTexto,
    mesCumpleanos: mesCumpleanos,
    estado: reg.estado || 'ACTIVO',
    ultimoEnvio: formatearFechaMisionTabla_(reg.ultimoEnvio),
    retirado: estaInactivoMision_(reg)
  };
}

/**
 * Extrae metadatos para filtros de la base Misión.
 * @param {Array<Object>} registros
 * @returns {Object}
 */
function extraerMetaFiltrosMision_(registros) {
  var empresas = {};
  var estados = {};

  for (var i = 0; i < registros.length; i++) {
    var reg = registros[i];
    if (reg.empresaCliente) {
      empresas[reg.empresaCliente] = true;
    }
    if (reg.nomina) {
      empresas[reg.nomina] = true;
    }
    estados[reg.estado || 'ACTIVO'] = true;
  }

  return {
    empresas: Object.keys(empresas).sort(),
    estados: Object.keys(estados).sort()
  };
}

/**
 * Formato reducido para tarjetas de cumpleaños Misión.
 * @param {Object} reg
 * @returns {Object}
 */
function colaboradorMisionParaCumpleanos_(reg) {
  var correo = String(reg.correo || '').trim();
  var fechaNac = reg.fechaNacimiento;
  var fechaTexto = '';

  if (fechaNac instanceof Date && !isNaN(fechaNac.getTime())) {
    fechaTexto = Utilities.formatDate(fechaNac, Session.getScriptTimeZone(), 'dd/MM/yyyy');
  } else if (fechaNac) {
    fechaTexto = String(fechaNac);
  }

  return {
    idColaborador: String(reg.idColaborador || '').trim(),
    nombre: reg.nombre,
    empresa: reg.empresaCliente || reg.nomina || '',
    correo: correo,
    fechaNacimiento: fechaTexto,
    sinCorreo: !correo
  };
}

/**
 * Resuelve la empresa de plantillas/mensajes para un colaborador Misión.
 * @param {Object} reg
 * @returns {string}
 */
function resolverEmpresaFelicitacionMision_(reg) {
  var candidatas = [reg.empresaCliente, reg.nomina, 'CONTRATE'];

  for (var i = 0; i < candidatas.length; i++) {
    if (!candidatas[i]) {
      continue;
    }
    try {
      return validarEmpresaCarga_(candidatas[i]);
    } catch (ignore) {}
  }

  return 'CONTRATE';
}

/**
 * Asegura configuración por defecto del módulo Misión.
 */
function asegurarConfigMision_() {
  if (!leerValorConfiguracion_(CLAVE_MISION_ENVIO_AUTO)) {
    escribirValorConfiguracion_(CLAVE_MISION_ENVIO_AUTO, 'false', 'Envío automático diario Misión');
  }
  if (!leerValorConfiguracion_(CLAVE_MISION_ENVIO_HORA)) {
    escribirValorConfiguracion_(CLAVE_MISION_ENVIO_HORA, HORA_ENVIO_MISION_DEFAULT, 'Hora envío Misión');
  }
  if (!leerValorConfiguracion_(CLAVE_POWER_AUTOMATE_MISION_URL)) {
    escribirValorConfiguracion_(
      CLAVE_POWER_AUTOMATE_MISION_URL,
      URL_POWER_AUTOMATE_MISION_DEFAULT,
      'URL Power Automate envío Misión'
    );
  }
}

/**
 * Desactiva el envío automático una sola vez (migración), sin bloquear cada lectura.
 */
function asegurarModuloMisionSinAutomatico_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('MISION_AUTO_DESACTIVADO_V2') === 'true') {
    return;
  }

  try {
    desactivarEnvioAutomaticoMision_();
    props.setProperty('MISION_AUTO_DESACTIVADO_V2', 'true');
  } catch (error) {
    Logger.log('asegurarModuloMisionSinAutomatico_: ' + error.message);
  }
}

/**
 * Lee configuración del módulo Misión.
 * @returns {Object}
 */
function obtenerConfiguracionMision() {
  try {
    asegurarConfigMision_();
    return {
      exito: true,
      mensaje: 'Configuración Misión obtenida.',
      datos: {
        envioAutomatico: false,
        horaEnvio: normalizarHoraMision_(leerValorConfiguracion_(CLAVE_MISION_ENVIO_HORA)),
        zonaHoraria: ZONA_HORARIA_MISION,
        powerAutomateUrl: leerValorConfiguracion_(CLAVE_POWER_AUTOMATE_MISION_URL) ||
          URL_POWER_AUTOMATE_MISION_DEFAULT
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: {} };
  }
}

/**
 * Desactiva el envío automático Misión y elimina triggers pendientes.
 */
function desactivarEnvioAutomaticoMision_() {
  escribirValorConfiguracion_(CLAVE_MISION_ENVIO_AUTO, 'false', 'Envío automático diario Misión');
  try {
    eliminarTriggersEnvioMision_();
  } catch (error) {
    Logger.log('eliminarTriggersEnvioMision_: ' + error.message);
  }
  limpiarEnvioMisionPendiente_();
  try {
    PropertiesService.getScriptProperties().deleteProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA);
  } catch (ignore) {}
}

/**
 * Elimina triggers del cron de envío automático Misión.
 */
function eliminarTriggersEnvioMision_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'procesarEnvioAutomaticoMision') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

/**
 * Guarda configuración de automatización Misión (envío automático deshabilitado).
 * @param {Object} config
 * @returns {Object}
 */
function guardarConfiguracionMision(config) {
  try {
    desactivarEnvioAutomaticoMision_();
    var hora = normalizarHoraMision_(
      (config && config.horaEnvio) ? config.horaEnvio : HORA_ENVIO_MISION_DEFAULT
    );
    if (/^\d{2}:\d{2}$/.test(hora)) {
      escribirValorConfiguracion_(CLAVE_MISION_ENVIO_HORA, hora, 'Hora envío Misión (HH:mm)');
    }

    return {
      exito: true,
      mensaje: 'El envío automático de Misión está desactivado. Use borradores manuales como en Staff.',
      datos: {
        envioAutomatico: false,
        horaEnvio: hora,
        horaConfig: hora,
        horaActual: Utilities.formatDate(new Date(), ZONA_HORARIA_MISION, 'HH:mm'),
        zonaHoraria: ZONA_HORARIA_MISION,
        triggerInstalado: false
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Panel inicial del módulo Misión.
 * @returns {Object}
 */
function obtenerPanelMision() {
  try {
    asegurarModuloMisionSinAutomatico_();
    var registros = leerTodosMision_();
    var cumpleHoy = obtenerCumpleanerosMisionHoy_();

    return {
      exito: true,
      mensaje: 'Panel Misión cargado.',
      datos: {
        totalRegistros: registros.length,
        cumpleanosHoy: cumpleHoy.length,
        actualizado: obtenerFechaHora_()
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: {} };
  }
}

/**
 * Devuelve envíos pendientes para procesar con canvas (fallback).
 * @returns {Object}
 */
function obtenerEnviosPendientesMision() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(12000)) {
    return { exito: true, datos: [], mensaje: 'Otro proceso está enviando.' };
  }

  try {
    var pendiente = obtenerEnvioMisionPendiente_();
    if (!pendiente || !pendiente.items || pendiente.items.length === 0) {
      return { exito: true, datos: [], mensaje: 'Sin envíos pendientes.' };
    }

    var diaHoy = Utilities.formatDate(new Date(), ZONA_HORARIA_MISION, 'yyyy-MM-dd');
    if (pendiente.dia !== diaHoy) {
      limpiarEnvioMisionPendiente_();
      return { exito: true, datos: [], mensaje: 'Pendientes de otro día descartados.' };
    }

    if (pendiente.fase !== 'CANVAS_FALLBACK') {
      pendiente.fase = 'CANVAS_FALLBACK';
    }

    if (pendiente.procesandoCliente && pendiente.procesandoDesde) {
      var stale = colaCanvasMisionEstaObsoleta_(pendiente.procesandoDesde);
      if (!stale) {
        return { exito: true, datos: [], mensaje: 'Cola en proceso en el navegador.' };
      }
      pendiente.procesandoCliente = false;
      pendiente.procesandoDesde = '';
    }

    var cache = construirCacheEnviosExitososHoyMision_();
    var items = [];
    for (var i = 0; i < pendiente.items.length; i++) {
      var item = pendiente.items[i];
      if (!colaboradorYaRecibioCorreoHoyMision_(item.idColaborador, cache)) {
        items.push(item);
      }
    }

    if (items.length === 0) {
      limpiarEnvioMisionPendiente_();
      PropertiesService.getScriptProperties().setProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA, diaHoy);
      return { exito: true, datos: [], mensaje: 'Todos los pendientes ya fueron enviados.' };
    }

    pendiente.procesandoCliente = true;
    pendiente.procesandoDesde = obtenerFechaHora_();
    persistirColaPendienteMision_(pendiente);

    return {
      exito: true,
      mensaje: 'Hay envíos pendientes del automático.',
      datos: items,
      meta: {
        dia: pendiente.dia,
        hora: pendiente.hora,
        creado: pendiente.creado,
        fase: pendiente.fase
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: [] };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Indica si un bloqueo de cola canvas quedó colgado (cliente cerrado a mitad).
 * @param {string} fechaHoraTexto
 * @returns {boolean}
 */
function colaCanvasMisionEstaObsoleta_(fechaHoraTexto) {
  try {
    var partes = String(fechaHoraTexto || '').match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
    if (!partes) {
      return true;
    }
    var inicio = new Date(
      parseInt(partes[3], 10),
      parseInt(partes[2], 10) - 1,
      parseInt(partes[1], 10),
      parseInt(partes[4], 10),
      parseInt(partes[5], 10),
      parseInt(partes[6], 10)
    );
    var diffMin = (new Date().getTime() - inicio.getTime()) / 60000;
    return diffMin >= MINUTOS_STALE_COLA_CANVAS_MISION_;
  } catch (ignore) {
    return true;
  }
}

/**
 * Marca envíos pendientes como completados (tras envío canvas).
 * @returns {Object}
 */
function finalizarEnviosPendientesMision() {
  var diaHoy = Utilities.formatDate(new Date(), ZONA_HORARIA_MISION, 'yyyy-MM-dd');
  PropertiesService.getScriptProperties().setProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA, diaHoy);
  limpiarEnvioMisionPendiente_();
  return { exito: true, mensaje: 'Cola de pendientes cerrada.' };
}

/**
 * Cancela reclamo de cola canvas tras error en el cliente.
 * @returns {Object}
 */
function cancelarProcesamientoCanvasMision() {
  liberarProcesamientoCanvasMision_();
  return { exito: true, mensaje: 'Cola liberada para reintento.' };
}

/**
 * Filtra y pagina la base MISIÓN.
 * @param {Object} filtros
 * @returns {Object}
 */
function filtrarMision(filtros) {
  try {
    filtros = filtros || {};
    var registros = leerTodosMision_();
    var todos = [];

    for (var i = 0; i < registros.length; i++) {
      todos.push(colaboradorMisionParaTabla_(registros[i]));
    }

    var busqueda = normalizarTexto(filtros.busqueda || '');
    var empresa = filtros.empresa || '';
    var estado = filtros.estado || '';
    var mes = parseInt(filtros.mes, 10);
    var pagina = Math.max(1, parseInt(filtros.pagina, 10) || 1);
    var porPagina = Math.max(5, Math.min(50, parseInt(filtros.porPagina, 10) || MISION_PAGINA_POR_DEFECTO));
    var filtrados = [];

    for (var j = 0; j < todos.length; j++) {
      var reg = todos[j];

      if (empresa && normalizarTexto(reg.empresa) !== normalizarTexto(empresa) &&
          normalizarTexto(reg.nomina) !== normalizarTexto(empresa)) {
        continue;
      }
      if (estado && normalizarTexto(reg.estado) !== normalizarTexto(estado)) {
        continue;
      }
      if (!isNaN(mes) && mes >= 1 && mes <= 12 && reg.mesCumpleanos !== mes) {
        continue;
      }
      if (busqueda) {
        var texto = normalizarTexto([reg.nombre, reg.correo, reg.empresa, reg.nomina].join(' '));
        if (texto.indexOf(busqueda) === -1) {
          continue;
        }
      }

      filtrados.push(reg);
    }

    filtrados.sort(function (a, b) {
      return normalizarTexto(a.nombre).localeCompare(normalizarTexto(b.nombre));
    });

    var total = filtrados.length;
    var totalPaginas = Math.max(1, Math.ceil(total / porPagina));
    if (pagina > totalPaginas) {
      pagina = totalPaginas;
    }

    var inicio = (pagina - 1) * porPagina;

    return {
      exito: true,
      mensaje: 'Filtro Misión aplicado.',
      datos: filtrados.slice(inicio, inicio + porPagina),
      paginacion: {
        pagina: pagina,
        porPagina: porPagina,
        total: total,
        totalPaginas: totalPaginas
      },
      meta: extraerMetaFiltrosMision_(registros),
      actualizado: obtenerFechaHora_()
    };
  } catch (error) {
    return {
      exito: false,
      mensaje: error.message,
      datos: [],
      paginacion: { pagina: 1, porPagina: MISION_PAGINA_POR_DEFECTO, total: 0, totalPaginas: 1 },
      meta: {}
    };
  }
}

/**
 * Busca colaborador en hoja MISIÓN por ID.
 * @param {string} idColaborador
 * @returns {Object|null}
 */
function obtenerMisionPorId_(idColaborador) {
  var registros = leerTodosMision_();
  idColaborador = String(idColaborador || '').trim();
  for (var i = 0; i < registros.length; i++) {
    if (String(registros[i].idColaborador || '').trim() === idColaborador) {
      return registros[i];
    }
  }
  return null;
}

/**
 * Actualiza campos de un registro en MISIÓN.
 * @param {string} idColaborador
 * @param {Object} cambios
 */
function actualizarRegistroMision_(idColaborador, cambios) {
  asegurarEstructuraMision_();
  var hoja = obtenerSpreadsheet().getSheetByName('MISION');
  var ultimaFila = hoja.getLastRow();
  if (ultimaFila <= 1) {
    throw new Error('No hay registros en MISIÓN.');
  }

  var numCols = Math.max(hoja.getLastColumn(), HOJAS_SISTEMA.MISION.length);
  var datos = hoja.getRange(2, 1, ultimaFila, numCols).getValues();
  cambios = cambios || {};

  for (var i = 0; i < datos.length; i++) {
    if (String(datos[i][0] || '').trim() === idColaborador) {
      if (cambios.estado !== undefined) {
        datos[i][7] = cambios.estado;
      }
      if (cambios.retiro !== undefined) {
        datos[i][6] = cambios.retiro;
      }
      if (cambios.ultimoEnvio !== undefined) {
        datos[i][8] = cambios.ultimoEnvio;
      }
      var filaDatos = datos[i].slice();
      while (filaDatos.length < numCols) {
        filaDatos.push('');
      }
      hoja.getRange(i + 2, 1, 1, numCols).setValues([filaDatos]);
      return;
    }
  }

  throw new Error('Colaborador no encontrado en MISIÓN.');
}

/**
 * Registra retiro de colaborador en misión.
 * @param {string} idColaborador
 * @returns {Object}
 */
function registrarRetiroMision(idColaborador) {
  try {
    var reg = obtenerMisionPorId_(idColaborador);
    if (!reg) {
      throw new Error('Colaborador no encontrado.');
    }

    var fechaRetiro = obtenerFechaHora_();
    actualizarRegistroMision_(idColaborador, {
      estado: 'RETIRADO',
      retiro: fechaRetiro
    });

    var hojaRetiros = obtenerSpreadsheet().getSheetByName('RETIROS');
    if (hojaRetiros) {
      hojaRetiros.appendRow([
        idColaborador, reg.nombre, 'Retiro manual Misión', fechaRetiro, obtenerUsuario_()
      ]);
    }

    registrarHistorialMision_(reg.nombre, reg.empresaCliente, 'RETIRO', 'EXITO',
      'Colaborador marcado como retirado.');

    return { exito: true, mensaje: 'Retiro registrado correctamente.' };
  } catch (error) {
    registrarHistorialMision_('Retiro', '', 'RETIRO', 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Elimina toda la base MISIÓN y su historial de envíos.
 * @returns {Object}
 */
function borrarBaseDatosMision() {
  try {
    var hoja = obtenerSpreadsheet().getSheetByName('MISION');
    if (hoja && hoja.getLastRow() > 1) {
      var ultimaFila = hoja.getLastRow();
      hoja.getRange(2, 1, ultimaFila, hoja.getLastColumn()).clearContent();
    }

    var hojaEnvios = asegurarHojaMisionEnvios_();
    if (hojaEnvios.getLastRow() > 1) {
      hojaEnvios.getRange(2, 1, hojaEnvios.getLastRow(), hojaEnvios.getLastColumn()).clearContent();
    }

    registrarHistorialMision_('Base Misión', '', 'ELIMINACION', 'EXITO',
      'Base de datos Misión e historial de envíos eliminados.');

    return { exito: true, mensaje: 'Base de datos Misión eliminada correctamente.' };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Registra un envío en MISION_ENVIOS.
 * @param {Object} datos
 */
function registrarEnvioMision_(datos) {
  var hoja = asegurarHojaMisionEnvios_();
  hoja.appendRow([
    datos.fecha || obtenerFechaHora_(),
    datos.idColaborador || '',
    datos.nombre || '',
    datos.correo || '',
    datos.empresa || '',
    datos.resultado || '',
    String(datos.respuesta || '').substring(0, 2000)
  ]);
}

/**
 * Obtiene historial de envíos Misión.
 * @param {Object} filtros
 * @returns {Object}
 */
function obtenerHistorialEnviosMision(filtros) {
  try {
    filtros = filtros || {};
    var limite = Math.min(500, Math.max(10, parseInt(filtros.limite, 10) || 100));
    var hoja = asegurarHojaMisionEnvios_();
    if (hoja.getLastRow() <= 1) {
      return { exito: true, mensaje: 'Sin envíos registrados.', datos: [] };
    }

    var ultimaFila = hoja.getLastRow();
    var filaInicio = Math.max(2, ultimaFila - limite + 1);
    var numCols = HOJAS_SISTEMA.MISION_ENVIOS.length;
    var datos = hoja.getRange(filaInicio, 1, ultimaFila, numCols).getValues();
    var filas = [];

    for (var i = datos.length - 1; i >= 0; i--) {
      filas.push({
        fecha: formatearCeldaParaJson_(datos[i][0]),
        idColaborador: String(datos[i][1] || ''),
        nombre: String(datos[i][2] || ''),
        correo: String(datos[i][3] || ''),
        empresa: String(datos[i][4] || ''),
        resultado: String(datos[i][5] || ''),
        respuesta: String(datos[i][6] || '')
      });
    }

    return { exito: true, mensaje: 'Historial de envíos obtenido.', datos: filas };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: [] };
  }
}

/**
 * Indica si el colaborador cumple años en la fecha de consulta.
 * @param {Object} reg
 * @param {string} [fechaConsulta]
 * @returns {boolean}
 */
function cumpleAniosHoyMision_(reg, fechaConsulta) {
  if (!reg) {
    return false;
  }
  return esCumpleanosEnFecha_(reg.fechaNacimiento, fechaConsulta);
}

/**
 * Colaboradores Misión activos que cumplen años en la fecha indicada.
 * @param {string} [fechaConsulta]
 * @returns {Array<Object>}
 */
function obtenerCumpleanerosMisionHoy_(fechaConsulta) {
  var registros = leerTodosMision_();
  var cumple = [];

  for (var i = 0; i < registros.length; i++) {
    var reg = registros[i];
    if (estaInactivoMision_(reg)) {
      continue;
    }
    if (!reg.correo) {
      continue;
    }
    if (cumpleAniosHoyMision_(reg, fechaConsulta)) {
      cumple.push(reg);
    }
  }

  return cumple;
}

/**
 * Retorna colaboradores Misión que cumplen años en la fecha indicada.
 * @param {string} [fechaConsulta] - YYYY-MM-DD; vacío = hoy
 * @returns {Object}
 */
function obtenerCumpleanerosMisionHoy(fechaConsulta) {
  try {
    var registros = obtenerCumpleanerosMisionHoy_(fechaConsulta);
    var cumpleaneros = [];
    var etiqueta = formatearEtiquetaCumpleConsulta_(fechaConsulta);

    for (var i = 0; i < registros.length; i++) {
      cumpleaneros.push(colaboradorMisionParaCumpleanos_(registros[i]));
    }

    return {
      exito: true,
      mensaje: cumpleaneros.length > 0
        ? 'Se encontraron ' + cumpleaneros.length + ' cumpleañero(s) Misión para el ' + etiqueta + '.'
        : 'No hay cumpleañeros Misión para el ' + etiqueta + '.',
      datos: cumpleaneros,
      fechaConsulta: etiqueta,
      actualizado: obtenerFechaHora_()
    };
  } catch (error) {
    try {
      registrarHistorialMision_('Consulta cumpleaños', '', 'CUMPLEANOS_HOY', 'ERROR', error.message);
    } catch (ignore) {}
    return { exito: false, mensaje: error.message, datos: [] };
  }
}

/**
 * Obtiene datos para preparar felicitación Misión (mismo flujo que Staff).
 * @param {string} idColaborador
 * @returns {Object}
 */
function obtenerDatosFelicitacionMision(idColaborador) {
  var nombre = '';
  var empresa = '';

  try {
    if (!idColaborador) {
      throw new Error('ID de colaborador requerido.');
    }

    var colaborador = obtenerMisionPorId_(idColaborador);
    if (!colaborador) {
      throw new Error('Colaborador Misión no encontrado.');
    }
    if (estaInactivoMision_(colaborador)) {
      throw new Error('El colaborador está inactivo o retirado.');
    }

    nombre = colaborador.nombre;
    empresa = resolverEmpresaFelicitacionMision_(colaborador);

    var plantillaRes = obtenerPlantillaAleatoria(empresa);
    if (!plantillaRes.exito) {
      throw new Error(plantillaRes.mensaje);
    }

    var mensajeRes = obtenerMensajeInstitucionalAleatorio(empresa);
    if (!mensajeRes.exito) {
      throw new Error(mensajeRes.mensaje);
    }

    var correo = String(colaborador.correo || '').trim();

    return {
      exito: true,
      mensaje: 'Datos de felicitación Misión preparados correctamente.',
      datos: {
        idColaborador: colaborador.idColaborador,
        nombre: colaborador.nombre,
        empresa: empresa,
        correo: correo,
        sinCorreo: !correo,
        modulo: 'mision',
        plantilla: formatearPlantillaFelicitacion_(plantillaRes.datos),
        mensajeInstitucional: mensajeRes.datos.mensaje,
        nombreMensajeInstitucional: mensajeRes.datos.nombreMensaje,
        mensajeJefe: ''
      }
    };
  } catch (error) {
    registrarHistorialMision_(nombre || String(idColaborador), empresa, 'FELICITACION', 'ERROR', error.message);
    return { exito: false, mensaje: error.message, datos: null };
  }
}

/**
 * Registra vista previa de felicitación Misión.
 * @param {string} idColaborador
 * @param {Object} resumen
 * @returns {Object}
 */
function registrarVistaPreviaMision(idColaborador, resumen) {
  try {
    resumen = resumen || {};
    var colaborador = obtenerMisionPorId_(idColaborador);
    var nombre = colaborador ? colaborador.nombre : String(idColaborador);
    var empresa = colaborador ? (colaborador.empresaCliente || colaborador.nomina || '') :
      (resumen.empresa || '');

    registrarHistorialMision_(nombre, empresa, 'VISTA_PREVIA', 'EXITO',
      'Plantilla: ' + (resumen.plantilla || '') + '. Mensaje: ' + (resumen.mensaje || ''));

    return { exito: true, mensaje: 'Vista previa registrada.' };
  } catch (error) {
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Registra generación de tarjeta Misión en historial.
 * @param {string} nombre
 * @param {string} empresa
 * @param {string} plantilla
 * @param {string} mensaje
 * @returns {Object}
 */
function registrarFelicitacionGeneradaMision(nombre, empresa, plantilla, mensaje) {
  try {
    registrarHistorialMision_(nombre || '', empresa || '', 'FELICITACION', 'EXITO',
      'Plantilla: ' + (plantilla || '') + '. ' + (mensaje || '') + ' Tarjeta generada desde canvas.');

    return { exito: true, mensaje: 'Felicitación Misión registrada en historial.' };
  } catch (error) {
    registrarHistorialMision_(nombre || 'Felicitación', empresa || '', 'FELICITACION', 'ERROR', error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**
 * KPIs Misión para dashboard.
 * @returns {Object}
 */
function obtenerResumenMisionDashboard_() {
  try {
    var cumple = obtenerCumpleanerosMisionHoy_();
    var hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy');
    var historial = obtenerHistorialEnviosMision({ limite: 200 });
    var enviosHoy = 0;
    var erroresHoy = 0;

    if (historial.exito && historial.datos) {
      for (var i = 0; i < historial.datos.length; i++) {
        var fila = historial.datos[i];
        if (String(fila.fecha).indexOf(hoy) === 0) {
          if (normalizarTexto(fila.resultado) === 'EXITO') {
            enviosHoy++;
          } else {
            erroresHoy++;
          }
        }
      }
    }

    return {
      cumpleanosHoy: cumple.length,
      enviosHoy: enviosHoy,
      erroresHoy: erroresHoy
    };
  } catch (error) {
    return { cumpleanosHoy: 0, enviosHoy: 0, erroresHoy: 0 };
  }
}

/**
 * Obtiene URL del flujo Power Automate Misión.
 * @returns {string}
 */
function obtenerUrlPowerAutomateMision_() {
  asegurarConfigMision_();
  return leerValorConfiguracion_(CLAVE_POWER_AUTOMATE_MISION_URL) || URL_POWER_AUTOMATE_MISION_DEFAULT;
}

/**
 * Prepara plantilla y mensaje aleatorios para un envío Misión.
 * @param {Object} colaborador
 * @returns {Object}
 */
function prepararDatosEnvioMision_(colaborador) {
  var empresaPlantilla = resolverEmpresaFelicitacionMision_(colaborador);
  var plantillaRes = obtenerPlantillaAleatoria(empresaPlantilla);
  if (!plantillaRes.exito) {
    throw new Error(plantillaRes.mensaje || 'No hay plantilla disponible.');
  }

  var mensajeRes = obtenerMensajeInstitucionalAleatorio(empresaPlantilla);
  if (!mensajeRes.exito) {
    throw new Error(mensajeRes.mensaje || 'No hay mensaje institucional disponible.');
  }

  return {
    idColaborador: colaborador.idColaborador,
    nombre: colaborador.nombre,
    correo: colaborador.correo,
    empresa: empresaPlantilla,
    fileId: plantillaRes.datos.fileId,
    mensajeInstitucional: mensajeRes.datos.mensaje
  };
}

/**
 * Lista cumpleañeros Misión de una fecha con datos para borradores masivos (canvas cliente).
 * @param {string} [fechaConsulta] - YYYY-MM-DD
 * @returns {Object}
 */
function listarCumpleanerosMisionParaBorradores(fechaConsulta) {
  try {
    var cumple = obtenerCumpleanerosMisionHoy_(fechaConsulta);
    var lista = [];
    var erroresPrep = [];

    for (var i = 0; i < cumple.length; i++) {
      try {
        lista.push(prepararDatosEnvioMision_(cumple[i]));
      } catch (prepError) {
        erroresPrep.push(cumple[i].nombre + ': ' + prepError.message);
      }
    }

    var etiqueta = formatearEtiquetaCumpleConsulta_(fechaConsulta);
    var mensaje = lista.length
      ? 'Listos ' + lista.length + ' cumpleañero(s) para borradores.'
      : 'No hay cumpleañeros con datos completos para el ' + etiqueta + '.';

    if (erroresPrep.length) {
      mensaje += ' Advertencias: ' + erroresPrep.join(' | ');
    }

    return {
      exito: lista.length > 0,
      mensaje: mensaje,
      datos: lista,
      total: lista.length,
      fechaConsulta: etiqueta,
      advertencias: erroresPrep
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: [], total: 0, advertencias: [] };
  }
}

/**
 * Datos de envío para generar tarjeta en canvas (cliente).
 * @param {string} idColaborador
 * @returns {Object}
 */
function obtenerDatosEnvioMision(idColaborador) {
  try {
    var reg = obtenerMisionPorId_(idColaborador);
    if (!reg) {
      throw new Error('Colaborador no encontrado.');
    }
    if (estaInactivoMision_(reg)) {
      throw new Error('El colaborador está inactivo o retirado.');
    }
    if (!reg.correo) {
      throw new Error('El colaborador no tiene correo.');
    }

    return {
      exito: true,
      mensaje: 'Datos de envío preparados.',
      datos: prepararDatosEnvioMision_(reg)
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: null };
  }
}

/**
 * Lista cumpleañeros de hoy con datos para envío (canvas en cliente).
 * @returns {Object}
 */
function listarCumpleanerosMisionParaEnvio(opciones) {
  try {
    opciones = opciones || {};
    var cumple = obtenerCumpleanerosMisionHoy_();
    var lista = filtrarColaboradoresPendientesEnvioMision_(cumple);

    return {
      exito: true,
      mensaje: lista.length ? 'Cumpleañeros listos para envío.' : 'Sin cumpleañeros pendientes hoy.',
      datos: lista,
      total: lista.length
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: [], total: 0 };
  }
}

/**
 * Crea borrador en Outlook para Misión (mismo flujo que STAFF).
 * Se usa en el panel de Misión y también para el "automático" pero sin envío directo.
 *
 * @param {Object} datos
 * @returns {Object}
 */
function crearBorradorMisionOutlook(datos) {
  var reg = null;
  try {
    datos = datos || {};
    var idColaborador = String(datos.idColaborador || '').trim();

    reg = obtenerMisionPorId_(idColaborador);
    if (!reg) {
      throw new Error('Colaborador no encontrado.');
    }
    if (estaInactivoMision_(reg)) {
      throw new Error('El colaborador está inactivo o retirado.');
    }
    if (!reg.correo) {
      throw new Error('El colaborador no tiene correo.');
    }

    var nombre = String(datos.nombre || reg.nombre || '').trim() || 'Colaborador';
    var empresaPlantilla = String(datos.empresa || reg.empresaCliente || 'CONTRATE').trim();
    var mensajeInstitucional = String(datos.mensajeInstitucional || '').trim();

    if (!mensajeInstitucional) {
      throw new Error('El mensaje institucional es obligatorio.');
    }

    var forzarReenvio = !!datos.forzarReenvio;
    if (!forzarReenvio && colaboradorYaRecibioCorreoHoyMision_(reg.idColaborador)) {
      return {
        exito: true,
        omitido: true,
        mensaje: 'Ya se envió correo hoy a ' + reg.nombre + '.',
        asunto: construirAsuntoCorreo(nombre)
      };
    }

    var imagenBase64 = limpiarBase64Imagen_(datos.imagenBase64);
    var imagenMime = String(datos.imagenMime || 'image/jpeg').trim() || 'image/jpeg';

    if (!imagenBase64) {
      throw new Error('La imagen de la tarjeta es obligatoria.');
    }

    var archivoNombre = String(datos.archivoNombre || datos.nombreArchivo || ('tarjeta-' +
      sanitizarNombreArchivoMision_(nombre) + '.jpg')).trim();

    var asunto = construirAsuntoCorreo(nombre);
    var mensaje = construirCuerpoCorreo(nombre, mensajeInstitucional, '', imagenBase64, imagenMime);

    var configRes = obtenerConfiguracion();
    if (!configRes.exito) {
      throw new Error(configRes.mensaje || 'No se pudo leer la configuración.');
    }

    var entradaUrl = configRes.datos[CLAVE_POWER_AUTOMATE_STAFF_URL];
    var urlFlujo = entradaUrl ? entradaUrl.valor : '';
    if (!urlFlujo) {
      throw new Error('No se encontró POWER_AUTOMATE_STAFF_URL en CONFIGURACION.');
    }

    var cuentaRemitente = obtenerOutlookRemitenteBorradores_();
    var payload = {
      correo: reg.correo,
      asunto: asunto,
      mensaje: mensaje,
      archivoNombre: archivoNombre,
      archivoBase64: imagenBase64,
      cuentaRemitente: cuentaRemitente,
      remitente: cuentaRemitente,
      usuarioSolicitante: obtenerUsuario_()
    };

    var response = UrlFetchApp.fetch(urlFlujo, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    var codigo = response.getResponseCode();
    var cuerpo = response.getContentText() || '';
    var exito = codigo >= 200 && codigo < 300;

    if (!exito) {
      throw new Error('Power Automate respondió ' + codigo + ': ' + cuerpo);
    }

    actualizarRegistroMision_(reg.idColaborador, {
      ultimoEnvio: obtenerFechaHora_()
    });

    registrarEnvioMision_({
      idColaborador: reg.idColaborador,
      nombre: nombre,
      correo: reg.correo,
      empresa: empresaPlantilla,
      resultado: 'EXITO',
      respuesta: cuerpo
    });

    registrarHistorialMision_(nombre, empresaPlantilla, 'BORRADOR', 'EXITO',
      'Borrador creado vía Power Automate STAFF (' + codigo + ')');

    return { exito: true, mensaje: 'Borrador creado correctamente para ' + reg.correo + '.', asunto: asunto };
  } catch (error) {
    if (reg) {
      registrarEnvioMision_({
        idColaborador: reg.idColaborador,
        nombre: reg.nombre,
        correo: reg.correo || '',
        empresa: reg.empresaCliente || '',
        resultado: 'ERROR',
        respuesta: error.message
      });
      registrarHistorialMision_(reg.nombre, reg.empresaCliente || '', 'BORRADOR', 'ERROR',
        error.message);
    }

    var msg = String(error && error.message ? error.message : error);
    if (esErrorPermisoUrlFetch_(msg)) {
      msg = 'Falta autorizar conexiones externas (UrlFetchApp). Vaya a Power Automate → ' +
        '"Autorizar conexión externa", acepte los permisos y vuelva a intentar.';
      return { exito: false, mensaje: msg, requiereAutorizacion: true };
    }

    return { exito: false, mensaje: msg };
  }
}

/**
 * Envía correo Misión con imagen ya generada (canvas cliente).
 * @param {Object} datos
 * @returns {Object}
 */
function enviarFelicitacionMisionConImagen(datos) {
  var reg = null;
  try {
    datos = datos || {};
    reg = obtenerMisionPorId_(datos.idColaborador);
    if (!reg) {
      throw new Error('Colaborador no encontrado.');
    }
    if (estaInactivoMision_(reg)) {
      throw new Error('El colaborador está inactivo o retirado.');
    }
    if (!reg.correo) {
      throw new Error('El colaborador no tiene correo.');
    }
    if (!datos.imagenBase64) {
      throw new Error('La imagen de la tarjeta es obligatoria.');
    }

    var resultado = enviarFelicitacionMisionCore_(reg, {
      mensajeInstitucional: datos.mensajeInstitucional,
      empresaPlantilla: datos.empresa || reg.empresaCliente,
      imagenBase64: datos.imagenBase64,
      imagenMime: datos.imagenMime || 'image/jpeg',
      archivoNombre: datos.archivoNombre,
      forzarReenvio: !!datos.forzarReenvio
    });

    if (resultado.omitido) {
      return { exito: true, mensaje: resultado.mensaje, datos: resultado, omitido: true };
    }

    return {
      exito: true,
      mensaje: 'Correo enviado correctamente a ' + reg.correo + '.',
      datos: resultado
    };
  } catch (error) {
    if (reg) {
      registrarEnvioMision_({
        idColaborador: reg.idColaborador,
        nombre: reg.nombre,
        correo: reg.correo,
        empresa: reg.empresaCliente,
        resultado: 'ERROR',
        respuesta: error.message
      });
      registrarHistorialMision_(reg.nombre, reg.empresaCliente, 'ENVIO', 'ERROR', error.message);
    }
    return { exito: false, mensaje: error.message };
  }
}

/**
 * Núcleo de envío Misión vía Power Automate.
 * @param {Object} colaborador
 * @param {Object} opciones
 * @returns {Object}
 */
function enviarFelicitacionMisionCore_(colaborador, opciones) {
  opciones = opciones || {};
  var nombre = colaborador.nombre;
  var empresaPlantilla = opciones.empresaPlantilla || colaborador.empresaCliente || 'CONTRATE';
  var mensajeInstitucional = opciones.mensajeInstitucional || '';
  var imagenBase64 = limpiarBase64Imagen_(opciones.imagenBase64);
  var imagenMime = opciones.imagenMime || 'image/jpeg';
  var archivoNombre = opciones.archivoNombre ||
    ('tarjeta-' + sanitizarNombreArchivoMision_(nombre) + '.jpg');

  if (!opciones.forzarReenvio && colaboradorYaRecibioCorreoHoyMision_(colaborador.idColaborador)) {
    return {
      exito: true,
      omitido: true,
      mensaje: 'Ya se envió correo hoy a ' + colaborador.nombre + '.',
      asunto: construirAsuntoCorreo(nombre)
    };
  }

  if (!imagenBase64) {
    throw new Error('No se pudo obtener la imagen de la tarjeta para el correo.');
  }
  if (!mensajeInstitucional) {
    throw new Error('El mensaje institucional es obligatorio.');
  }

  var asunto = construirAsuntoCorreo(nombre);
  var mensaje = construirCuerpoCorreo(
    nombre,
    mensajeInstitucional,
    '',
    imagenBase64,
    imagenMime,
    { incluirFirmaEmpresarial: true }
  );

  var payload = {
    correo: colaborador.correo,
    asunto: asunto,
    mensaje: mensaje,
    archivoNombre: archivoNombre,
    archivoBase64: imagenBase64
  };

  var urlFlujo = obtenerUrlPowerAutomateMision_();
  var response = UrlFetchApp.fetch(urlFlujo, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var codigo = response.getResponseCode();
  var cuerpo = response.getContentText() || '';
  var exito = codigo >= 200 && codigo < 300;

  if (!exito) {
    throw new Error('Power Automate respondió ' + codigo + ': ' + cuerpo);
  }

  actualizarRegistroMision_(colaborador.idColaborador, {
    ultimoEnvio: obtenerFechaHora_()
  });

  registrarEnvioMision_({
    idColaborador: colaborador.idColaborador,
    nombre: nombre,
    correo: colaborador.correo,
    empresa: empresaPlantilla,
    resultado: 'EXITO',
    respuesta: cuerpo
  });

  registrarHistorialMision_(nombre, empresaPlantilla, 'ENVIO', 'EXITO',
    'Correo enviado vía Power Automate (' + codigo + ')');

  return { exito: true, codigo: codigo, respuesta: cuerpo, asunto: asunto };
}

/**
 * Envía correo de felicitación Misión (trigger automático — genera tarjeta en servidor).
 * @param {Object} colaborador
 * @returns {Object}
 */
function enviarFelicitacionMision_(colaborador) {
  var datos = prepararDatosEnvioMision_(colaborador);
  var imgCorreo = generarTarjetaMisionParaEnvioServidor_(datos.fileId, datos.nombre);

  return enviarFelicitacionMisionCore_(colaborador, {
    mensajeInstitucional: datos.mensajeInstitucional,
    empresaPlantilla: datos.empresa,
    imagenBase64: imgCorreo.base64,
    imagenMime: imgCorreo.mime,
    archivoNombre: imgCorreo.archivoNombre
  });
}

/**
 * Sanitiza nombre para archivo de tarjeta Misión.
 * @param {string} nombre
 * @returns {string}
 */
function sanitizarNombreArchivoMision_(nombre) {
  return String(nombre || 'colaborador')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 60) || 'colaborador';
}

/**
 * Indica si el trigger de envío automático Misión está instalado.
 * @returns {Object}
 */
function obtenerEstadoTriggerMision_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'procesarEnvioAutomaticoMision') {
      return {
        instalado: true,
        tipo: String(triggers[i].getEventType())
      };
    }
  }
  return { instalado: false, tipo: '' };
}

/**
 * Igual que obtenerEstadoTriggerMision_ pero sin lanzar error si faltan permisos.
 * @returns {Object}
 */
function obtenerEstadoTriggerMisionSeguro_() {
  try {
    return obtenerEstadoTriggerMision_();
  } catch (error) {
    return {
      instalado: false,
      tipo: '',
      errorPermisos: error.message
    };
  }
}

/**
 * Instala el trigger si el envío automático está activo y falta el trigger.
 * (Envío automático deshabilitado: solo elimina triggers residuales.)
 */
function asegurarTriggerEnvioMision_() {
  eliminarTriggersEnvioMision_();
}

/**
 * Diagnóstico del envío automático Misión (para depuración desde el panel).
 * @returns {Object}
 */
function diagnosticarEnvioAutomaticoMision() {
  try {
    asegurarConfigMision_();
    asegurarTriggerEnvioMision_();

    var ahora = new Date();
    var horaConfig = normalizarHoraMision_(leerValorConfiguracion_(CLAVE_MISION_ENVIO_HORA));
    var horaActual = Utilities.formatDate(ahora, ZONA_HORARIA_MISION, 'HH:mm');
    var diaHoy = Utilities.formatDate(ahora, ZONA_HORARIA_MISION, 'yyyy-MM-dd');
    var props = PropertiesService.getScriptProperties();
    var trigger = obtenerEstadoTriggerMisionSeguro_();
    var cumple = obtenerCumpleanerosMisionHoy_();

    return {
      exito: true,
      mensaje: 'Diagnóstico generado.',
      datos: {
        envioAutomatico: String(leerValorConfiguracion_(CLAVE_MISION_ENVIO_AUTO)).toLowerCase() === 'true',
        horaConfig: horaConfig,
        horaActual: horaActual,
        zonaHoraria: ZONA_HORARIA_MISION,
        horaCoincide: horaMisionEnVentana_(horaActual, horaConfig),
        ventanaMinutos: VENTANA_MINUTOS_ENVIO_MISION,
        triggerInstalado: trigger.instalado,
        triggerTipo: trigger.tipo,
        triggerErrorPermisos: trigger.errorPermisos || '',
        yaProcesadoHoy: props.getProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA) === diaHoy,
        cronLatido: obtenerEstadoLatidoCronMision_(),
        envioPendiente: !!obtenerEnvioMisionPendiente_(),
        cumpleanerosHoy: cumple.length,
        cumpleaneros: cumple.map(function (c) {
          return { nombre: c.nombre, correo: c.correo };
        }),
        scriptTimeZone: Session.getScriptTimeZone()
      }
    };
  } catch (error) {
    return { exito: false, mensaje: error.message, datos: {} };
  }
}

/**
 * Procesa envíos automáticos diarios de Misión (ejecutar con trigger cada minuto).
 * @param {Object} [opciones]
 * @param {boolean} [opciones.ignorarHora]
 * @param {boolean} [opciones.ignorarDia]
 * @returns {Object}
 */
function procesarEnvioAutomaticoMision_(opciones) {
  opciones = opciones || {};
  var ignorarHora = !!opciones.ignorarHora;
  var ignorarDia = !!opciones.ignorarDia;

  var resultado = {
    exito: true,
    procesados: 0,
    exitos: 0,
    errores: 0,
    detalles: []
  };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    registrarLatidoCronMision_('Otro proceso de envío Misión en curso.');
    resultado.mensaje = 'Otro proceso en curso.';
    return resultado;
  }

  try {
    asegurarConfigMision_();
    var horaConfig = normalizarHoraMision_(leerValorConfiguracion_(CLAVE_MISION_ENVIO_HORA));
    var ahora = new Date();
    var horaActual = Utilities.formatDate(ahora, ZONA_HORARIA_MISION, 'HH:mm');
    var diaHoy = Utilities.formatDate(ahora, ZONA_HORARIA_MISION, 'yyyy-MM-dd');
    var props = PropertiesService.getScriptProperties();
    var autoVal = leerValorConfiguracion_(CLAVE_MISION_ENVIO_AUTO);
    var enVentana = ignorarHora || horaMisionEnVentana_(horaActual, horaConfig);

    if (!ignorarHora && String(autoVal).toLowerCase() !== 'true') {
      registrarLatidoCronMision_('Automático desactivado. Hora: ' + horaActual);
      resultado.mensaje = 'Envío automático desactivado.';
      return resultado;
    }

    if (!enVentana) {
      registrarLatidoCronMision_('Fuera de ventana. Programada ' + horaConfig + ', actual ' + horaActual);
      resultado.mensaje = 'Fuera de hora programada (' + horaConfig + '). Hora actual: ' + horaActual + '.';
      return resultado;
    }

    if (!ignorarDia && props.getProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA) === diaHoy) {
      var pendientePrevio = obtenerEnvioMisionPendiente_();
      if (!pendientePrevio || !pendientePrevio.items || pendientePrevio.items.length === 0) {
        resultado.mensaje = 'Los envíos de hoy ya fueron procesados correctamente.';
        registrarLatidoCronMision_(resultado.mensaje);
        return resultado;
      }
    }

    var cumpleaneros = obtenerCumpleanerosMisionHoy_();
    if (cumpleaneros.length === 0) {
      resultado.mensaje = ignorarHora
        ? 'No hay cumpleañeros activos con correo para hoy.'
        : 'Sin cumpleañeros hoy a las ' + horaConfig + '.';
      if (!ignorarDia) {
        props.setProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA, diaHoy);
      }
      limpiarEnvioMisionPendiente_();
      registrarLatidoCronMision_(resultado.mensaje);
      return resultado;
    }

    var pendiente = obtenerEnvioMisionPendiente_();
    var colaEnUso = pendiente && pendiente.procesandoCliente &&
      !colaCanvasMisionEstaObsoleta_(pendiente.procesandoDesde);

    if (!colaEnUso) {
      var totalCola = guardarColaCanvasMision_(cumpleaneros, horaConfig);
      pendiente = obtenerEnvioMisionPendiente_();
      if (totalCola === 0) {
        if (!ignorarDia) {
          props.setProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA, diaHoy);
        }
        resultado.mensaje = 'Todos los cumpleañeros de hoy ya recibieron correo.';
        registrarLatidoCronMision_(resultado.mensaje);
        return resultado;
      }
    }

    var cacheHoy = construirCacheEnviosExitososHoyMision_();
    var pendientesRestantes = 0;
    if (pendiente && pendiente.items) {
      for (var p = 0; p < pendiente.items.length; p++) {
        if (!colaboradorYaRecibioCorreoHoyMision_(pendiente.items[p].idColaborador, cacheHoy)) {
          pendientesRestantes++;
        }
      }
    }
    resultado.mensaje = 'Cola preparada: ' + pendientesRestantes +
      ' envío(s). El navegador en Misión los enviará con tarjeta personalizada (1 por persona).';
    registrarLatidoCronMision_(resultado.mensaje);
    registrarHistorialMision_('Envío automático', '', ignorarHora ? 'PRUEBA' : 'CRON', 'EXITO', resultado.mensaje);
  } catch (error) {
    resultado.exito = false;
    resultado.mensaje = error.message;
    registrarLatidoCronMision_('Error: ' + error.message);
    registrarHistorialMision_('Envío automático', '', ignorarHora ? 'PRUEBA' : 'CRON', 'ERROR', error.message);
  } finally {
    lock.releaseLock();
  }

  return resultado;
}

/**
 * Punto de entrada del trigger programado.
 * @returns {Object}
 */
function procesarEnvioAutomaticoMision() {
  desactivarEnvioAutomaticoMision_();
  return {
    exito: true,
    mensaje: 'Envío automático Misión deshabilitado. Use borradores manuales.',
    procesados: 0,
    exitos: 0,
    errores: 0,
    detalles: []
  };
}

/**
 * Ejecuta el envío automático ignorando hora y bloqueo diario (solo pruebas).
 * @returns {Object}
 */
function ejecutarEnvioAutomaticoMisionPrueba() {
  return procesarEnvioAutomaticoMision();
}

/**
 * Instala trigger cada minuto para envío automático Misión.
 * @returns {Object}
 */
function instalarTriggerEnvioMision() {
  eliminarTriggersEnvioMision_();
  return {
    exito: true,
    mensaje: 'El envío automático de Misión está deshabilitado.'
  };
}

/**
 * Envío manual de prueba para un colaborador Misión (desde panel).
 * @param {string} idColaborador
 * @returns {Object}
 */
function enviarFelicitacionMisionManual(idColaborador) {
  var reg = null;
  try {
    reg = obtenerMisionPorId_(idColaborador);
    if (!reg) {
      throw new Error('Colaborador no encontrado.');
    }
    if (estaInactivoMision_(reg)) {
      throw new Error('El colaborador está inactivo o retirado.');
    }
    if (!reg.correo) {
      throw new Error('El colaborador no tiene correo.');
    }

    var res = enviarFelicitacionMision_(reg);
    return {
      exito: true,
      mensaje: 'Correo enviado correctamente a ' + reg.correo + '.',
      datos: res
    };
  } catch (error) {
    if (reg) {
      registrarEnvioMision_({
        idColaborador: reg.idColaborador,
        nombre: reg.nombre,
        correo: reg.correo,
        empresa: reg.empresaCliente,
        resultado: 'ERROR',
        respuesta: error.message
      });
      registrarHistorialMision_(reg.nombre, reg.empresaCliente, 'ENVIO', 'ERROR', error.message);
    }
    return { exito: false, mensaje: error.message };
  }
}

/**********************
 * LIMPIEZA MANUAL (Apps Script > Ejecutar)
 **********************/

/**
 * Vacía filas de datos de una hoja (conserva encabezados).
 * @param {string} nombreHoja
 * @returns {number} Filas eliminadas
 */
function vaciarFilasHoja_(nombreHoja) {
  var hoja = obtenerSpreadsheet().getSheetByName(nombreHoja);
  if (!hoja || hoja.getLastRow() <= 1) {
    return 0;
  }
  var ultimaFila = hoja.getLastRow();
  var numCols = Math.max(hoja.getLastColumn(), 1);
  var filas = ultimaFila - 1;
  hoja.getRange(2, 1, ultimaFila, numCols).clearContent();
  return filas;
}

/**
 * Limpia propiedades del envío automático Misión (cola, bloqueo diario, cron).
 */
function limpiarPropiedadesEnvioMision_() {
  var props = PropertiesService.getScriptProperties();
  props.deleteProperty(PROPIEDAD_MISION_ULTIMO_ENVIO_DIA);
  props.deleteProperty(PROPIEDAD_MISION_ENVIO_PENDIENTE);
  props.deleteProperty(PROPIEDAD_MISION_CRON_ULTIMO_LATIDO);
  props.deleteProperty(PROPIEDAD_MISION_CRON_ULTIMO_DETALLE);
}

/**
 * Ejecutar en el editor de Apps Script: seleccione esta función y pulse Ejecutar.
 *
 * Borra TODOS los registros de colaboradores y datos operativos de prueba:
 * STAFF, MISIÓN, envíos Misión, retiros, historial de cargas e historial global.
 *
 * NO borra: CONFIGURACION, PLANTILLAS, MENSAJES ni archivos en Drive.
 *
 * @returns {Object}
 */
function ejecutarLimpiezaTotalRegistros() {
  var resumen = {
    exito: true,
    mensaje: '',
    detalle: {}
  };

  try {
    resumen.detalle.STAFF = vaciarFilasHoja_('STAFF');
    resumen.detalle.MISION = vaciarFilasHoja_('MISION');
    resumen.detalle.MISION_ENVIOS = vaciarFilasHoja_('MISION_ENVIOS');
    resumen.detalle.RETIROS = vaciarFilasHoja_('RETIROS');
    resumen.detalle.CARGAS = vaciarFilasHoja_('CARGAS');
    resumen.detalle.HISTORIAL = vaciarFilasHoja_('HISTORIAL');

    limpiarPropiedadesEnvioMision_();
    resumen.detalle.propiedadesMision = 'reiniciadas';

    var total = 0;
    for (var clave in resumen.detalle) {
      if (resumen.detalle.hasOwnProperty(clave) && typeof resumen.detalle[clave] === 'number') {
        total += resumen.detalle[clave];
      }
    }

    resumen.mensaje = 'Limpieza total completada. Filas borradas: ' + total + '.';
    Logger.log(resumen.mensaje);
    Logger.log(JSON.stringify(resumen.detalle));

    try {
      registrarHistorial('Limpieza manual', 'SISTEMA', 'MANTENIMIENTO', 'EXITO',
        'ejecutarLimpiezaTotalRegistros — ' + total + ' fila(s) eliminada(s).');
    } catch (ignoreHistorial) {}

    return resumen;
  } catch (error) {
    resumen.exito = false;
    resumen.mensaje = error.message;
    Logger.log('Error ejecutarLimpiezaTotalRegistros: ' + error.message);
    return resumen;
  }
}

/**
 * Solo Misión + envíos Misión + bloqueo automático (sin tocar STAFF ni historial global).
 * Ejecutar en Apps Script si solo quiere vaciar el módulo Misión.
 * @returns {Object}
 */
function ejecutarLimpiezaSoloMision() {
  try {
    var mision = vaciarFilasHoja_('MISION');
    var envios = vaciarFilasHoja_('MISION_ENVIOS');
    limpiarPropiedadesEnvioMision_();

    var mensaje = 'Misión limpiada. Registros: ' + mision + ', envíos: ' + envios + '.';
    Logger.log(mensaje);

    return {
      exito: true,
      mensaje: mensaje,
      detalle: { MISION: mision, MISION_ENVIOS: envios }
    };
  } catch (error) {
    Logger.log('Error ejecutarLimpiezaSoloMision: ' + error.message);
    return { exito: false, mensaje: error.message };
  }
}

/**********************
 * HISTORIAL
 **********************/

// registrarHistorial() definido en BASE DE DATOS
