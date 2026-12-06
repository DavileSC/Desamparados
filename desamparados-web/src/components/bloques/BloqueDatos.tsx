import { useContext } from 'react'
import { Box, Typography } from '@mui/material'
import { PAPEL, SERIF } from '../../features/inicio/estilos'
import { limpiarHtml } from '../../lib/limpiarHtml'
import { anchoMaximo, valorDe } from './presentacion'
import { COLORES_DE_MUESTRA, etiquetaDorada } from './datos'
import { BajoElTextoContext } from './bajoElTexto'
import type { BloqueDatos as Datos } from '../../lib/api/contenido'
import { MARCA, alfa } from '../../theme/marca'

/**
 * Pares de etiqueta y valor: el horario de los cultos, los datos de la
 * parroquia, las medidas de un enser. En lista (la de siempre), en cuadrícula
 * (cada par en su recuadro, el valor en grande), en tabla con filas marcadas,
 * en ficha, y, desde Patrimonio, en franja, horas, muestras y papel.
 *
 * Va siempre en una lista de definiciones (`<dl>`) y no en una tabla ni en dos
 * columnas de `<div>`: es exactamente lo que es —un término y lo que vale—, y
 * así un lector de pantalla anuncia cada valor junto al nombre al que
 * pertenece en vez de leer dos listas sueltas.
 *
 * Un valor vacío es legítimo: el servidor solo exige la etiqueta, con el mismo
 * criterio que `instalacion/datos-entidad.json` —lo que el Grupo Parroquial aún no
 * ha confirmado se deja en blanco antes que inventarlo—.
 */
export default function BloqueDatos({ bloque }: { bloque: Datos }) {
  const disposicion = valorDe(bloque, 'disposicion')

  if (disposicion === 'ficha') return <Ficha bloque={bloque} />
  if (disposicion === 'franja') return <Franja bloque={bloque} />
  if (disposicion === 'horas') return <Horas bloque={bloque} />
  if (disposicion === 'muestras') return <Muestras bloque={bloque} />
  if (disposicion === 'papel') return <Papel bloque={bloque} />

  if (disposicion === 'cuadricula') {
    return (
      <Box component="dl" sx={{
        maxWidth: anchoMaximo(bloque, '1100px'), mx: 'auto', my: 0,
        display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2,
      }}>
        {bloque.lineas.map((linea, indice) => (
          <Box key={`${linea.etiqueta}-${indice}`} sx={{ p: 3, borderRadius: '8px', border: '1px solid', borderColor: 'divider' }}>
            <Typography component="dt" sx={{ fontSize: 12, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
              {linea.etiqueta}
            </Typography>
            <Typography component="dd" sx={{ m: 0, color: 'text.primary', fontSize: '1.15rem', fontWeight: 600, lineHeight: 1.4 }}>
              {linea.valor}
            </Typography>
          </Box>
        ))}
      </Box>
    )
  }

  const tabla = disposicion === 'tabla'
  return (
    <Box
      component="dl"
      sx={{
        maxWidth: anchoMaximo(bloque, '850px'), mx: 'auto', my: 0,
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) minmax(0, 2fr)' },
        columnGap: tabla ? 0 : 3,
        ...(tabla && { border: '1px solid', borderColor: 'divider', borderRadius: '8px', overflow: 'hidden' }),
      }}
    >
      {bloque.lineas.map((linea, indice) => (
        <Box
          key={`${linea.etiqueta}-${indice}`}
          sx={{
            display: 'contents',
            // El borde va en las celdas, no aquí: `display: contents` saca a
            // este Box de la rejilla y con él cualquier estilo propio.
            '& > *': {
              py: 1.5,
              px: tabla ? 2.5 : 0,
              borderTop: indice === 0 ? 0 : 1,
              borderColor: tabla ? 'divider' : 'rgba(204, 196, 201, 0.1)',
              backgroundColor: tabla && indice % 2 === 1 ? 'action.hover' : 'transparent',
            },
            // En el móvil el valor va debajo de su concepto: sin raya entre los
            // dos (parecerían dos filas) y pegado a él.
            '& > dd': { borderTop: { xs: 0, sm: indice === 0 ? 0 : 1 }, pt: { xs: 0, sm: 1.5 } },
          }}
        >
          <Typography component="dt" variant="body2" sx={{ color: 'text.primary', fontWeight: 600 }}>
            {linea.etiqueta}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ color: 'text.secondary', m: 0, lineHeight: 1.7 }}>
            {linea.valor}
          </Typography>
        </Box>
      ))}
    </Box>
  )
}

/**
 * La ficha (Sagrada titular, 27-11-2026): el título a la izquierda y los
 * datos a la derecha en dos columnas, separados por filetes finos; el valor en
 * grande, con la letra de los títulos, y su aclaración (`nota`) debajo en
 * pequeño. Para unos pocos datos que merecen leerse uno a uno: autor,
 * bendición, material. Pinta su propio título, al lado y no encima.
 */
function Ficha({ bloque }: { bloque: Datos }) {
  return (
    <Box sx={{
      maxWidth: anchoMaximo(bloque, '1200px'), mx: 'auto',
      display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 4fr) minmax(0, 7fr)' }, gap: { xs: 3, md: 9 }, alignItems: 'start',
    }}>
      {bloque.titulo && (
        <Typography variant="h2" component="h2" sx={{ fontSize: { xs: '32px', md: '48px' }, m: 0 }}>{bloque.titulo}</Typography>
      )}
      <Box component="dl" sx={{
        m: 0, gridColumn: bloque.titulo ? undefined : '1 / -1',
        display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 4,
        borderTop: '1px solid', borderColor: 'divider',
      }}>
        {bloque.lineas.map((linea, indice) => (
          // Cada par en su caja, con un filete debajo: en dos columnas las
          // filas quedan alineadas sin sangrar la segunda.
          <Box key={`${linea.etiqueta}-${indice}`} sx={{ py: { xs: 2.25, md: 3 }, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography component="dt" sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
              {linea.etiqueta}
            </Typography>
            <Typography component="dd" sx={{ m: 0, fontFamily: SERIF, fontWeight: 600, fontSize: { xs: 22, md: 26 }, lineHeight: 1.2, color: 'text.primary' }}>
              {linea.valor}
              {linea.nota && (
                <Box component="span" sx={{ display: 'block', fontFamily: (t) => t.typography.fontFamily, fontWeight: 400, fontSize: 14, lineHeight: 1.5, color: 'text.secondary', mt: 0.75 }}>
                  {linea.nota}
                </Box>
              )}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}

/** El filete fino de la franja y de las horas: el mismo gris que separa las partes plegables. */
const FILETE = '1px solid rgba(204, 196, 201, 0.2)'

/**
 * La franja (Patrimonio, 06-12-2026): la ficha del trono en una sola fila de
 * celdas entre filetes, la etiqueta en oro y el valor debajo. Una línea con
 * aclaración pinta el valor como cifra grande y la aclaración debajo
 * («120» y «mujeres y hombres de trono»): es la forma de que un número
 * destaque sin que la web adivine qué parte del texto es número.
 *
 * Hasta cuatro celdas por fila en el ordenador; más, pasan a la fila de
 * abajo. En el móvil, de dos en dos.
 */
function Franja({ bloque }: { bloque: Datos }) {
  const columnas = Math.min(bloque.lineas.length, 4)
  return (
    <Box component="dl" sx={{
      maxWidth: anchoMaximo(bloque, '1200px'), mx: 'auto', my: 0,
      display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${columnas}, minmax(0, 1fr))` },
      borderTop: FILETE, borderBottom: FILETE,
    }}>
      {bloque.lineas.map((linea, indice) => (
        <Box key={`${linea.etiqueta}-${indice}`} sx={{
          py: 3, px: { xs: 2, md: 3 },
          // El filete de la izquierda separa celdas, no abre la fila: la primera
          // de cada fila va pegada al borde, sin raya delante.
          borderLeft: { xs: indice % 2 === 0 ? 0 : FILETE, md: indice % columnas === 0 ? 0 : FILETE },
          pl: { xs: indice % 2 === 0 ? 0 : 2, md: indice % columnas === 0 ? 0 : 3 },
          borderTop: { xs: indice >= 2 ? FILETE : 0, md: indice >= columnas ? FILETE : 0 },
        }}>
          <Typography component="dt" sx={etiquetaDorada}>{linea.etiqueta}</Typography>
          <Typography component="dd" sx={{ m: 0, mt: 1.25, fontSize: 14.5, lineHeight: 1.5, color: 'text.primary' }}>
            {linea.nota
              ? <>
                  <Box component="span" sx={{ display: 'block', fontFamily: SERIF, fontWeight: 200, fontSize: { xs: 30, md: 36 }, lineHeight: 1, mb: 0.5 }}>{linea.valor}</Box>
                  {linea.nota}
                </>
              : linea.valor}
          </Typography>
        </Box>
      ))}
    </Box>
  )
}

/**
 * Las horas (el cortejo): cada una en grande y fina, con su etiqueta en oro
 * encima y, si la tiene, su aclaración debajo («Santa María Goretti»). Para
 * dos o tres horas que se buscan de un vistazo: la salida y el encierro.
 */
function Horas({ bloque }: { bloque: Datos }) {
  return (
    <Box component="dl" sx={{
      maxWidth: anchoMaximo(bloque, '1200px'), mx: 'auto', my: 0,
      display: 'flex', flexWrap: 'wrap', columnGap: { xs: 4, md: 6 }, rowGap: 3,
    }}>
      {bloque.lineas.map((linea, indice) => (
        <Box key={`${linea.etiqueta}-${indice}`}>
          <Typography component="dt" sx={{ ...etiquetaDorada, fontSize: 12, letterSpacing: '0.3em' }}>{linea.etiqueta}</Typography>
          <Typography component="dd" sx={{ m: 0, mt: 0.75 }}>
            <Box component="span" sx={{ display: 'block', fontFamily: SERIF, fontWeight: 200, fontSize: { xs: 36, md: 44 }, lineHeight: 1, color: 'text.primary', fontVariantNumeric: 'tabular-nums' }}>
              {linea.valor}
            </Box>
            {linea.nota && (
              <Box component="span" sx={{ display: 'block', mt: 0.75, fontSize: 13, color: 'text.secondary' }}>{linea.nota}</Box>
            )}
          </Typography>
        </Box>
      ))}
    </Box>
  )
}

/**
 * Las muestras (el hábito): cada prenda con un círculo de su color, su nombre
 * pequeño y de qué es. El color es lo primero que se busca de un hábito, y
 * dicho con palabras («sarga negra») no se ve. Una línea sin color lleva el
 * hueco vacío, para que los nombres sigan en columna.
 *
 * El círculo lleva siempre su filete: el negro sobre el fondo de la web y el
 * marfil sobre el papel se perderían sin él.
 */
function Muestras({ bloque }: { bloque: Datos }) {
  return (
    <Box component="dl" sx={{
      maxWidth: anchoMaximo(bloque, '1200px'), mx: 'auto', my: 0,
      display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: `repeat(${Math.min(bloque.lineas.length, 3)}, minmax(0, 1fr))` }, gap: 3,
    }}>
      {bloque.lineas.map((linea, indice) => (
        <Box key={`${linea.etiqueta}-${indice}`} sx={{ display: 'flex', gap: 1.75, alignItems: 'flex-start' }}>
          <Box aria-hidden sx={{
            flex: 'none', width: 28, height: 28, borderRadius: '50%',
            backgroundColor: linea.color ? COLORES_DE_MUESTRA[linea.color] : 'transparent',
            border: '1px solid rgba(204, 196, 201, 0.4)',
          }} />
          <Box>
            <Typography component="dt" sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.4 }}>{linea.etiqueta}</Typography>
            <Typography component="dd" sx={{ m: 0, fontSize: 15, lineHeight: 1.5, color: 'text.primary' }}>{linea.valor}</Typography>
          </Box>
        </Box>
      ))}
    </Box>
  )
}

/** La tinta del papel: casi negra, tirando a la marca, como la del calendario de pared. */
const TINTA_PAPEL = '#2a1418'

/**
 * El papel (la orden de salida, 06-12-2026): la lista en una hoja crema, como
 * un programa de mano, con puntos guía entre cada concepto y su valor. Encima,
 * el antetítulo en versalitas («Sábado de Pasión») y el título del bloque.
 *
 * Si lleva texto (`html`), va a su izquierda y la hoja a la derecha: es un
 * bloque combinado, como la foto con texto, porque la web no anida columnas.
 * En el móvil, el texto primero y la hoja debajo.
 *
 * La hoja es papel claro sobre la página oscura: pinta su título dentro y con
 * su tinta, no con la del tema.
 */
function Papel({ bloque }: { bloque: Datos }) {
  const html = bloque.html?.trim() ? limpiarHtml(bloque.html) : ''
  // Las muestras que le siguen, si las hay: van bajo el texto (ver `subeBajoElTexto`).
  const bajoElTexto = useContext(BajoElTextoContext)
  const hoja = (
    <Box sx={{ backgroundColor: PAPEL, color: TINTA_PAPEL, borderRadius: '4px', px: { xs: 3, md: 5 }, py: { xs: 4, md: 5.5 } }}>
      {(bloque.antetitulo || bloque.titulo) && (
        <Box sx={{ textAlign: 'center', mb: 3.5 }}>
          {bloque.antetitulo && (
            <Typography component="p" sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.34em', textTransform: 'uppercase', color: MARCA.principal, m: 0 }}>
              {bloque.antetitulo}
            </Typography>
          )}
          {bloque.titulo && (
            <Typography component="h3" sx={{ fontFamily: SERIF, fontWeight: 300, fontSize: { xs: 22, md: 26 }, lineHeight: 1.2, color: TINTA_PAPEL, m: 0, mt: bloque.antetitulo ? 1.25 : 0 }}>
              {bloque.titulo}
            </Typography>
          )}
        </Box>
      )}
      <Box component="dl" sx={{ m: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {bloque.lineas.map((linea, indice) => (
          <Box key={`${linea.etiqueta}-${indice}`} sx={{ display: 'flex', alignItems: 'baseline', gap: 1, fontSize: 15.5, lineHeight: 1.45 }}>
            <Typography component="dt" sx={{ font: 'inherit', color: 'inherit' }}>{linea.etiqueta}</Typography>
            {/* Los puntos guía solo llevan la vista hasta el valor: sin valor, sobran. */}
            {linea.valor && (
              <>
                <Box aria-hidden sx={{ flex: 1, minWidth: 16, borderBottom: `1px dotted ${alfa(TINTA_PAPEL, 0.45)}`, transform: 'translateY(-4px)' }} />
                <Typography component="dd" sx={{ font: 'inherit', m: 0, color: MARCA.principal, textAlign: 'right' }}>{linea.valor}</Typography>
              </>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  )

  if (!html) return <Box sx={{ maxWidth: anchoMaximo(bloque, '520px'), mx: 'auto' }}>{hoja}</Box>

  return (
    <Box sx={{
      maxWidth: anchoMaximo(bloque, '1200px'), mx: 'auto',
      display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 460px)' }, gap: { xs: 5, md: 9 }, alignItems: 'start',
    }}>
      <Box>
        <Box
          sx={{
            color: 'text.secondary', fontSize: 16, lineHeight: 1.75,
            '& p': { m: 0, mb: 2 }, '& > :last-child': { mb: 0 },
            '& h2, & h3': { color: 'text.primary', mt: 0, mb: 2 },
            '& a': { color: 'secondary.main', textDecoration: 'underline', textDecorationThickness: '1px', textUnderlineOffset: '0.2em' },
            '& a:hover': { textDecorationThickness: '2px' },
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {bajoElTexto && <Box sx={{ mt: { xs: 5, md: 5.5 } }}>{bajoElTexto}</Box>}
      </Box>
      {hoja}
    </Box>
  )
}
