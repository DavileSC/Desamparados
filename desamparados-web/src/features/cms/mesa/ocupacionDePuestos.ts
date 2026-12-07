import { createContext } from 'react'

/**
 * Cuántos hay apuntados en cada puesto de la salida que tiene abierta la
 * mesa, de lo recogido y de lo pedido. Va por contexto para no pasarlo por
 * cada zona: lo da la página con el listado y lo lee el campo de puesto. Sin
 * él (el listado aún no ha llegado), el campo no dice nada del cupo.
 */
export const OcupacionDePuestos = createContext<Record<string, number> | null>(null)
