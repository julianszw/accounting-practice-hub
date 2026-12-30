// Los caracteres que acepta cada campo con formato del portal y del backoffice
// (caracteres-de-cada-campo, capacidad `caracteres-de-los-campos`). Puro: sin React
// ni `server-only`. Lo aplica a un campo el hook `useCaracteres`
// (hooks/use-caracteres.ts), que filtra lo que se escribe, se pega o se arrastra y
// muestra el aviso de su tipo. No reemplaza a los validadores de cada dato
// (`leerCuit`, `leerHoras`, `leerImporte`, `errorDeLaSigla`…): esos siguen
// controlando el rango y el formato al guardar y en el servidor.

import { ERRORES_DE_TELEFONO } from "@/lib/telefonos"

type DefinicionDeCampo = {
  /** Un carácter que el campo acepta (una RegExp de un carácter). */
  acepta: RegExp
  /** Pasa a mayúsculas mientras se escribe (la Sigla y las Iniciales). */
  mayusculas?: boolean
  /** Lo que dice el aviso cuando se descarta algo: qué lleva el campo. */
  aviso: string
}

const SOLO_NUMEROS = "Este campo lleva solo números."

/**
 * Los tipos de campo, por id. Un formato nuevo se suma acá. Los textos del teléfono
 * son los de `ERRORES_DE_TELEFONO`, así el aviso y el error de antes no se separan.
 */
export const TIPOS_DE_CAMPO = {
  entero: { acepta: /[0-9]/, aviso: SOLO_NUMEROS },
  codigo: { acepta: /[0-9 ]/, aviso: "El código lleva solo números." },
  "codigo-de-respaldo": { acepta: /[A-Za-z0-9 -]/, aviso: "El código de respaldo lleva solo letras, números y un guion." },
  cuit: { acepta: /[0-9 -]/, aviso: "El CUIT lleva solo números y, si hace falta, guiones." },
  cuil: { acepta: /[0-9 -]/, aviso: "El CUIL/CUIT lleva solo números y, si hace falta, guiones." },
  "codigo-de-area": { acepta: /[\d\s.()-]/, aviso: ERRORES_DE_TELEFONO.area },
  "numero-de-telefono": { acepta: /[\d\s.()-]/, aviso: ERRORES_DE_TELEFONO.numero },
  horas: { acepta: /[0-9.,]/, aviso: "Las horas llevan solo números y una coma, como 1,5." },
  // \s también acepta el espacio duro de un importe copiado del portal ("$ 1.234,00").
  importe: { acepta: /[\d.,$\s]/, aviso: "El importe lleva solo números, puntos y una coma, como 1.234.567,89." },
  sigla: { acepta: /[A-Za-z0-9]/, mayusculas: true, aviso: "La sigla lleva solo letras de la A a la Z y números." },
  iniciales: { acepta: /\p{L}/u, mayusculas: true, aviso: "Las iniciales llevan solo letras." },
} as const satisfies Record<string, DefinicionDeCampo>

export type TipoDeCampo = keyof typeof TIPOS_DE_CAMPO

/** El aviso de un tipo de campo. */
export function avisoDelCampo(tipo: TipoDeCampo): string {
  return TIPOS_DE_CAMPO[tipo].aviso
}

/**
 * Lo que entra de `texto` en un campo de `tipo`: sin los caracteres que no acepta y,
 * en la Sigla y las Iniciales, en mayúsculas. `descarto` dice si sacó algún carácter
 * (pasar a mayúsculas no cuenta). Con `recortar` (al pegar o arrastrar), sin los
 * espacios de los extremos, de lo pegado y de lo que queda, que tampoco cuentan.
 */
export function filtrarTexto(tipo: TipoDeCampo, texto: string, opciones: { recortar?: boolean } = {}): { texto: string; descarto: boolean } {
  const definicion: DefinicionDeCampo = TIPOS_DE_CAMPO[tipo]
  const entrada = opciones.recortar ? texto.trim() : texto
  let salida = ""
  let descarto = false
  for (const caracter of entrada) {
    if (definicion.acepta.test(caracter)) salida += caracter
    else descarto = true
  }
  if (definicion.mayusculas) salida = salida.toLocaleUpperCase("es-AR")
  if (opciones.recortar) salida = salida.trim()
  return { texto: salida, descarto }
}

/** Si `texto` entra tal cual en un campo de `tipo` (sin descartar nada ni pasar a mayúsculas). */
export function entraTalCual(tipo: TipoDeCampo, texto: string): boolean {
  const filtrado = filtrarTexto(tipo, texto)
  return !filtrado.descarto && filtrado.texto === texto
}
