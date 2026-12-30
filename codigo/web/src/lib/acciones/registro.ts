// La línea de cada server action (logs-de-las-acciones, decisiones 2 y 4): toda acción de web/src/acciones/ se exporta
// envuelta,
//
//   export const cambiarTarea = registrada("cambiarTarea", async (id: string, cambios: CambiosTarea) => {
//     // el cuerpo de siempre
//   })
//
// y al terminar deja una línea con `accion`, `persona` (si leyó la sesión), `ms`, `resultado` (ok, rechazada o error)
// y `motivo`. **Una acción nueva sin envoltorio no deja línea**: no exportar con `export async function` en acciones/.
// El nombre va escrito porque se pierde al empaquetar y es lo que se busca en Railway (`@accion:cambiarTarea`).
//
// No cambia la firma ni lo que devuelve la acción. Un redirect() o un notFound() de Next se vuelven a tirar tal cual;
// otro error se vuelve a tirar como un Error con solo el mensaje sin datos (errorSinDatos), así lo que Next escribe
// por su cuenta tampoco lleva la consulta. Una acción llamada desde otra no escribe otra línea: corre en el contexto
// de la de afuera. Nunca mira los argumentos ni los datos que devuelve (lib/logs.ts, resultadoDeLaAccion).

import { unstable_rethrow } from "next/navigation"

import { errorSinDatos, registrar, resultadoDeLaAccion, type ContextoDeLaAccion, type SalidaDeLaAccion } from "@/lib/logs"

import { contextoActual, contextoNuevo, correrEnContexto } from "./contexto"

export { fallo } from "./contexto"

/** Si es un error interno de Next (redirect(), notFound(), …), que hay que volver a tirar tal cual. */
function esInternoDeNext(error: unknown): boolean {
  try {
    unstable_rethrow(error)
    return false
  } catch {
    return true
  }
}

/** Escribe la línea de la acción. Nunca tira. */
function escribirLinea(nombre: string, inicio: number, contexto: ContextoDeLaAccion, salida: SalidaDeLaAccion): void {
  try {
    contexto.terminada = true
    const linea = resultadoDeLaAccion(salida, contexto)
    registrar(linea.nivel, linea.mensaje, {
      ...contexto.datos,
      accion: nombre,
      // La persona de la sesión, si la acción la leyó; sin ella, no se borra una `persona` de los datos de un fallo.
      ...(contexto.persona ? { persona: contexto.persona } : {}),
      ms: Math.round(performance.now() - inicio),
      resultado: linea.resultado,
      motivo: linea.motivo,
      campos: linea.campos,
      ...(contexto.fallos > 1 ? { fallos: contexto.fallos } : {}),
      ...linea.error,
    })
  } catch {
    // Nada: la acción sigue igual.
  }
}

/** Envuelve una server action para que deje su línea en el registro del servidor. */
export function registrada<A extends unknown[], R>(nombre: string, accion: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A): Promise<R> => {
    if (contextoActual()) return accion(...args)
    const contexto = contextoNuevo()
    const inicio = performance.now()
    return correrEnContexto(contexto, async () => {
      let valor: R
      try {
        valor = await accion(...args)
      } catch (error) {
        const interno = esInternoDeNext(error)
        escribirLinea(nombre, inicio, contexto, { tipo: "tiro", interno, error })
        if (interno) throw error
        throw new Error(errorSinDatos(error).error)
      }
      escribirLinea(nombre, inicio, contexto, { tipo: "devolvio", valor })
      return valor
    })
  }
}
