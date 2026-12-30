// Cuándo pasó una tarea a Terminada (terminadas-recientes-en-tareas): tareas.terminada_en, con el check
// `tareas_terminada_en` (estado Terminada si y solo si hay fecha). Toda escritura del estado de una tarea pasa por
// conTerminadaEn, así la fecha la pone el servidor y no depende de cada pantalla.
// - Sin "server-only" ni lib/db/index.ts: sirve en las acciones y en el fixture de las e2e.

import { sql, type SQL } from "drizzle-orm"

import type { CambiosTarea } from "@/lib/tareas/cambios"

import { tareas } from "./esquema"

/**
 * Los cambios a escribir en `tareas` con `terminadaEn` si traen el estado: al pasar a Terminada, la fecha que ya tenía
 * o, si no tenía, ahora (guardar Terminada sobre una Terminada no corre la fecha); con otro estado, null. Sin estado,
 * los devuelve como llegaron.
 */
export function conTerminadaEn<T extends CambiosTarea>(cambios: T): T & { terminadaEn?: Date | SQL<Date> | null } {
  if (cambios.estado === undefined) return cambios
  return { ...cambios, terminadaEn: cambios.estado === "presentada" ? sql<Date>`coalesce(${tareas.terminadaEn}, now())` : null }
}
