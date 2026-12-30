// El registro de los cambios de la seguridad y la configuración (auditoria-de-cambios): anotar un evento, anotarlo sin
// bloquear, leerlo para la pestaña Cambios del módulo Auditoría y borrar los de seguridad que pasaron la retención. Sin
// "server-only" ni lib/db/index.ts: recibe la conexión o la transacción, como anotarAcceso (accesos-del-cofre.ts), así
// la usan las acciones, lib/auth.ts, lib/sesion.ts, los comandos de scripts/, la revisión del cofre
// (lib/cofre/programador.ts, con su propia conexión) y la lectura del backoffice (leerEventosDeAuditoria,
// lib/db/backoffice.ts, que controla el permiso antes de llamar a registroDeEventos).
//
// **Sin registro no hay cambio**: una acción que cambia la seguridad o la configuración llama a anotarEvento con su
// transacción, después de escribir y solo si escribió algo; si tira, la transacción falla entera y la acción devuelve
// su `{ ok: false }` de siempre. Lo que no tiene una transacción propia del portal (los ingresos, cerrar la sesión, la
// verificación en dos pasos que hace Better Auth, los accesos denegados) usa anotarSinBloquear: si falla, una línea
// de error sin datos y nada más.

import { and, desc, eq, inArray, isNotNull, lt } from "drizzle-orm"

import { fallo } from "@/lib/acciones/contexto"
import {
  areaDe,
  LARGO_NOMBRE_DEL_OBJETO,
  LIMITE_DE_EVENTOS,
  TEXTOS_CAMBIOS,
  recortar,
  renglonesDelEvento,
  textoDelEvento,
  type CambiosDeAuditoria,
  type EventoPorAnotar,
  type FiltrosDeCambios,
} from "@/lib/auditoria/eventos"
import { errorSinDatos } from "@/lib/logs"

import { eventosDeAuditoria, personas } from "./esquema"
import type { ConexionOTransaccion } from "./numeros"
import { eventosQueBorraLaRetencion, limiteDeRetencion } from "./retencion"

/** Desde dónde se pidió: la IP (la regla de lib/ip-del-cliente.ts, con getIP) y el user-agent. Solo en los de seguridad. */
export type DesdeDonde = { ip: string | null; navegador: string | null }

/** Un evento por anotar, con quién, sobre qué y desde dónde. */
export type EventoConContexto = {
  /** La persona de la sesión, nunca una que mande el navegador. null: un comando ("El portal") o un ingreso rechazado ("Sin sesión"). */
  persona: string | null
  evento: EventoPorAnotar
  /** Lo que nombra ("persona:MR", objetoDe de lib/auditoria/eventos.ts); null sin objeto. */
  objeto: string | null
  /** El nombre de lo que nombra en ese momento. */
  nombre: string | null
  /** Solo en los de seguridad: en uno de configuración se ignora (el check eventos_de_auditoria_desde no lo acepta). */
  desde?: DesdeDonde | null
}

/** Lo que pide la base de la IP (check eventos_de_auditoria_ip): si no tiene esa forma, no se guarda. */
const ipValida = (ip: string | null | undefined): string | null => (ip && ip.length <= 64 && /^[0-9a-f:./]+$/i.test(ip) ? ip : null)

/**
 * Anota un evento, con la hora de la base. Un solo insert: si falla (la base no responde, un check), tira un error sin
 * los datos del evento (el de Drizzle pone la consulta y sus parámetros en su mensaje) y quien cambia algo no lo cambia.
 */
export async function anotarEvento(conexion: ConexionOTransaccion, { persona, evento, objeto, nombre, desde }: EventoConContexto): Promise<void> {
  const area = areaDe(evento.tipo)
  const deSeguridad = area === "seguridad" && desde
  try {
    await conexion.insert(eventosDeAuditoria).values({
      persona,
      tipo: evento.tipo,
      area,
      objeto,
      nombre: nombre === null ? null : recortar(nombre),
      datos: evento.datos,
      ip: deSeguridad ? ipValida(desde.ip) : null,
      navegador: deSeguridad && desde.navegador ? recortar(desde.navegador, LARGO_NOMBRE_DEL_OBJETO) : null,
    })
  } catch (error) {
    throw errorDelEvento(error, evento.tipo)
  }
}

/** El error de la base sin la consulta, sus parámetros ni la fila (errorSinDatos de lib/logs.ts): el mensaje y el código de Postgres, si los hay. */
function errorDelEvento(error: unknown, tipo: string): Error {
  const { error: mensaje, codigo } = errorSinDatos(error)
  return new Error(`No se pudo anotar el evento de auditoría ${tipo}${codigo ? ` (${codigo})` : ""}: ${mensaje}`)
}

/**
 * Anota un evento sin depender de que se pueda: si falla, escribe una línea de error sin datos y sigue (nunca tira).
 * Se espera, así el evento queda antes de responder, pero su falla no cambia la respuesta. Para lo que pasa fuera de
 * una acción del portal: los ingresos, cerrar la sesión, la verificación en dos pasos y los accesos denegados.
 * La línea va con `fallo` (lib/acciones/contexto.ts): dentro de una acción, en la línea de la acción.
 */
export async function anotarSinBloquear(conexion: ConexionOTransaccion, evento: EventoConContexto): Promise<void> {
  try {
    await anotarEvento(conexion, evento)
  } catch (error) {
    fallo("No se pudo anotar un evento de auditoría.", error, { area: "auditoria", evento: evento.evento.tipo })
  }
}

/**
 * Borra los eventos de **seguridad** que pasaron la retención del registro de auditoría (el ajuste de Backoffice ›
 * Ajustes, leído en la misma sentencia: limiteDeRetencion, retencion.ts) y devuelve cuántos borró. Los de configuración
 * quedan siempre (*a confirmar*), y también el evento más nuevo de cada ajuste (`objeto` "ajuste:<id>", aunque sea de
 * seguridad, como la verificación en dos pasos y las sesiones): es el "Último cambio" de su bloque en Ajustes
 * (normalizar-el-modelo-de-datos). La llama la revisión del cofre una vez por hora, después de borrarAccesosViejos.
 */
export async function borrarEventosViejos(conexion: ConexionOTransaccion): Promise<number> {
  const borrados = await conexion
    .delete(eventosDeAuditoria)
    .where(eventosQueBorraLaRetencion(limiteDeRetencion()))
    .returning({ id: eventosDeAuditoria.id })
  return borrados.length
}

/** Quién y cuándo, de un evento: `nombre` null es un comando ("El portal"). */
export type UltimoCambio = { nombre: string; en: string }

/**
 * El último cambio de cada objeto (por ejemplo "ajuste:cofre"): su evento más nuevo, con el nombre de la persona o
 * "El portal" si no tuvo (un comando). Un objeto sin eventos no figura en el resultado. Una sola consulta, con el
 * índice `eventos_de_auditoria_objeto`. No controla ningún permiso: lo hace quien la llama (leerAjustes).
 */
export async function ultimosCambiosDe(conexion: ConexionOTransaccion, objetos: readonly string[]): Promise<Record<string, UltimoCambio>> {
  if (objetos.length === 0) return {}
  const filas = await conexion
    .selectDistinctOn([eventosDeAuditoria.objeto], {
      objeto: eventosDeAuditoria.objeto,
      fecha: eventosDeAuditoria.fecha,
      nombre: personas.nombre,
    })
    .from(eventosDeAuditoria)
    .leftJoin(personas, eq(personas.iniciales, eventosDeAuditoria.persona))
    .where(inArray(eventosDeAuditoria.objeto, [...objetos]))
    .orderBy(eventosDeAuditoria.objeto, desc(eventosDeAuditoria.id))
  const cambios: Record<string, UltimoCambio> = {}
  for (const fila of filas) if (fila.objeto) cambios[fila.objeto] = { nombre: fila.nombre ?? TEXTOS_CAMBIOS.elPortal, en: fila.fecha.toISOString() }
  return cambios
}

const porNombre = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" })

/**
 * Lo que muestra la pestaña Cambios del módulo Auditoría: los eventos, del más nuevo al más viejo, de a
 * LIMITE_DE_EVENTOS (uno más para saber si hay más antiguos), desde el cursor `antes`; las personas con algún evento
 * (más la elegida aunque no tenga ninguno), y los filtros que reconoce (`elegidos`: la persona si es del estudio). Lo
 * que no reconoce vuelve en null y no filtra. Es solo de lectura. No controla el permiso: la llama
 * leerEventosDeAuditoria (lib/db/backoffice.ts), que empieza con permisoRequerido("auditoria").
 */
export async function registroDeEventos(conexion: ConexionOTransaccion, filtros: FiltrosDeCambios): Promise<CambiosDeAuditoria> {
  const [elegida] =
    filtros.persona === null
      ? []
      : await conexion
          .select({ iniciales: personas.iniciales, nombre: personas.nombre, bajaEn: personas.bajaEn })
          .from(personas)
          .where(eq(personas.iniciales, filtros.persona))
          .limit(1)
  const elegidos: FiltrosDeCambios = { persona: elegida?.iniciales ?? null, area: filtros.area, antes: filtros.antes }
  const condiciones = [
    elegidos.persona === null ? undefined : eq(eventosDeAuditoria.persona, elegidos.persona),
    elegidos.area === null ? undefined : eq(eventosDeAuditoria.area, elegidos.area),
    elegidos.antes === null ? undefined : lt(eventosDeAuditoria.id, elegidos.antes),
  ]

  const [filas, alguno, personasConEventos] = await Promise.all([
    conexion
      .select({
        id: eventosDeAuditoria.id,
        fecha: eventosDeAuditoria.fecha,
        persona: eventosDeAuditoria.persona,
        nombreDeLaPersona: personas.nombre,
        tipo: eventosDeAuditoria.tipo,
        area: eventosDeAuditoria.area,
        nombre: eventosDeAuditoria.nombre,
        datos: eventosDeAuditoria.datos,
        ip: eventosDeAuditoria.ip,
        navegador: eventosDeAuditoria.navegador,
      })
      .from(eventosDeAuditoria)
      .leftJoin(personas, eq(personas.iniciales, eventosDeAuditoria.persona))
      .where(and(...condiciones))
      .orderBy(desc(eventosDeAuditoria.id))
      .limit(LIMITE_DE_EVENTOS + 1),
    conexion.select({ id: eventosDeAuditoria.id }).from(eventosDeAuditoria).limit(1),
    conexion
      .select({ iniciales: personas.iniciales, nombre: personas.nombre, bajaEn: personas.bajaEn })
      .from(personas)
      .where(
        inArray(
          personas.iniciales,
          conexion.selectDistinct({ persona: eventosDeAuditoria.persona }).from(eventosDeAuditoria).where(isNotNull(eventosDeAuditoria.persona))
        )
      ),
  ])

  const opciones = personasConEventos.map((p) => ({ iniciales: p.iniciales, nombre: p.nombre, dadaDeBaja: p.bajaEn !== null }))
  if (elegida && !opciones.some((p) => p.iniciales === elegida.iniciales))
    opciones.push({ iniciales: elegida.iniciales, nombre: elegida.nombre, dadaDeBaja: elegida.bajaEn !== null })

  return {
    eventos: filas.slice(0, LIMITE_DE_EVENTOS).map((fila) => {
      const guardado = { tipo: fila.tipo, datos: fila.datos, nombre: fila.nombre }
      return {
        id: fila.id,
        fecha: fila.fecha.toISOString(),
        persona: fila.persona !== null && fila.nombreDeLaPersona !== null ? { iniciales: fila.persona, nombre: fila.nombreDeLaPersona } : null,
        sinSesion: fila.persona === null && fila.tipo === "ingreso-rechazado",
        tipo: fila.tipo,
        area: fila.area,
        texto: textoDelEvento(guardado),
        renglones: renglonesDelEvento(guardado),
        sobre: fila.nombre,
        ip: fila.ip,
        navegador: fila.navegador,
      }
    }),
    hayMas: filas.length > LIMITE_DE_EVENTOS,
    hayAlguno: alguno.length > 0,
    opciones: { personas: opciones.sort((a, b) => porNombre(a.nombre, b.nombre)) },
    elegidos,
  }
}
