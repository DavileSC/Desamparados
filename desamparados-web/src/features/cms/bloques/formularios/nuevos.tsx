/**
 * Los formularios de los bloques que llegaron con las opciones de
 * presentación: foto con texto, cita, vídeo, botones, preguntas, descargas,
 * mapa, cuenta atrás y espacio. Aquí va solo el contenido; cómo se ven se
 * elige en la pestaña «Presentación».
 */
import { useId, useState } from 'react'
import { Alert, Box, Button, FormControlLabel, MenuItem, Slider, Stack, Switch, TextField, Typography } from '@mui/material'
import { valorDe } from '../../../../components/bloques/presentacion'
import FotoAcercada from '../../../../components/bloques/FotoAcercada'
import topes from '../../../../../../shared/topes-contenido.json'
import EditorTexto from '../../EditorTexto'
import CampoImagen from '../../CampoImagen'
import CampoPdf from '../../CampoPdf'
import EncuadreDeFoto from '../../EncuadreDeFoto'
import { ENCUADRE_CENTRADO } from '../../../../lib/encuadre'
import CampoTexto from '../../contenido/CampoTexto'
import CampoEnlace from '../../contenido/CampoEnlace'
import CamposDeMedio from '../../contenido/CamposDeMedio'
import { site } from '../../../../config/site'
import { deLaCorporacion } from '../../../../domain/articulos'
import { instanteEnMadrid } from '../../../../lib/horaDeMadrid'
import ListaEditable from './ListaEditable'
import type { Props } from './comunes'
import type {
  BloqueFotoTexto, BloqueCita, BloqueVideo, BloqueBotones, BloquePreguntas,
  BloqueDescargas, BloqueMapa, BloqueCuentaAtras, BotonDeBloque, BloqueDibujo, NombreDeDibujo, BloqueAnillos, FinDeAnillo,
  BloquePuertas, Puerta, BloquePrograma, BloqueRelacion, BloqueNotasAlMargen, BloqueCalendarioDePared, MesDeCalendario, BloqueConversacion, BloquePliegue, BloqueDetalles, DetalleDeImagen,
} from '../../../../lib/api/contenido'
import { MEGAS_FOTO } from '../../../../lib/api/subida'

export function FormularioFotoTexto({ bloque, onCambio }: Props<BloqueFotoTexto>) {
  return (
    <Stack spacing={2}>
      <CampoImagen valor={bloque.url} onCambio={(url) => onCambio({ url })} etiqueta="Foto" apaisada
        ayuda={`JPG, PNG o WebP de hasta ${MEGAS_FOTO} MB. En el móvil va encima del texto.`} />
      <CampoTexto etiqueta="Descripción de la foto" valor={bloque.alt} onCambio={(alt) => onCambio({ alt })}
        ayuda="Lo que se ve, en una frase. Es lo que oye quien usa un lector de pantalla." maxLength={topes.descripcion} />
      <CampoTexto etiqueta="Pie de foto" valor={bloque.pie} onCambio={(pie) => onCambio({ pie })}
        ayuda="Opcional. Una línea pequeña debajo de la foto." maxLength={topes.etiqueta} />
      <EditorTexto valor={bloque.html} onCambio={(html) => onCambio({ html })} etiqueta="Texto al lado de la foto" />
      <TextField label="Texto del botón" value={bloque.boton} onChange={(e) => onCambio({ boton: e.target.value })} size="small" fullWidth
        helperText="Opcional. Con texto, el botón necesita a dónde llevar."
        slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
      <CampoEnlace etiqueta="Destino del botón" valor={bloque.enlace} opcional onCambio={(enlace) => onCambio({ enlace })}
        ayuda="La página a la que lleva el botón. Vacío si no hay botón." />
    </Stack>
  )
}

export function FormularioCita({ bloque, onCambio }: Props<BloqueCita>) {
  return (
    <Stack spacing={2}>
      <CampoTexto etiqueta="La cita" valor={bloque.texto} onCambio={(texto) => onCambio({ texto })} multilinea
        ayuda="Las palabras que se destacan, sin comillas: el estilo «Clásica» pone una grande delante." maxLength={topes.parrafo} />
      <CampoTexto etiqueta="Quién lo dijo" valor={bloque.autor} onCambio={(autor) => onCambio({ autor })}
        ayuda="Opcional, como «San Pablo de la Cruz»." maxLength={topes.etiqueta} />
      <CampoTexto etiqueta="Dónde" valor={bloque.fuente} onCambio={(fuente) => onCambio({ fuente })}
        ayuda="Opcional, como «Homilía del triduo, 2025»." maxLength={topes.descripcion} />
      {/* Solo la lámina y el retrato pintan la foto: con otro estilo, el campo confundiría. */}
      {(valorDe(bloque, 'estilo') === 'lamina' || valorDe(bloque, 'estilo') === 'retrato') && (
        <>
          <CampoImagen valor={bloque.foto ?? ''} onCambio={(foto) => onCambio({ foto })} etiqueta="Foto de al lado"
            ayuda={valorDe(bloque, 'estilo') === 'lamina'
              ? 'Opcional. Va al lado de la cita, en blanco y negro con un punto de sepia, como una estampa antigua.'
              : 'Opcional. Va al lado de la cita, en color y vertical.'} apaisada={valorDe(bloque, 'estilo') === 'lamina'} />
          {(bloque.foto ?? '') !== '' && (
            <>
              <CampoTexto etiqueta="Descripción de la foto" valor={bloque.fotoAlt ?? ''} onCambio={(fotoAlt) => onCambio({ fotoAlt })}
                ayuda="Lo que se ve, en una frase. Es lo que oye quien usa un lector de pantalla." maxLength={topes.descripcion} />
              <CampoTexto etiqueta="Pie de la foto" valor={bloque.pie ?? ''} onCambio={(pie) => onCambio({ pie })}
                ayuda="Opcional, una línea bajo la foto." maxLength={topes.etiqueta} />
            </>
          )}
        </>
      )}
    </Stack>
  )
}

export function FormularioVideo({ bloque, onCambio }: Props<BloqueVideo>) {
  return (
    <CamposDeMedio
      medio={{ tipo: 'video', url: bloque.url, portada: bloque.portada, alt: bloque.alt, pie: bloque.pie }}
      onCambio={({ url, portada, alt, pie }) => onCambio({
        ...(url !== undefined && { url }), ...(portada !== undefined && { portada }),
        ...(alt !== undefined && { alt }), ...(pie !== undefined && { pie }),
      })}
    />
  )
}

const BOTON_NUEVO = (): BotonDeBloque => ({ texto: '', enlace: '', estilo: 'secundario' })

export function FormularioBotones({ bloque, onCambio }: Props<BloqueBotones>) {
  return (
    <ListaEditable elementos={bloque.botones} onCambio={(botones) => onCambio({ botones })} nuevo={BOTON_NUEVO}
      nombre="Botón" maximo={topes.botonesPorBloque}
      pintar={(boton, cambiar, i) => (
        <>
          <TextField label={`Texto del botón ${i + 1}`} value={boton.texto} onChange={(e) => cambiar({ texto: e.target.value })} size="small" fullWidth
            slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
          <CampoEnlace etiqueta={`Destino del botón ${i + 1}`} valor={boton.enlace} onCambio={(enlace) => cambiar({ enlace })}
            ayuda="La página a la que lleva." />
          <TextField select label="Aspecto" value={boton.estilo} size="small" fullWidth
            onChange={(e) => cambiar({ estilo: e.target.value as BotonDeBloque['estilo'] })}>
            <MenuItem value="principal">Principal (granate)</MenuItem>
            <MenuItem value="secundario">Secundario (velo claro)</MenuItem>
          </TextField>
        </>
      )} />
  )
}

export function FormularioPreguntas({ bloque, onCambio }: Props<BloquePreguntas>) {
  return (
    <ListaEditable elementos={bloque.preguntas} onCambio={(preguntas) => onCambio({ preguntas })}
      nuevo={() => ({ pregunta: '', respuesta: '' })} nombre="Pregunta" maximo={topes.preguntasPorBloque}
      pintar={(item, cambiar, i) => (
        <>
          <TextField label={`Pregunta ${i + 1}`} value={item.pregunta} onChange={(e) => cambiar({ pregunta: e.target.value })} size="small" fullWidth
            slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
          <TextField label="Respuesta" value={item.respuesta} onChange={(e) => cambiar({ respuesta: e.target.value })} size="small" fullWidth multiline minRows={3}
            helperText="Deja una línea en blanco entre párrafos."
            slotProps={{ htmlInput: { maxLength: topes.respuesta } }} />
        </>
      )} />
  )
}

export function FormularioDescargas({ bloque, onCambio }: Props<BloqueDescargas>) {
  return (
    <ListaEditable elementos={bloque.archivos} onCambio={(archivos) => onCambio({ archivos })}
      nuevo={() => ({ titulo: '', descripcion: '', url: '' })} nombre="Documento" maximo={topes.descargasPorBloque}
      pintar={(archivo, cambiar, i) => (
        <>
          <TextField label={`Nombre del documento ${i + 1}`} value={archivo.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} size="small" fullWidth
            helperText={`Como se lee en la web: «Reglas ${deLaCorporacion()}».`}
            slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
          <TextField label="Descripción" value={archivo.descripcion} onChange={(e) => cambiar({ descripcion: e.target.value })} size="small" fullWidth
            helperText="Opcional. Una línea debajo del nombre."
            slotProps={{ htmlInput: { maxLength: topes.descripcion } }} />
          <CampoPdf valor={archivo.url} onCambio={(url) => cambiar({ url })} etiqueta={`PDF del documento ${i + 1}`} apilada />
        </>
      )} />
  )
}

export function FormularioMapa({ bloque, onCambio }: Props<BloqueMapa>) {
  return (
    <Stack spacing={2}>
      <CampoTexto etiqueta="Nombre del lugar" valor={bloque.lugar} onCambio={(lugar) => onCambio({ lugar })}
        ayuda="Opcional, como «Parroquia de San Juan»." maxLength={topes.titulo} />
      <CampoTexto etiqueta="Dirección" valor={bloque.direccion} onCambio={(direccion) => onCambio({ direccion })}
        ayuda="Lo que buscarías en Google Maps: calle, número y ciudad." maxLength={topes.lugar} />
      <CampoTexto etiqueta="Indicaciones" valor={bloque.indicaciones ?? ''} onCambio={(indicaciones) => onCambio({ indicaciones })} multilinea
        ayuda="Opcional. Para orientarse: el barrio, la entrada. Se lucen con «Datos al lado» en Presentación." maxLength={topes.parrafo} />
      <Typography variant="caption" color="text.secondary">
        El mapa no se carga hasta que el visitante acepta las cookies o pulsa «Mostrar el mapa»: Google recibe su IP.
      </Typography>
    </Stack>
  )
}

/** Los dibujos que sabe trazar la web, con el nombre que lee quien edita. */
const DIBUJOS: { valor: NombreDeDibujo; nombre: string }[] = [
  { valor: 'templo', nombre: 'Un templo: estructura triangular en forma de concha' },
  { valor: 'signoPasionista', nombre: 'El signo pasionista' },
]

export function FormularioDibujo({ bloque, onCambio }: Props<BloqueDibujo>) {
  return (
    <Stack spacing={2}>
      <TextField select label="Dibujo" value={bloque.dibujo} size="small" fullWidth
        onChange={(e) => onCambio({ dibujo: e.target.value as NombreDeDibujo })}
        helperText="Se dibuja solo al bajar por la página. El lado se elige en «Presentación».">
        {DIBUJOS.map((d) => <MenuItem key={d.valor} value={d.valor}>{d.nombre}</MenuItem>)}
      </TextField>
      <CampoImagen valor={bloque.foto?.url ?? ''} etiqueta="Ilustración (opcional)" apaisada
        onCambio={(url) => onCambio({ foto: { ...bloque.foto, url, alt: bloque.foto?.alt ?? '' } })}
        ayuda="Si subes una, se ve en lugar del dibujo de líneas. Mejor en PNG o WebP con el fondo transparente." />
      {(bloque.foto?.url ?? '') !== '' && (
        <CampoTexto etiqueta="Descripción de la ilustración" valor={bloque.foto?.alt ?? ''} maxLength={topes.descripcion}
          onCambio={(alt) => onCambio({ foto: { ...bloque.foto, url: bloque.foto?.url ?? '', alt } })}
          ayuda="Lo que se ve, en una frase. Es lo que oye quien usa un lector de pantalla." />
      )}
      {(bloque.foto?.url ?? '') !== '' && (
        // La ley europea de IA pide decir que una imagen está generada: la web lo pone debajo.
        <FormControlLabel label="Generada con inteligencia artificial"
          control={<Switch checked={bloque.foto?.ia ?? false} onChange={(e) => bloque.foto && onCambio({ foto: { ...bloque.foto, ia: e.target.checked } })} />} />
      )}
      <EditorTexto valor={bloque.html} onCambio={(html) => onCambio({ html })} etiqueta="Texto al lado del dibujo" />
    </Stack>
  )
}

/** El color de cada anillo, en el orden en que se dibujan: para que quien edita sepa cuál es cuál. */
const ANILLO = ['oro, arriba', 'rosa, a la izquierda', 'crema, a la derecha']

export function FormularioAnillos({ bloque, onCambio }: Props<BloqueAnillos>) {
  // En foco no hay anillos ni cruce: cada fin es solo una palabra y su texto.
  const foco = valorDe(bloque, 'disposicion') === 'foco'
  const cambiarFin = (indice: number, cambios: Partial<FinDeAnillo>) =>
    onCambio({ fines: bloque.fines.map((f, i) => (i === indice ? { ...f, ...cambios } : f)) as BloqueAnillos['fines'] })
  return (
    <Stack spacing={2}>
      {bloque.fines.map((fin, i) => (
        <Stack key={i} spacing={1.5} sx={{ p: { xs: 1.5, sm: 2 }, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Typography variant="subtitle2">{foco ? `Fin ${i + 1}` : `Anillo ${i + 1} (${ANILLO[i]})`}</Typography>
          <TextField label={`Nombre del fin ${i + 1}`} value={fin.titulo} size="small" fullWidth
            onChange={(e) => cambiarFin(i, { titulo: e.target.value })} slotProps={{ htmlInput: { maxLength: topes.titulo } }}
            helperText={foco ? 'Una sola palabra: en foco se ve muy grande.' : undefined} />
          <TextField label="Texto" value={fin.texto} size="small" fullWidth multiline minRows={2}
            onChange={(e) => cambiarFin(i, { texto: e.target.value })} slotProps={{ htmlInput: { maxLength: topes.textoTarjeta } }} />
          <TextField label="Texto del botón" value={fin.boton} size="small" fullWidth
            onChange={(e) => cambiarFin(i, { boton: e.target.value })}
            helperText="Opcional, como «Ver los cultos». Con texto, necesita a dónde llevar."
            slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
          <CampoEnlace etiqueta={`Destino del botón ${i + 1}`} valor={fin.enlace} opcional
            onCambio={(enlace) => cambiarFin(i, { enlace })} ayuda="La página a la que lleva. Vacío si no hay botón." />
        </Stack>
      ))}
      {!foco && (
        <CampoTexto etiqueta="En el cruce de los tres" valor={bloque.centro} onCambio={(centro) => onCambio({ centro })}
          ayuda={`Una palabra pequeña bajo la cruz, como «${site.nombreCorto}». Opcional.`} maxLength={topes.etiqueta} />
      )}
      <CampoTexto etiqueta={foco ? 'Texto al lado' : 'Texto debajo'} valor={bloque.texto} onCambio={(texto) => onCambio({ texto })} multilinea
        ayuda={foco ? 'Opcional. Va a la izquierda, junto al texto del fin enfocado.' : 'Opcional. Un párrafo bajo los anillos.'} maxLength={topes.parrafo} />
      <Typography variant="caption" color="text.secondary">
        {foco
          ? 'Siempre son tres. El foco pasa solo de uno a otro hasta que alguien pulsa una palabra. En Presentación puedes volver a los anillos.'
          : 'Siempre son tres: uno por anillo. Los colores están pensados para fondo oscuro: elige «Oscuro» en Presentación. También pueden ir «En foco» (Presentación → Disposición).'}
      </Typography>
    </Stack>
  )
}

/** Cómo se ve cada puerta, para que quien edita sepa cuál es cuál. */
const PUERTA = ['la de la izquierda, en oro, con botón de velo crema', 'la de la derecha, en rosa, con botón granate']

export function FormularioPuertas({ bloque, onCambio }: Props<BloquePuertas>) {
  const cambiarPuerta = (indice: number, cambios: Partial<Puerta>) =>
    onCambio({ puertas: bloque.puertas.map((p, i) => (i === indice ? { ...p, ...cambios } : p)) as BloquePuertas['puertas'] })
  return (
    <Stack spacing={2}>
      {bloque.puertas.map((puerta, i) => (
        <Stack key={i} spacing={1.5} sx={{ p: { xs: 1.5, sm: 2 }, border: 1, borderColor: 'divider', borderRadius: 1 }}>
          <Typography variant="subtitle2">Puerta {i + 1} ({PUERTA[i]})</Typography>
          <TextField label="Ceja" value={puerta.ceja} size="small" fullWidth
            onChange={(e) => cambiarPuerta(i, { ceja: e.target.value })} helperText="Opcional. Unas palabras pequeñas encima, como «Si lo necesitas»."
            slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
          <TextField label={`Título de la puerta ${i + 1}`} value={puerta.titulo} size="small" fullWidth
            onChange={(e) => cambiarPuerta(i, { titulo: e.target.value })} slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
          <TextField label="Texto" value={puerta.texto} size="small" fullWidth multiline minRows={2}
            onChange={(e) => cambiarPuerta(i, { texto: e.target.value })} slotProps={{ htmlInput: { maxLength: topes.parrafo } }} />
          <Typography variant="body2" color="text.secondary">Datos a la vista (hasta {topes.datosPorPuerta}). Uno sin valor no sale en la web.</Typography>
          <ListaEditable elementos={puerta.datos} onCambio={(datos) => cambiarPuerta(i, { datos })} minimo={0}
            nuevo={() => ({ etiqueta: '', valor: '', nota: '', copiable: false })} nombre="Dato" maximo={topes.datosPorPuerta}
            pintar={(dato, cambiar, j) => (
              <>
                <TextField label={`Nombre del dato ${j + 1}`} value={dato.etiqueta} size="small" fullWidth
                  onChange={(e) => cambiar({ etiqueta: e.target.value })} helperText="Como «Despacho» o «Donativo»."
                  slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
                <TextField label="Valor" value={dato.valor} size="small" fullWidth
                  onChange={(e) => cambiar({ valor: e.target.value })} helperText="Lo que se lee en grande. Vacío, el dato no sale."
                  slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
                <TextField label="Nota" value={dato.nota} size="small" fullWidth
                  onChange={(e) => cambiar({ nota: e.target.value })} helperText="Opcional. Una línea debajo, como «18:00 – 20:00»."
                  slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
                <FormControlLabel control={<Switch checked={dato.copiable} onChange={(e) => cambiar({ copiable: e.target.checked })} />}
                  label="Con botón para copiarlo (una cuenta, un Bizum)" />
              </>
            )} />
          <TextField label="Texto del botón" value={puerta.boton} size="small" fullWidth
            onChange={(e) => cambiarPuerta(i, { boton: e.target.value })}
            helperText="Opcional, como «Escríbenos». Con texto, necesita a dónde llevar."
            slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
          <CampoEnlace etiqueta={`Destino del botón ${i + 1}`} valor={puerta.enlace} opcional
            onCambio={(enlace) => cambiarPuerta(i, { enlace })} ayuda="La página a la que lleva. Vacío si no hay botón." />
          <FormControlLabel control={<Switch checked={puerta.whatsapp ?? false} onChange={(e) => cambiarPuerta(i, { whatsapp: e.target.checked })} />}
            label="Con botón de WhatsApp al teléfono de Secretaría" />
          <Typography variant="caption" color="text.secondary" sx={{ mt: '0 !important' }}>
            El teléfono es el de «Datos de la corporación»; si no es un móvil, el botón no sale.
          </Typography>
        </Stack>
      ))}
      <Typography variant="caption" color="text.secondary">Siempre son dos, una al lado de la otra; en el móvil, una debajo de la otra.</Typography>
    </Stack>
  )
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

export function FormularioPrograma({ bloque, onCambio }: Props<BloquePrograma>) {
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Un culto por fila, en el orden del año. El mes sirve para que la web marque sola cuál es el próximo y ponga su fecha,
        sacada de la Agenda (del primer culto o salida anunciado en ese mes).
      </Typography>
      <ListaEditable elementos={bloque.filas} onCambio={(filas) => onCambio({ filas })}
        nuevo={() => ({ cuando: '', mes: 0, titulo: '', texto: '', boton: '', enlace: '' })} nombre="Culto" maximo={topes.filasPorPrograma}
        pintar={(fila, cambiar, i) => (
          <>
            <TextField label={`Cuándo (culto ${i + 1})`} value={fila.cuando} onChange={(e) => cambiar({ cuando: e.target.value })} size="small" fullWidth
              helperText="Lo que se lee en grande a la izquierda: «Octubre», «Cuaresma», «Cada mes»."
              slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
            <TextField select label="Mes en que cae" value={fila.mes} onChange={(e) => cambiar({ mes: Number(e.target.value) })} size="small" fullWidth
              helperText="Sin mes fijo, nunca sale como «Próximo».">
              <MenuItem value={0}>Sin mes fijo</MenuItem>
              {MESES.map((mes, m) => <MenuItem key={mes} value={m + 1}>{mes}</MenuItem>)}
            </TextField>
            <TextField label="Culto" value={fila.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} size="small" fullWidth
              slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
            <TextField label="Texto" value={fila.texto} onChange={(e) => cambiar({ texto: e.target.value })} size="small" fullWidth multiline minRows={2}
              helperText="Opcional. Una o dos líneas."
              slotProps={{ htmlInput: { maxLength: topes.parrafo } }} />
            <TextField label="Texto del enlace" value={fila.boton} onChange={(e) => cambiar({ boton: e.target.value })} size="small" fullWidth
              helperText="Opcional, como «La estación de penitencia». Con texto, necesita a dónde llevar."
              slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
            <CampoEnlace etiqueta={`Destino del enlace ${i + 1}`} valor={fila.enlace} opcional
              onCambio={(enlace) => cambiar({ enlace })} ayuda="La página a la que lleva. Vacío si no hay enlace." />
          </>
        )} />
    </Stack>
  )
}

export function FormularioRelacion({ bloque, onCambio }: Props<BloqueRelacion>) {
  return (
    <Stack spacing={2}>
      <CampoTexto etiqueta="Mandato" valor={bloque.mandato} onCambio={(mandato) => onCambio({ mandato })}
        ayuda="Opcional, como «2024 — 2028». Sale junto al título." maxLength={topes.etiqueta} />
      <CampoTexto etiqueta="Nota" valor={bloque.nota} onCambio={(nota) => onCambio({ nota })}
        ayuda="Opcional, al otro lado del título: «Elegida en Cabildo General el 12 de junio de 2024»." maxLength={topes.etiqueta} />
      <ListaEditable elementos={bloque.filas} onCambio={(filas) => onCambio({ filas })}
        nuevo={() => ({ cargo: '', nombre: '', texto: '', enlace: '' })} nombre="Cargo" maximo={topes.filasPorRelacion}
        pintar={(fila, cambiar, i) => (
          <>
            <TextField label={`Cargo ${i + 1}`} value={fila.cargo} onChange={(e) => cambiar({ cargo: e.target.value })} size="small" fullWidth
              helperText="Como «Hermano Mayor» o «Vocalía de Cultos». El primero sale algo más grande."
              slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
            <TextField label="Quién lo ocupa" value={fila.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} size="small" fullWidth
              helperText="Nombre y apellidos. Vacío, sale solo el cargo con su función."
              slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
            <TextField label="Qué hace" value={fila.texto} onChange={(e) => cambiar({ texto: e.target.value })} size="small" fullWidth
              helperText="Una línea. Opcional."
              slotProps={{ htmlInput: { maxLength: topes.descripcion } }} />
            <CampoEnlace etiqueta={`Página del cargo ${i + 1}`} valor={fila.enlace} opcional
              onCambio={(enlace) => cambiar({ enlace })} ayuda="Opcional: la página de la vocalía. Hace de enlace la línea de «Qué hace»." />
          </>
        )} />
    </Stack>
  )
}

export function FormularioCuentaAtras({ bloque, onCambio }: Props<BloqueCuentaAtras>) {
  // La hora de cuando se abre el formulario basta para avisar: no hace falta que corra.
  const [ahora] = useState(() => Date.now())
  const objetivo = instanteEnMadrid(bloque.fecha)
  const pasada = objetivo !== null && objetivo <= ahora
  return (
    <Stack spacing={2}>
      {pasada && (
        <Alert severity="warning">
          Esa fecha ya ha pasado: la web enseña el «Texto al llegar». Pon otra fecha, o una fecha «Hasta el día» en
          Presentación para que el bloque deje de verse solo.
        </Alert>
      )}
      <TextField label="Fecha y hora" type="datetime-local" value={bloque.fecha} onChange={(e) => onCambio({ fecha: e.target.value })}
        size="small" fullWidth helperText="Hora peninsular española (la de Madrid), para quien mire desde donde mire."
        slotProps={{ inputLabel: { shrink: true } }} />
      <CampoTexto etiqueta="Qué llega" valor={bloque.texto} onCambio={(texto) => onCambio({ texto })}
        ayuda="Encima de la cuenta, en pequeño: «Estación de penitencia 2027»." maxLength={topes.etiqueta} />
      <CampoTexto etiqueta="Texto al llegar" valor={bloque.textoFinal} onCambio={(textoFinal) => onCambio({ textoFinal })}
        ayuda="Lo que se lee cuando la cuenta llega a cero, en vez de los ceros." maxLength={topes.descripcion} />
    </Stack>
  )
}

export function FormularioEspacio() {
  return (
    <Alert severity="info" variant="outlined">
      Este bloque no lleva texto: deja aire entre el de encima y el de debajo. Su alto y la línea se eligen en «Presentación».
    </Alert>
  )
}

export function FormularioNotasAlMargen({ bloque, onCambio }: Props<BloqueNotasAlMargen>) {
  return (
    <Stack spacing={2}>
      <EditorTexto valor={bloque.html} onCambio={(html) => onCambio({ html })} etiqueta="Texto" />
      <Typography variant="body2" color="text.secondary">
        Las notas van a la derecha del texto (debajo, en el móvil): un dato que se busca de un vistazo, como un año o unas siglas, y qué es.
      </Typography>
      <ListaEditable elementos={bloque.notas} onCambio={(notas) => onCambio({ notas })}
        nuevo={() => ({ dato: '', texto: '' })} nombre="Nota" maximo={topes.notasPorBloque}
        pintar={(nota, cambiar, i) => (
          <>
            <TextField label={`Dato (nota ${i + 1})`} value={nota.dato} onChange={(e) => cambiar({ dato: e.target.value })} size="small" fullWidth
              helperText="Lo que va en grande: «1972», «C.P.»." slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
            <TextField label="Qué es" value={nota.texto} onChange={(e) => cambiar({ texto: e.target.value })} size="small" fullWidth multiline minRows={2}
              helperText="Opcional. Una frase corta." slotProps={{ htmlInput: { maxLength: topes.descripcion } }} />
          </>
        )} />
    </Stack>
  )
}

const NOMBRES_DE_MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Los doce meses, siempre todos y en su orden: cada uno se rellena o se deja tenue. */
export function FormularioCalendarioDePared({ bloque, onCambio }: Props<BloqueCalendarioDePared>) {
  const cambiar = (i: number, cambio: Partial<MesDeCalendario>) =>
    onCambio({ meses: bloque.meses.map((mes, j) => (j === i ? { ...mes, ...cambio } : mes)) })
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Lo que pasa cada mes. Un mes sin título sale tenue, con su línea si la tiene (en «Dos lados», esa línea hace de título). Los meses grandes, en granate y con foto; en la disposición «Dos lados», el título va en oro y la foto es opcional (sin ella, el mes sale solo con texto).
      </Typography>
      {bloque.meses.map((mes, i) => (
        <Stack key={NOMBRES_DE_MES[i]} spacing={1.5} sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
          <Typography variant="subtitle2" component="h3">{NOMBRES_DE_MES[i]}</Typography>
          <TextField label={`Qué pasa en ${NOMBRES_DE_MES[i].toLowerCase()}`} value={mes.titulo} onChange={(e) => cambiar(i, { titulo: e.target.value })} size="small" fullWidth
            helperText="Opcional, como «Cuaresma»." slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
          <TextField label="Línea de debajo" value={mes.texto} onChange={(e) => cambiar(i, { texto: e.target.value })} size="small" fullWidth
            helperText="Opcional, como «La Virgen sale por el barrio»." slotProps={{ htmlInput: { maxLength: topes.descripcion } }} />
          <TextField select label="Cómo se ve" value={mes.tono} onChange={(e) => cambiar(i, { tono: e.target.value as MesDeCalendario['tono'] })} size="small" fullWidth>
            <MenuItem value="normal">Normal</MenuItem>
            <MenuItem value="destacado">Destacado (granate; en «Dos lados», título en oro)</MenuItem>
            <MenuItem value="crema">Nota, en crema</MenuItem>
          </TextField>
          <CampoImagen valor={mes.foto} onCambio={(foto) => cambiar(i, { foto })} etiqueta={`Foto de ${NOMBRES_DE_MES[i].toLowerCase()}`}
            ayuda="Opcional. En «Pared» ocupa la casilla entera, velada por abajo; en «Dos lados» va al borde de la fila." />
          <CampoTexto etiqueta={`Relato de ${NOMBRES_DE_MES[i].toLowerCase()}`} valor={mes.relato ?? ''} onCambio={(relato) => cambiar(i, { relato })} multilinea
            ayuda="Opcional. Solo sale en «Un mes cada vez», debajo de la línea. Una línea en blanco separa párrafos." maxLength={topes.relato} />
          {mes.foto !== '' && (
            <CampoTexto etiqueta="Descripción de la foto" valor={mes.fotoAlt} onCambio={(fotoAlt) => cambiar(i, { fotoAlt })}
              ayuda="Lo que se ve, en una frase." maxLength={topes.descripcion} />
          )}
        </Stack>
      ))}
    </Stack>
  )
}

/**
 * Los turnos de la conversación: cada uno, una pregunta y su respuesta; la
 * respuesta puede llevar etiquetas cortas, una por línea, y un botón.
 */
export function FormularioConversacion({ bloque, onCambio }: Props<BloqueConversacion>) {
  return (
    <Stack spacing={2}>
      <CampoTexto etiqueta="Quién contesta" valor={bloque.nombre} onCambio={(nombre) => onCambio({ nombre })}
        ayuda="Va encima de cada respuesta, junto al escudo, como «Grupo Joven»." maxLength={topes.etiqueta} />
      <ListaEditable elementos={bloque.turnos} onCambio={(turnos) => onCambio({ turnos })}
        nuevo={() => ({ pregunta: '', respuesta: '', etiquetas: [], boton: '', enlace: '' })} nombre="Pregunta" maximo={topes.turnosPorConversacion}
        pintar={(turno, cambiar, i) => (
          <>
            <TextField label={`Pregunta ${i + 1}`} value={turno.pregunta} onChange={(e) => cambiar({ pregunta: e.target.value })} size="small" fullWidth
              helperText="Como la haría quien llega: «¿Tengo que ser hermano para ir?»." slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
            <TextField label="Respuesta" value={turno.respuesta} onChange={(e) => cambiar({ respuesta: e.target.value })} size="small" fullWidth multiline minRows={2}
              helperText="Corta y cercana. Una línea en blanco separa párrafos." slotProps={{ htmlInput: { maxLength: topes.respuesta } }} />
            <CampoEtiquetas valor={turno.etiquetas} onCambio={(etiquetas) => cambiar({ etiquetas })} />
            <TextField label="Texto del botón" value={turno.boton} onChange={(e) => cambiar({ boton: e.target.value })} size="small" fullWidth
              helperText="Opcional, como «Escríbenos». Con texto, elige también adónde lleva." slotProps={{ htmlInput: { maxLength: topes.etiqueta } }} />
            {turno.boton.trim() !== '' && (
              <CampoEnlace etiqueta="Adónde lleva el botón" valor={turno.enlace} onCambio={(enlace) => cambiar({ enlace })} />
            )}
          </>
        )} />
    </Stack>
  )
}

/**
 * Las etiquetas, una por línea. Se guarda el texto tal cual se escribe para
 * no comerse el salto de línea a medio escribir; al salir del campo se quitan
 * las vacías y los espacios de los lados.
 */
function CampoEtiquetas({ valor, onCambio }: { valor: string[]; onCambio: (etiquetas: string[]) => void }) {
  const [texto, setTexto] = useState(() => valor.join('\n'))
  const limpiar = (t: string) => t.split('\n').map((e) => e.trim()).filter(Boolean).slice(0, topes.etiquetasPorTurno)
  return (
    <TextField label="Etiquetas" value={texto} size="small" fullWidth multiline minRows={2}
      onChange={(e) => { setTexto(e.target.value); onCambio(limpiar(e.target.value)) }}
      onBlur={() => setTexto(limpiar(texto).join('\n'))}
      helperText={`Opcional: una por línea, hasta ${topes.etiquetasPorTurno}. Salen en píldoras bajo la respuesta.`} />
  )
}

/**
 * El pliegue solo lleva su frase: el título es el de todo bloque y lo que se
 * abre son los bloques que van detrás. El ancla, en «Presentación».
 */
export function FormularioPliegue({ bloque, onCambio }: Props<BloquePliegue>) {
  return (
    <Stack spacing={2}>
      <CampoTexto etiqueta="Qué hay dentro" valor={bloque.resumen} onCambio={(resumen) => onCambio({ resumen })}
        ayuda="Opcional, una frase al lado del título: «La pieza mayor»." maxLength={topes.descripcion} />
      <Typography variant="body2" color="text.secondary">
        Se abre con los bloques que van detrás, hasta la siguiente sección plegable o el final de la página. Solo hay una abierta a la vez; la primera, al llegar. Con un ancla en «Presentación», un enlace a ella la abre.
      </Typography>
    </Stack>
  )
}

/** Los recortes de la foto de un detalle: la banda baja del tamaño compacto y el cuadrado del grande. */
const RECORTES_DE_DETALLE = [
  { nombre: 'Compacto', proporcion: '9 / 4', ancho: '100%' },
  { nombre: 'Grande', proporcion: '1', ancho: 120 },
] as const

/** El encuadre de la foto de un detalle, plegado: la mayoría de las fotos no lo necesitan. */
function EncuadreDelDetalle({ detalle, cambiar, unaAUna }: {
  detalle: DetalleDeImagen; cambiar: (cambio: Partial<DetalleDeImagen>) => void; unaAUna: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const idAcercar = useId()
  if (detalle.foto.url === '') return null
  const encuadre = detalle.encuadre ?? ENCUADRE_CENTRADO
  // Mover el punto no puede borrar el zoom que ya tenía.
  const mover = (punto: { x: number; y: number }) => cambiar({ encuadre: { ...detalle.encuadre, ...punto } })
  const acercar = detalle.encuadre?.acercar ?? 100
  return (
    <Stack spacing={1}>
      <Button size="small" color="inherit" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}>
        {abierto ? 'Cerrar el encuadre' : 'Encuadrar la foto'}
      </Button>
      {abierto && (
        <>
          <EncuadreDeFoto foto={detalle.foto.url} valor={encuadre} onCambio={mover}
            recortes={unaAUna ? [] : RECORTES_DE_DETALLE}
            ayuda={unaAUna ? 'Pulsa en la foto el punto que debe quedar en el centro al acercarla. Sin acercar, la foto se ve entera.' : undefined} />
          {unaAUna && (
            <Stack spacing={1.5}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', columnGap: 2, alignItems: 'center' }}>
                <Typography id={idAcercar} variant="body2">Acercar</Typography>
                <Slider size="small" aria-labelledby={idAcercar} value={acercar / 100} min={1} max={3} step={0.1}
                  // Se guarda el entero (140) y no el decimal: 1,4 × 100 en coma flotante no es 140 exacto.
                  onChange={(_, v) => cambiar({ encuadre: { ...encuadre, acercar: Math.round((v as number) * 100) } })}
                  getAriaValueText={(v) => `${v.toLocaleString('es-ES')}×`} />
                <Typography variant="body2" sx={{ minWidth: 40, textAlign: 'right' }}>{`${(acercar / 100).toLocaleString('es-ES')}×`}</Typography>
              </Box>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-end' }}>
                {VISTAS_DEL_AJUAR.map((vista) => (
                  <Box key={vista.nombre} sx={{ width: vista.ancho }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>{vista.nombre}</Typography>
                    <Box sx={{ position: 'relative', aspectRatio: '4 / 5', bgcolor: '#17151a', borderRadius: 0.5, overflow: 'hidden' }}>
                      <Box sx={{ position: 'absolute', inset: 0 }}>
                        <FotoAcercada url={detalle.foto.url} alt="" sizes="160px" x={encuadre.x} y={encuadre.y} acercar={acercar} />
                      </Box>
                    </Box>
                  </Box>
                ))}
              </Box>
            </Stack>
          )}
        </>
      )}
    </Stack>
  )
}

/** El marco del ajuar es 4:5 en escritorio y en el móvil; lo que cambia es el ancho (aquí, a escala). */
const VISTAS_DEL_AJUAR = [
  { nombre: 'Escritorio', ancho: 160 },
  { nombre: 'Móvil', ancho: 110 },
] as const

/** Cada detalle con su foto, obligatoria; el lado lo pone la web, alternando. */
export function FormularioDetalles({ bloque, onCambio }: Props<BloqueDetalles>) {
  const unaAUna = valorDe(bloque, 'tamano') === 'unaAUna'
  return (
    <ListaEditable elementos={bloque.detalles} onCambio={(detalles) => onCambio({ detalles })}
      nuevo={() => ({ titulo: '', texto: '', foto: { url: '', alt: '' } })} nombre="Detalle" maximo={topes.detallesPorBloque}
      pintar={(detalle, cambiar, i) => (
        <>
          <CampoImagen valor={detalle.foto.url} onCambio={(url) => cambiar({ foto: { ...detalle.foto, url } })} etiqueta={`Foto del detalle ${i + 1}`}
            ayuda="Se recorta según el tamaño del bloque: cuadrada en «Grande», apaisada en «Compacto» (elige el punto en «Encuadrar la foto»). La primera va a la izquierda, la segunda a la derecha, y así." />
          <EncuadreDelDetalle detalle={detalle} cambiar={cambiar} unaAUna={unaAUna} />
          <CampoTexto etiqueta="Descripción de la foto" valor={detalle.foto.alt} onCambio={(alt) => cambiar({ foto: { ...detalle.foto, alt } })}
            ayuda="Lo que se ve, en una frase. Es lo que oye quien usa un lector de pantalla." maxLength={topes.descripcion} />
          <TextField label="Título" value={detalle.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} size="small" fullWidth
            helperText="Corto: «El rostro», «La corona»." slotProps={{ htmlInput: { maxLength: topes.titulo } }} />
          <TextField label="Texto" value={detalle.texto} onChange={(e) => cambiar({ texto: e.target.value })} size="small" fullWidth multiline minRows={2}
            helperText="Dos o tres líneas. Una línea en blanco separa párrafos." slotProps={{ htmlInput: { maxLength: topes.relato } }} />
        </>
      )} />
  )
}
