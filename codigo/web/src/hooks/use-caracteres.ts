"use client"

import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"

import { avisoDelCampo, entraTalCual, filtrarTexto, type TipoDeCampo } from "@/lib/caracteres-de-los-campos"

// ---------------------------------------------------------------------------
// El anunciador de los avisos (caracteres-de-cada-campo). Una sola región viva para
// todo el portal: AnunciadorDeAvisos (components/formularios/aviso-de-caracteres.tsx),
// montado una vez en los layouts de (app), del backoffice y de (acceso). Es un almacén
// del módulo con useSyncExternalStore, como use-permisos-de-la-sesion.ts. Para repetir
// el mismo texto, vacía la región y la vuelve a llenar en el cuadro siguiente.

let anuncio = ""
let pendiente: number | null = null
const oyentes = new Set<() => void>()

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

function publicar(texto: string) {
  anuncio = texto
  for (const oyente of oyentes) oyente()
}

/** Anuncia `texto` al lector de pantalla, sin mover el foco. */
export function anunciarAviso(texto: string) {
  if (pendiente !== null) cancelAnimationFrame(pendiente)
  publicar("")
  pendiente = requestAnimationFrame(() => {
    pendiente = null
    publicar(texto)
  })
}

/** El texto de la región viva de los avisos. */
export function useAnuncioDeAvisos(): string {
  return useSyncExternalStore(
    suscribir,
    () => anuncio,
    () => ""
  )
}

// ---------------------------------------------------------------------------

type Opciones = {
  /**
   * Antes de filtrar lo pegado: si devuelve true, ya se ocupó del texto (el reparto de un
   * teléfono completo en sus controles) y el filtro no hace nada más.
   */
  antesDePegar?: (texto: string) => boolean
}

/** Lo que queda libre hasta el maxLength del campo, reemplazando lo seleccionado. */
function lugarLibre(campo: HTMLInputElement): number {
  if (campo.maxLength < 0) return Infinity
  const seleccion = (campo.selectionEnd ?? 0) - (campo.selectionStart ?? 0)
  return Math.max(0, campo.maxLength - (campo.value.length - seleccion))
}

/** El setter del valor del prototipo: no pasa por el seguimiento de React, así el onChange ve el cambio. */
const ponerValor = (campo: HTMLInputElement, valor: string) =>
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(campo, valor)

/**
 * Inserta `texto` donde está el cursor, reemplazando lo seleccionado. Con
 * execCommand("insertText"), así Ctrl+Z lo deshace; si no anda, con setRangeText y un
 * evento input (se pierde el deshacer de eso, pero el texto queda bien).
 */
function insertar(campo: HTMLInputElement, texto: string) {
  if (texto === "") return
  if (document.activeElement !== campo) campo.focus()
  const insertado = typeof document.execCommand === "function" && document.execCommand("insertText", false, texto)
  if (insertado) return
  reemplazarSeleccion(campo, texto)
}

/** Reemplaza lo seleccionado con setRangeText y avisa con un evento input (React lo toma como un cambio). */
function reemplazarSeleccion(campo: HTMLInputElement, texto: string) {
  if (texto === "") return
  campo.setRangeText(texto, campo.selectionStart ?? campo.value.length, campo.selectionEnd ?? campo.value.length, "end")
  campo.dispatchEvent(new Event("input", { bubbles: true }))
}

/**
 * Aplica a un `<input>` los caracteres de su tipo (TIPOS_DE_CAMPO): lo que no corresponde
 * no se escribe, ni al tipear, ni al pegar, ni al arrastrar, y `aviso` dice qué lleva el
 * campo hasta que se escribe algo que sí entra, se borra o el foco sale. Devuelve un
 * callback ref, `conectar`, para el `<input>` (agrega listeners nativos: anda igual en un campo
 * controlado y en uno que no lo es) y el `aviso`, que el campo dibuja con
 * AvisoDeCaracteres (debajo) o AvisoFlotante (en una celda). El maxLength va en el campo.
 *
 * - `beforeinput` (el nativo: el onBeforeInput de React es otro evento y no trae
 *   inputType): con insertText o insertReplacementText, si trae algo que no va o que pasa a
 *   mayúsculas, lo cancela e inserta lo que sí va.
 * - `paste` y `drop`: lo pegado sin lo que no va ni los espacios de los extremos, hasta el
 *   maxLength.
 * - `input` (la red: el teclado de un celular, el autocompletado): si el valor trae algo
 *   que no va, lo limpia y corre el cursor. El listener del elemento corre antes que el
 *   onChange de React (que escucha en la raíz), así el estado nunca lo tiene.
 * - `focusout`: saca el aviso.
 */
export function useCaracteres(tipo: TipoDeCampo, opciones: Opciones = {}) {
  // El aviso y el id del campo que lo mostró: un mismo hook puede ir en varios campos (los de una lista).
  const [aviso, setAviso] = useState<{ texto: string; id: string } | null>(null)
  const tipoActual = useRef(tipo)
  const opcionesActuales = useRef(opciones)
  const avisoActual = useRef<string | null>(null)
  useLayoutEffect(() => {
    tipoActual.current = tipo
    opcionesActuales.current = opciones
  })

  const conectar = useCallback((campo: HTMLInputElement | null) => {
    if (!campo) return
    // Mientras inserta lo filtrado, el beforeinput que dispara execCommand no se vuelve a mirar.
    let insertando = false

    function poner(texto: string) {
      insertando = true
      try {
        insertar(campo!, texto.slice(0, lugarLibre(campo!)))
      } finally {
        insertando = false
      }
    }

    function ponerSinDeshacer(texto: string) {
      insertando = true
      try {
        reemplazarSeleccion(campo!, texto.slice(0, lugarLibre(campo!)))
      } finally {
        insertando = false
      }
    }

    function mostrar() {
      const texto = avisoDelCampo(tipoActual.current)
      // Se anuncia solo al aparecer: otro carácter descartado mientras está a la vista no lo repite.
      if (avisoActual.current === null) anunciarAviso(texto)
      avisoActual.current = texto
      setAviso({ texto, id: campo!.id })
    }

    function sacar() {
      if (avisoActual.current === null) return
      avisoActual.current = null
      setAviso(null)
    }

    function pegar(evento: Event, texto: string) {
      if (opcionesActuales.current.antesDePegar?.(texto)) {
        evento.preventDefault()
        sacar()
        return
      }
      const filtrado = filtrarTexto(tipoActual.current, texto, { recortar: true })
      evento.preventDefault()
      poner(filtrado.texto)
      if (filtrado.descarto) mostrar()
      else sacar()
    }

    function alAntesDeEscribir(evento: Event) {
      if (insertando) return
      const entrada = evento as InputEvent
      if (entrada.inputType.startsWith("delete")) {
        sacar()
        return
      }
      if (entrada.inputType !== "insertText" && entrada.inputType !== "insertReplacementText") return
      const datos = entrada.data
      if (datos === null) return
      if (entraTalCual(tipoActual.current, datos)) {
        sacar()
        return
      }
      const filtrado = filtrarTexto(tipoActual.current, datos)
      evento.preventDefault()
      // Con execCommand dentro del beforeinput, Chrome pierde el texto en un campo controlado: acá va con setRangeText.
      if (filtrado.texto !== "") ponerSinDeshacer(filtrado.texto)
      if (filtrado.descarto) mostrar()
      else sacar()
    }

    function alPegar(evento: ClipboardEvent) {
      const texto = evento.clipboardData?.getData("text/plain") ?? ""
      pegar(evento, texto)
    }

    function alSoltar(evento: DragEvent) {
      const texto = evento.dataTransfer?.getData("text/plain") ?? ""
      // Lo que entra tal cual lo suelta el navegador donde cae; lo demás va filtrado donde está el cursor.
      if (entraTalCual(tipoActual.current, texto.trim()) && texto === texto.trim()) return
      pegar(evento, texto)
    }

    /** `avisar`: después de una composición, React no se enteró del cambio y hace falta un evento input. */
    function limpiar(avisar = false) {
      const valor = campo!.value
      const filtrado = filtrarTexto(tipoActual.current, valor)
      if (filtrado.texto === valor) return
      const cursor = campo!.selectionStart ?? valor.length
      const antes = filtrarTexto(tipoActual.current, valor.slice(0, cursor)).texto.length
      ponerValor(campo!, filtrado.texto)
      if (document.activeElement === campo) campo!.setSelectionRange(antes, antes)
      if (filtrado.descarto) mostrar()
      if (avisar) campo!.dispatchEvent(new Event("input", { bubbles: true }))
    }

    const alTerminarDeComponer = () => limpiar(true)

    function alEscribir(evento: Event) {
      // Mientras compone (un teclado de celular), cambiar el valor rompe la composición: se limpia al terminar.
      if (insertando || (evento as InputEvent).isComposing) return
      limpiar()
    }

    campo.addEventListener("beforeinput", alAntesDeEscribir)
    campo.addEventListener("paste", alPegar)
    campo.addEventListener("drop", alSoltar)
    campo.addEventListener("input", alEscribir)
    campo.addEventListener("compositionend", alTerminarDeComponer)
    campo.addEventListener("focusout", sacar)
    return () => {
      campo.removeEventListener("beforeinput", alAntesDeEscribir)
      campo.removeEventListener("paste", alPegar)
      campo.removeEventListener("drop", alSoltar)
      campo.removeEventListener("input", alEscribir)
      campo.removeEventListener("compositionend", alTerminarDeComponer)
      campo.removeEventListener("focusout", sacar)
    }
  }, [])

  return {
    /** El callback ref del campo: `ref={caracteres.conectar}` (no se llama `ref`: el lint de React lo tomaría por un ref). */
    conectar,
    /** Lo que dice el aviso, o null. */
    aviso: aviso?.texto ?? null,
    /** El aviso, solo si lo mostró el campo con ese id (cuando el mismo hook va en los campos de una lista). */
    avisoDe: (id: string) => (aviso?.id === id ? aviso.texto : null),
  }
}
