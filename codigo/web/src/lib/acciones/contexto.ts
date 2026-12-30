// El contexto de cada server action (logs-de-las-acciones, decisión 3): un AsyncLocalStorage que abre `registrada`
// (registro.ts) y que llenan, sin pasarlo como argumento, lib/sesion.ts (la persona de la sesión y si faltó la sesión o
// el permiso) y `fallo` (el error que no se esperaba). Al terminar, el envoltorio escribe con eso una sola línea.
//
// Sin "server-only" ni Next: lo importan también lib/db/eventos-de-auditoria.ts y lo que usan los comandos de
// web/scripts/ (con tsx). Fuera de una acción (una página, una ruta, un programador, un comando) no hay contexto:
// marcarPersona y marcarMotivo no hacen nada y `fallo` escribe su propia línea.

import { AsyncLocalStorage } from "node:async_hooks"

import { datosSeguros, errorSinDatos, registrar, type ContextoDeLaAccion, type DatosDelRegistro } from "@/lib/logs"

// Uno solo por proceso, aunque el empaquetado duplique este módulo entre capas.
const global = globalThis as typeof globalThis & { __edbContextoDeLaAccion?: AsyncLocalStorage<ContextoDeLaAccion> }
const almacen = (global.__edbContextoDeLaAccion ??= new AsyncLocalStorage<ContextoDeLaAccion>())

/** Un contexto vacío para una acción que empieza. */
export function contextoNuevo(): ContextoDeLaAccion {
  return { datos: {}, fallos: 0, terminada: false }
}

/** El contexto de la acción que está corriendo, o undefined fuera de una (o si ya escribió su línea). */
export function contextoActual(): ContextoDeLaAccion | undefined {
  const contexto = almacen.getStore()
  return contexto && !contexto.terminada ? contexto : undefined
}

/** Corre `fn` dentro del contexto de una acción. */
export function correrEnContexto<R>(contexto: ContextoDeLaAccion, fn: () => R): R {
  return almacen.run(contexto, fn)
}

/** Anota en la acción que está corriendo las iniciales de la persona de la sesión (lib/sesion.ts). */
export function marcarPersona(iniciales: string): void {
  const contexto = contextoActual()
  if (contexto) contexto.persona = iniciales
}

/** Anota en la acción que está corriendo por qué se rechaza: `sin-sesion` o `sin-permiso` (el primero que llega). */
export function marcarMotivo(motivo: "sin-sesion" | "sin-permiso"): void {
  const contexto = contextoActual()
  if (contexto && !contexto.motivo) contexto.motivo = motivo
}

/**
 * Un error que no se esperaba (la base no respondió, una excepción), en lugar del console.error del `catch`. Dentro de
 * una acción, lo guarda (el primero; cuenta los demás) y lo escribe el envoltorio en la línea de la acción, con
 * `resultado: "error"`: una sola línea por falla. Fuera de una, escribe su propia línea `error`. El mensaje va sin
 * datos ("No se pudo guardar el contacto."); los identificadores, en `datos` (un id, una sigla, unas iniciales; nunca un
 * texto, una fecha elegida, un mail ni un secreto), y del error solo el mensaje, el código y la restricción.
 */
export function fallo(mensaje: string, error?: unknown, datos?: DatosDelRegistro): void {
  try {
    const contexto = contextoActual()
    const seguros = datosSeguros(datos)
    const sinDatos = error === undefined ? undefined : errorSinDatos(error)
    if (!contexto) {
      registrar("error", mensaje, { ...seguros, ...sinDatos })
      return
    }
    contexto.fallos += 1
    if (contexto.fallo) return
    contexto.fallo = { mensaje, ...(sinDatos ? { error: sinDatos } : {}) }
    contexto.datos = { ...contexto.datos, ...seguros }
  } catch {
    // Nunca tira: un fallo al anotar no cambia lo que hace quien lo llama.
  }
}
