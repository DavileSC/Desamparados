import type { Prenda, RecuentoDeTipo } from '../../../lib/api/inventario'

// Mismo orden que `ORDEN_DE_TALLAS` del backend (domain/prendas.ts): las que no
// están en la lista van detrás, por orden alfabético.
const ORDEN_DE_TALLAS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL']
const rango = (talla: string) => { const i = ORDEN_DE_TALLAS.indexOf(talla); return i === -1 ? ORDEN_DE_TALLAS.length : i }

export interface TallaConCuenta { talla: string; total: number }

/**
 * Las tallas que existen en el tipo que se está viendo, con cuántas prendas hay
 * de cada una; sin tipo (el móvil con «Todos»), las de todos sumadas.
 */
export function tallasDelTipo(recuento: RecuentoDeTipo[] | null, tipo: Prenda['tipo'] | ''): TallaConCuenta[] {
  const suma = new Map<string, number>()
  for (const r of recuento ?? []) {
    if (tipo && r.tipo !== tipo) continue
    for (const t of r.tallas ?? []) suma.set(t.talla, (suma.get(t.talla) ?? 0) + t.total)
  }
  return [...suma.entries()]
    .map(([talla, total]) => ({ talla, total }))
    .sort((a, b) => rango(a.talla) - rango(b.talla) || a.talla.localeCompare(b.talla))
}

/** La URL guarda las tallas separadas por comas: «L,XL». */
export const tallasDeLaUrl = (valor: string) => valor.split(',').map((t) => t.trim()).filter(Boolean)
