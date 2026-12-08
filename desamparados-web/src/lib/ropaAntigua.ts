/**
 * La ropa del año pasado tal como vino en la importación del censo: talla, nº
 * de túnica y nº de capirote o faraona, con la numeración vieja. Solo se lee;
 * la nueva es lo que se edita. Null si no hay nada que enseñar.
 */
export function lineaDelAnioPasado(f: { tallaAntigua?: string | null; tunicaAntigua?: string | null; tocadoAntiguo?: string | null }): string | null {
  const partes = [
    f.tallaAntigua && `talla ${f.tallaAntigua}`,
    f.tunicaAntigua && `túnica ${f.tunicaAntigua}`,
    f.tocadoAntiguo && `capirote o faraona ${f.tocadoAntiguo}`,
  ].filter(Boolean)
  return partes.length > 0 ? `Del año pasado: ${partes.join(' · ')}` : null
}
