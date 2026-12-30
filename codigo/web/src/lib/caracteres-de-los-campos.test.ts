import { describe, expect, it } from "vitest"

import { entraTalCual, filtrarTexto } from "./caracteres-de-los-campos"

describe("filtrarTexto", () => {
  it("saca lo que no va y recorta los extremos al pegar", () => {
    expect(filtrarTexto("cuit", "CUIT: 30-12345678-9", { recortar: true })).toEqual({ texto: "30-12345678-9", descarto: true })
  })

  it("los espacios de los extremos no cuentan como descarte", () => {
    expect(filtrarTexto("entero", " 18 ", { recortar: true })).toEqual({ texto: "18", descarto: false })
  })

  it("sin recortar, un espacio en un entero se descarta", () => {
    expect(filtrarTexto("entero", "1 8")).toEqual({ texto: "18", descarto: true })
  })

  it("la sigla pasa a mayúsculas y no acepta la eñe", () => {
    expect(filtrarTexto("sigla", "agÑo2")).toEqual({ texto: "AGO2", descarto: true })
    expect(filtrarTexto("sigla", "agro2")).toEqual({ texto: "AGRO2", descarto: false })
  })

  it("las iniciales aceptan la eñe y las tildes, en mayúsculas", () => {
    expect(filtrarTexto("iniciales", "mñá")).toEqual({ texto: "MÑÁ", descarto: false })
    expect(filtrarTexto("iniciales", "m1")).toEqual({ texto: "M", descarto: true })
  })

  it("el código de la app acepta números y espacios", () => {
    expect(filtrarTexto("codigo", "123 456", { recortar: true })).toEqual({ texto: "123 456", descarto: false })
    expect(filtrarTexto("codigo", "12a")).toEqual({ texto: "12", descarto: true })
  })

  it("el número de teléfono deja los separadores y saca las letras", () => {
    expect(filtrarTexto("numero-de-telefono", "Tel: 4567-8900", { recortar: true })).toEqual({ texto: "4567-8900", descarto: true })
    expect(filtrarTexto("codigo-de-area", "(0381)")).toEqual({ texto: "(0381)", descarto: false })
  })

  it("el importe acepta el signo, los puntos y la coma, no las letras ni el menos", () => {
    expect(filtrarTexto("importe", "$ 1.234.567,89")).toEqual({ texto: "$ 1.234.567,89", descarto: false })
    expect(filtrarTexto("importe", "mil")).toEqual({ texto: "", descarto: true })
    expect(filtrarTexto("importe", "-5")).toEqual({ texto: "5", descarto: true })
  })

  it("las horas aceptan coma y punto", () => {
    expect(filtrarTexto("horas", "1,5")).toEqual({ texto: "1,5", descarto: false })
    expect(filtrarTexto("horas", "1h")).toEqual({ texto: "1", descarto: true })
  })

  it("vacío da vacío sin descarte", () => {
    expect(filtrarTexto("entero", "", { recortar: true })).toEqual({ texto: "", descarto: false })
  })
})

describe("entraTalCual", () => {
  it("dice si el texto entra sin cambios", () => {
    expect(entraTalCual("entero", "12")).toBe(true)
    expect(entraTalCual("entero", "1a")).toBe(false)
    expect(entraTalCual("sigla", "a")).toBe(false)
    expect(entraTalCual("sigla", "A")).toBe(true)
  })
})
