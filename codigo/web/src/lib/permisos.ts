// Los permisos de las personas del estudio (permisos-por-persona): el catálogo
// y sus reglas. No hay roles: cada persona tiene su lista de permisos
// (personas.permisos) y el portal y el backoffice solo preguntan si la persona
// de la sesión tiene uno (tienePermiso). Puro, sin servidor ni navegador: lo
// usan el esquema (el check personas_permisos sale de PERMISOS), la sesión
// (lib/sesion.ts: conPermiso y permisoRequerido), las acciones y los
// componentes, que preguntan con la misma tienePermiso (el servidor lo vuelve
// a controlar siempre).
//
// Sumar un permiso es sumar su entrada en PERMISOS (en el orden del cuadro),
// generar la migración del check con `pnpm db:generate` y pedirlo donde
// corresponda: en una página o una lectura, con permisoRequerido; en una
// acción, con conPermiso. A la migración se le suma a mano un UPDATE que se lo
// da a las personas activas con el permiso Permisos (al final de su lista, como
// 0025_fuentes-de-novedades); a las demás se lo da alguien con el permiso
// Permisos desde Usuarios y permisos.

/** Los grupos del cuadro de permisos, en orden. */
export const GRUPOS_DE_PERMISOS = [
  { id: "tareas", nombre: "Tareas" },
  // El id es el de cuando la sección se llamaba Horas extra: no se ve, y cambiarlo no vale la migración.
  { id: "horas-extra", nombre: "Horas y licencias" },
  // permisos-que-faltaban: las contraseñas compartidas del cofre, entre Horas y licencias y Backoffice.
  { id: "cofre", nombre: "Cofre" },
  { id: "backoffice", nombre: "Backoffice" },
] as const

export type GrupoDePermisos = (typeof GRUPOS_DE_PERMISOS)[number]["id"]

/**
 * Un permiso del catálogo: su nombre, qué deja hacer, su grupo en el cuadro y
 * los permisos que requiere (sin ellos no se tiene: darlo los suma y quitar
 * uno de ellos lo quita). Con NoInfer, un `requiere` que no es el id de ningún
 * permiso del catálogo no compila.
 */
type DefinicionDePermiso<Id extends string> = {
  id: Id
  nombre: string
  descripcion: string
  grupo: GrupoDePermisos
  requiere: readonly NoInfer<Id>[]
}

const catalogo = <const Id extends string>(permisos: readonly DefinicionDePermiso<Id>[]) => permisos

/** El catálogo, en el orden del cuadro de permisos. */
export const PERMISOS = catalogo([
  {
    id: "asignar-tareas",
    nombre: "Asignar tareas",
    descripcion:
      "Elegir el responsable de cualquier tarea o entrega: asignar una sin responsable a cualquier persona (también a sí misma), reasignar la de otra persona a quien sea y dejarla sin responsable. También cambiar quién lleva cada presentación de cada cliente en Equipo › Asignaciones, y pasarle, si se elige, las entregas sin presentar de esa presentación.",
    grupo: "tareas",
    requiere: ["asignar-tareas-propias", "tomar-tareas-vacias"],
  },
  {
    id: "asignar-tareas-propias",
    nombre: "Asignar tareas propias",
    descripcion: "Pasarle a otra persona una tarea o una entrega de la que es responsable, o dejarla sin responsable.",
    grupo: "tareas",
    requiere: [],
  },
  {
    id: "tomar-tareas-vacias",
    nombre: "Tomar tareas vacías",
    descripcion: "Asignarse una tarea o una entrega sin responsable.",
    grupo: "tareas",
    requiere: [],
  },
  {
    // mover-tareas-ajenas: sin él, una persona solo cambia el estado de las tareas de las que es responsable (una sin
    // responsable también es ajena, a confirmar). La migración 0109 se lo dio a las activas con Permisos y a toda
    // persona con Supervisar tareas, que lo requiere. No está en PERMISOS_POR_DEFECTO (a confirmar).
    id: "mover-tareas-ajenas",
    nombre: "Mover tareas ajenas",
    descripcion:
      "Cambiar el estado de una tarea de la que no es responsable, también de una sin responsable: desde el detalle, el tablero, «Mover a», el clic derecho y «Deshacer». Sin él, solo cambia el estado de sus propias tareas.",
    grupo: "tareas",
    requiere: [],
  },
  {
    id: "supervisar-tareas",
    nombre: "Supervisar tareas",
    descripcion:
      "Aprobar o devolver una tarea o una entrega que está en Para aprobar y de la que no es responsable, reabrir una entrega Presentada, eliminar una tarea o una entrega, volver a crear una entrega eliminada y cambiar la obligación y la entrega de cualquier tarea.",
    grupo: "tareas",
    requiere: ["mover-tareas-ajenas"],
  },
  {
    // carga-de-trabajo-para-supervisar: sin él, Equipo › Carga de trabajo no aparece y su dirección muestra Directorio
    // (el servidor no lee sus datos). Independiente de Supervisar tareas, sin requisitos ni entre los permisos por
    // defecto. La migración 0138 se lo dio a las activas con Permisos y a toda persona con Supervisar tareas.
    id: "ver-carga-del-equipo",
    nombre: "Ver la carga del equipo",
    descripcion:
      "Ver la vista Equipo › Carga de trabajo: las tareas abiertas, los compromisos de la semana, las alertas y las presentaciones asignadas de cada persona del equipo. Sin él, la vista no aparece; lo propio está en Inicio › Mis pendientes.",
    grupo: "tareas",
    requiere: [],
  },
  {
    // envios-al-cliente: aprobar y devolver lo que se manda a aprobar antes de mandárselo al cliente (hoy, el calendario
    // del mes), también lo propio. Prepararlo, mandarlo a aprobar y marcarlo como enviado no piden permiso. Sin
    // requisitos ni entre los permisos por defecto; la migración 0142 se lo dio a las personas activas con Permisos.
    id: "aprobar-envios-al-cliente",
    nombre: "Aprobar envíos al cliente",
    descripcion:
      "Aprobar o devolver un envío al cliente que está Para aprobar, también uno que preparó o mandó a aprobar ella misma. Sin él, la vista Envíos al cliente no ofrece «Revisar».",
    grupo: "tareas",
    requiere: [],
  },
  {
    // avisos-del-estudio: al final del grupo Tareas, sin requisitos ni entre los permisos por defecto. La migración 0087
    // se lo dio a las personas activas con Permisos, con la lista vuelta a armar en el orden del catálogo.
    id: "avisos-del-estudio",
    nombre: "Avisos del estudio",
    descripcion:
      "Crear los avisos del estudio, desde el Calendario o desde \"Nuevo\" en cualquier página, y editarlos, moverlos y borrarlos, también los que publicó otra persona. Sin él, los avisos se ven en el Calendario pero no se crean ni se cambian.",
    grupo: "tareas",
    requiere: [],
  },
  {
    id: "ver-horas-del-equipo",
    nombre: "Ver horas del equipo",
    descripcion: "Ver las horas extra que cargaron las demás personas.",
    grupo: "horas-extra",
    requiere: [],
  },
  {
    id: "aprobar-horas-extra",
    nombre: "Aprobar horas extra",
    descripcion: "Aprobar o devolver la semana de horas extra de otra persona.",
    grupo: "horas-extra",
    requiere: ["ver-horas-del-equipo"],
  },
  {
    // bloques-de-horas-y-licencias: separa de Aprobar licencias lo que es solo ver (la vista Equipo de licencias y el tipo
    // de las licencias ajenas). La migración 0125 se lo dio solo a quien tenía Aprobar licencias (activa o dada de baja) y a
    // las plantillas con Aprobar licencias, no a quien tiene Permisos: nadie ganó ni perdió acceso.
    id: "ver-licencias-del-equipo",
    nombre: "Ver licencias del equipo",
    descripcion:
      "Ver la vista Equipo de licencias: los saldos del período y las próximas licencias de las demás personas, sin poder cambiarlos. También ver el tipo de las licencias de las demás personas en el Calendario, en Equipo › Horarios y en Equipo › Carga de trabajo.",
    grupo: "horas-extra",
    requiere: [],
  },
  {
    id: "aprobar-licencias",
    nombre: "Aprobar licencias",
    descripcion:
      "Ver la vista Licencias para aprobar, aprobar o rechazar las licencias pendientes de las demás personas, cancelarlas, cargar una licencia para otra persona y ajustar su saldo.",
    grupo: "horas-extra",
    requiere: ["ver-licencias-del-equipo"],
  },
  {
    // aprobar-lo-propio-en-licencias: las únicas excepciones a que nadie aprueba ni ajusta lo propio en las licencias
    // (puede de lib/licencias/estados.ts y puedeAjustarSaldo de lib/licencias/ajustes.ts). Rechazar la propia sigue sin
    // poder hacerse. La migración 0124 se los dio a las personas activas con Permisos y Aprobar licencias, con la lista
    // vuelta a armar en el orden del catálogo; no a las plantillas ni a permisos_de_la_baja.
    id: "aprobar-licencias-propias",
    nombre: "Aprobar sus propias licencias",
    descripcion:
      "Aprobar una licencia propia que está Pendiente, en Licencias para aprobar o desde la campana. No deja rechazarla: la propia se cancela.",
    grupo: "horas-extra",
    requiere: ["aprobar-licencias"],
  },
  {
    id: "ajustar-saldo-propio",
    nombre: "Ajustar su propio saldo",
    descripcion: "Sumar, restar o quitar el ajuste del propio saldo de licencias en Saldos del período, con las mismas reglas que el de otra persona.",
    grupo: "horas-extra",
    requiere: ["aprobar-licencias"],
  },
  {
    // horarios-del-equipo: al final del grupo Horas y licencias (*a confirmar* el grupo), sin requisitos ni entre los
    // permisos por defecto. Ver los horarios no lo pide (los ve toda persona con sesión). La migración 0118 se lo dio a
    // las personas activas con Permisos, con la lista vuelta a armar en el orden del catálogo.
    id: "horarios-del-equipo",
    nombre: "Horarios del equipo",
    descripcion:
      "Cargar, cambiar y borrar las semanas habituales y los días de cualquier persona en Equipo › Horarios, también los propios. Con «Entrar al backoffice», también el módulo Etiquetas de horarios. Sin él, los horarios se ven igual, sin poder cambiar nada.",
    grupo: "horas-extra",
    requiere: [],
  },
  {
    // permisos-que-faltaban: las contraseñas compartidas pedían solo sesión. La migración 0083 les dio los dos permisos
    // del cofre a todas las personas activas (no solo a quien tiene Permisos), así nadie perdió nada al desplegar.
    // No están en PERMISOS_POR_DEFECTO: una persona nueva no ve las compartidas hasta que se le dan (a confirmar).
    id: "ver-cofre",
    nombre: "Ver el cofre",
    descripcion:
      "Ver las contraseñas compartidas del cofre, del estudio y de los clientes: la lista, cada contraseña, mostrarla y copiarla, sus campos ocultos y sus adjuntos; la pestaña Accesos y claves de la ficha de cada cliente; y los avisos de las compartidas por vencer en la campana. No da acceso a las contraseñas personales de nadie.",
    grupo: "cofre",
    requiere: [],
  },
  {
    id: "administrar-cofre",
    nombre: "Administrar el cofre",
    descripcion: "Crear, editar, renovar y eliminar contraseñas compartidas, y adjuntarles o quitarles archivos.",
    grupo: "cofre",
    requiere: ["ver-cofre"],
  },
  {
    id: "backoffice",
    nombre: "Entrar al backoffice",
    // plantillas-de-mensajes-al-cliente: Plantillas era el único módulo sin permiso propio; ahora cada módulo pide el suyo.
    descripcion: "Abrir el backoffice. Cada módulo pide además su permiso propio: sin ninguno, el backoffice no muestra ningún módulo.",
    grupo: "backoffice",
    requiere: [],
  },
  {
    id: "empleados",
    nombre: "Empleados",
    descripcion:
      "Ver y administrar el módulo Empleados del backoffice: el legajo de cada persona, salvo la remuneración. No da de alta ni de baja a nadie ni cambia su acceso: eso es del permiso Permisos. También editar los datos de cualquier persona en Equipo › Directorio y cargar la fecha de ingreso.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    // legajo-de-empleados: después de Empleados, así alguien administra al personal sin ver los sueldos. La migración
    // 0082 se lo dio a las personas activas con Permisos, con la lista vuelta a armar en el orden del catálogo.
    id: "remuneraciones",
    nombre: "Remuneraciones",
    descripcion: "Ver y cargar la remuneración de cada persona en su legajo del módulo Empleados, con las remuneraciones anteriores.",
    grupo: "backoffice",
    requiere: ["empleados"],
  },
  {
    id: "permisos",
    nombre: "Permisos",
    descripcion:
      "Ver y administrar el módulo Usuarios y permisos del backoffice: dar de alta a una persona, cambiar su nombre, su mail y su color, darla de baja, reactivarla, borrar su cuenta, restablecer su verificación en dos pasos, cambiar sus permisos y su participación en el portal, y aplicar las plantillas de permisos. Nunca los propios ni los de una persona administradora del portal (eso lo hace otra administradora).",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    // plantillas-de-permisos-sembradas: después de Permisos, porque arma lo que Permisos aplica. Requiere Permisos para
    // poder abrir el módulo donde están las plantillas. La migración 0105 se lo dio a las personas activas con Permisos.
    // No confundir con "Plantillas" (los mensajes al cliente).
    id: "plantillas-de-permisos",
    nombre: "Plantillas de permisos",
    descripcion:
      "Crear, editar, duplicar y eliminar las plantillas de permisos del módulo Usuarios y permisos. Aplicarlas pide solo el permiso Permisos. No tiene que ver con el módulo Plantillas, el de los mensajes al cliente.",
    grupo: "backoffice",
    requiere: ["permisos"],
  },
  {
    id: "licencias",
    nombre: "Licencias",
    descripcion:
      "Ver y cambiar el módulo Tipos de licencia del backoffice: los tipos de licencia, cómo cuenta los días cada uno, si piden aprobación y sus cupos.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    // dias-no-laborables: los feriados salieron del módulo Licencias a su propio módulo. La migración 0117 se lo dio a
    // las personas activas con Licencias o Permisos, así nadie que administraba los feriados pierde el acceso.
    id: "feriados",
    nombre: "Feriados y asuetos",
    descripcion:
      "Ver y cambiar el módulo Feriados y asuetos del backoffice: los días no laborables (feriados oficiales, feriados del estudio y asuetos), si cada uno se tiene en cuenta y si se planifican tareas, la lectura del calendario oficial y los tipos de asueto.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    id: "clientes",
    nombre: "Clientes",
    descripcion:
      "Ver y administrar el módulo Clientes del backoffice: dar de alta a un cliente, corregir su nombre, su CUIT, su rubro y desde cuándo es cliente, darlo de baja, reactivarlo y eliminar uno que nunca se usó. También cambiar las presentaciones de cada cliente desde su ficha y su mes de cierre.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    id: "presentaciones",
    nombre: "Presentaciones",
    descripcion:
      "Ver y administrar el módulo Presentaciones del backoffice: dar de alta una presentación o una etapa, corregir su nombre, su descripción, su categoría y su descripción para Novedades, editar sus pasos, administrar las categorías, cambiar su orden, darla de baja, reactivarla y eliminar una que nunca se usó.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    id: "vencimientos",
    nombre: "Vencimientos",
    descripcion:
      "Ver y cambiar el módulo Vencimientos del backoffice: el calendario de vencimientos por terminación de CUIT de cada presentación y período, y generar las entregas de un período.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    // quitar-revisado-del-calendario: justo después de Vencimientos, que requiere (como Remuneraciones con Empleados).
    // Marcar revisado sigue pidiendo solo Vencimientos. La migración 0126 se lo dio a las personas activas con Permisos
    // que ya tenían Vencimientos, y a la plantilla sembrada "Administración del portal" si seguía como la dejó el portal.
    id: "quitar-revisado",
    nombre: "Quitar revisado",
    descripcion:
      "Quitar la marca de revisado de una fila del calendario de vencimientos, la haya puesto una persona o la lectura de la agenda de ARCA. Marcar revisado pide solo Vencimientos.",
    grupo: "backoffice",
    requiere: ["vencimientos"],
  },
  {
    // plantillas-de-mensajes-al-cliente: entre Vencimientos y Fuentes de novedades, como el módulo en la lista. La
    // migración 0093 se lo dio a las personas activas con Permisos, con la lista vuelta a armar en el orden del catálogo.
    id: "plantillas",
    nombre: "Plantillas",
    descripcion:
      "Ver y cambiar el módulo Plantillas del backoffice: el texto de los mensajes que el portal le prepara al cliente, el aviso de cada entrega y el calendario del mes.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    id: "fuentes-de-novedades",
    nombre: "Fuentes de novedades",
    descripcion:
      "Ver y administrar el módulo Fuentes de novedades del backoffice: agregar, renombrar y quitar las publicaciones que lee Novedades además de las oficiales.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    // informacion-del-estudio-en-su-modulo: los datos del estudio salieron de Ajustes a su propio módulo, al lado del
    // permiso del que salen. La migración 0151 se lo dio a las personas activas con Ajustes o Permisos (y a las plantillas
    // con Ajustes), así nadie que editaba los datos del estudio pierde el acceso.
    id: "informacion-del-estudio",
    nombre: "Información del estudio",
    descripcion:
      "Ver y cambiar el módulo Información del estudio del backoffice: el nombre, el CUIT, el contacto, los socios y los servicios del estudio, que ve todo el equipo en Documentación y que van en los documentos para los clientes.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    id: "ajustes",
    nombre: "Ajustes",
    descripcion:
      "Ver y cambiar el módulo Ajustes del backoffice: los ajustes del portal para todo el estudio, como cada cuánto se buscan las novedades normativas. No incluye los datos del estudio: son del permiso Información del estudio.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    id: "integraciones",
    nombre: "Integraciones",
    descripcion:
      "Ver el módulo Integraciones del backoffice: si Google Calendar está configurado y el estado de la conexión de cada persona, sin poder cambiarlo.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
  {
    // Al final del catálogo (auditoria-del-cofre): así la migración 0063 se lo da a quien tiene Permisos con un
    // array_append y la lista queda normalizada. En el marco, el módulo va entre Integraciones y Ajustes.
    id: "auditoria",
    nombre: "Auditoría",
    descripcion:
      "Ver el módulo Auditoría del backoffice, sin poder cambiarlo: quién ingresó al portal, cuándo y desde dónde, y quién cambió la seguridad y la configuración (los permisos, las personas, la verificación en dos pasos, los clientes, las presentaciones, el calendario de vencimientos, las asignaciones y los ajustes), y cuándo; y quién mostró o copió cada contraseña compartida del cofre y sus campos ocultos, y quién abrió o descargó sus adjuntos. No da acceso a las contraseñas personales de nadie.",
    grupo: "backoffice",
    requiere: ["backoffice"],
  },
])

export type Permiso = (typeof PERMISOS)[number]["id"]

export type DefinicionPermiso = (typeof PERMISOS)[number]

/**
 * Los permisos de cada grupo, en el orden del catálogo: las columnas del cuadro, los bloques de "Qué deja hacer cada
 * permiso" y las casillas del diálogo de una plantilla de permisos (plantillas-de-permisos), con la misma agrupación.
 */
export const PERMISOS_POR_GRUPO = GRUPOS_DE_PERMISOS.map((grupo) => ({ ...grupo, permisos: PERMISOS.filter((p) => p.grupo === grupo.id) }))

/** Los ids de todo el catálogo, en orden: los que da `pnpm db:permisos`. */
export const TODOS_LOS_PERMISOS: readonly Permiso[] = PERMISOS.map((p) => p.id)

/**
 * Los permisos por defecto: los recibe una persona al darla de alta o al
 * reactivarla (y, con la migración, quien era empleada). Así cualquiera del
 * equipo puede tomar una tarea sin responsable y pasar o soltar las suyas.
 */
export const PERMISOS_POR_DEFECTO: readonly Permiso[] = ["asignar-tareas-propias", "tomar-tareas-vacias"]

export const TEXTOS_PERMISOS = {
  propios: "Tus permisos los cambia otra persona con el permiso Permisos.",
  // administradores-del-portal: la regla de siempre pasó a "siempre queda una persona administradora del portal".
  ultimo: "Tiene que quedar al menos una persona administradora del portal.",
  noSeGuardo: "No se pudo guardar el cambio. Probá de nuevo.",
  // El aviso de cada cambio guardado del cuadro, con "Deshacer" (components/aviso-con-deshacer.ts).
  deshacer: "Deshacer",
  deshaciendo: "Deshaciendo…",
  deshecho: (nombre: string) => `Se deshizo el cambio de ${nombre}.`,
  noSeDeshizo: "No se pudo deshacer el cambio. Probá de nuevo.",
  cambiaronDespues: (nombre: string) => `No se deshizo: los permisos de ${nombre} cambiaron después. Revisalos en su pestaña Permisos.`,
} as const

export const esPermiso = (valor: unknown): valor is Permiso => PERMISOS.some((p) => p.id === valor)

export const definicionDePermiso = (permiso: Permiso): DefinicionPermiso => PERMISOS.find((p) => p.id === permiso)!

/** Si la lista tiene el permiso: una comparación en memoria, sobre los permisos que ya trajo la sesión. */
export const tienePermiso = (permisos: readonly string[], permiso: Permiso): boolean => permisos.includes(permiso)

/** Los permisos que `permiso` requiere, también los requisitos de sus requisitos, en el orden del catálogo. */
export function requisitosDe(permiso: Permiso): Permiso[] {
  const encontrados = new Set<Permiso>()
  const pendientes: Permiso[] = [...definicionDePermiso(permiso).requiere]
  while (pendientes.length > 0) {
    const siguiente = pendientes.pop()!
    if (encontrados.has(siguiente)) continue
    encontrados.add(siguiente)
    pendientes.push(...definicionDePermiso(siguiente).requiere)
  }
  return TODOS_LOS_PERMISOS.filter((p) => encontrados.has(p))
}

/** Los permisos que requieren a `permiso`, también de forma indirecta: los que se pierden al quitarlo. */
export const dependientesDe = (permiso: Permiso): Permiso[] => TODOS_LOS_PERMISOS.filter((p) => requisitosDe(p).includes(permiso))

/**
 * La forma en que se guardan: sin lo que no es del catálogo, sin repetidos,
 * con los requisitos de cada uno y en el orden del catálogo.
 */
export function normalizarPermisos(lista: readonly unknown[]): Permiso[] {
  const conRequisitos = new Set<Permiso>()
  for (const valor of lista) {
    if (!esPermiso(valor)) continue
    conRequisitos.add(valor)
    for (const requisito of requisitosDe(valor)) conRequisitos.add(requisito)
  }
  return TODOS_LOS_PERMISOS.filter((p) => conRequisitos.has(p))
}

/**
 * Los permisos que quedan después de dar (`concedido` true) o quitar un
 * permiso: al darlo se suman sus requisitos; al quitarlo se van también los
 * que dependen de él. Siempre normalizados.
 */
export function cambiarPermiso(permisos: readonly Permiso[], permiso: Permiso, concedido: boolean): Permiso[] {
  if (concedido) return normalizarPermisos([...permisos, permiso])
  const sinEl = new Set<Permiso>([permiso, ...dependientesDe(permiso)])
  return normalizarPermisos(permisos.filter((p) => !sinEl.has(p)))
}

/**
 * Una fila de los permisos de una persona (Usuarios y permisos: la pestaña Permisos de su detalle y la pestaña
 * Planilla): sus permisos y su participación (usuarios-y-permisos: lo que no tiene va junto al nombre). `administrador`,
 * `tieneCuenta` y `dosPasos` (administradores-del-portal): la marca "Administrador del portal" y si se la puede nombrar
 * (con cuenta y la verificación activada).
 */
export type FilaDelCuadro = {
  iniciales: string
  nombre: string
  permisos: Permiso[]
  administrador: boolean
  tieneCuenta: boolean
  dosPasos: boolean
  recibeTrabajo: boolean
  enCalendario: boolean
  enElEquipo: boolean
  haceHorasExtra: boolean
}

/**
 * Las filas con el cambio de una casilla aplicado (con sus dependencias): lo
 * que muestra el cuadro mientras se guarda, lo mismo que va a guardar la acción.
 */
export function filasConElCambio<F extends FilaDelCuadro>(filas: readonly F[], iniciales: string, permiso: Permiso, concedido: boolean): F[] {
  return filas.map((fila) => (fila.iniciales === iniciales ? { ...fila, permisos: cambiarPermiso(fila.permisos, permiso, concedido) } : fila))
}

/** Si dos listas normalizadas son iguales. */
export const mismosPermisos = (a: readonly Permiso[], b: readonly Permiso[]) => a.length === b.length && a.every((p, i) => p === b[i])

/** Si el valor es una lista de permisos como se guarda (normalizada): la forma que vuelve a recibir el servidor al deshacer. */
export const esListaDePermisos = (valor: unknown): valor is Permiso[] =>
  Array.isArray(valor) && valor.every(esPermiso) && mismosPermisos(normalizarPermisos(valor), valor)

/** "Asignar tareas propias y Tomar tareas vacías": los nombres de unos permisos, en una frase. */
export const nombresDePermisos = (permisos: readonly Permiso[]) =>
  new Intl.ListFormat("es", { type: "conjunction" }).format(permisos.map((p) => definicionDePermiso(p).nombre))

/**
 * El aviso de un cambio guardado del cuadro, con las dependencias que
 * cambiaron con él, sacadas de la lista guardada antes y después (no de la que
 * se ve, que puede no ser la de la base): "Le diste Aprobar horas extra a
 * Tomás Gallo. También Ver horas del equipo." o "Le quitaste Tomar tareas
 * vacías a Diego Ferrer. También Asignar tareas.".
 */
export function textoDelCambio({
  nombre,
  permiso,
  concedido,
  antes,
  despues,
}: {
  nombre: string
  permiso: Permiso
  concedido: boolean
  antes: readonly Permiso[]
  despues: readonly Permiso[]
}): string {
  const tambien = concedido
    ? despues.filter((p) => p !== permiso && !antes.includes(p))
    : antes.filter((p) => p !== permiso && !despues.includes(p))
  const delPermiso = definicionDePermiso(permiso).nombre
  const principal = concedido ? `Le diste ${delPermiso} a ${nombre}.` : `Le quitaste ${delPermiso} a ${nombre}.`
  return tambien.length > 0 ? `${principal} También ${nombresDePermisos(tambien)}.` : principal
}

/**
 * Qué hace "Deshacer" de un cambio con la lista que la persona tiene ahora:
 * si ya es la de antes (un reintento, o alguien la dejó así), nada y sale bien;
 * si es la que dejó el cambio, vuelve a la de antes; si es otra (otro cambio
 * o una baja después), no la toca. Se compara la lista entera, no la casilla:
 * un cambio posterior de otro permiso movió quizá sus dependencias.
 */
export function alDeshacerElCambio(
  actual: readonly Permiso[],
  antes: readonly Permiso[],
  despues: readonly Permiso[]
): "ya-estaba" | "volver" | "cambiaron-despues" {
  if (mismosPermisos(actual, antes)) return "ya-estaba"
  return mismosPermisos(actual, despues) ? "volver" : "cambiaron-despues"
}
