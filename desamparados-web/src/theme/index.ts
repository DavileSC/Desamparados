import { createTheme, type ThemeOptions } from '@mui/material/styles'
import { esES } from '@mui/material/locale'
import { MARCA, VARIABLES_MARCA, alfa } from './marca'

// Los tokens que son de marca (los del burdeos y el oro) se leen de MARCA, que
// los deriva de los dos colores de la instalación (theme/marca.ts); el resto
// son neutros y no cambian de una corporación a otra.
export const designTokens = {
  colors: {
    primary: '#070608',
    surface: '#fbf9f6',
    surfaceVariant: '#e4e2df',
    primaryFixed: '#e8e0e4',
    outlineVariant: 'rgba(204, 196, 201, 0.2)',
    onPrimaryFixed: '#0c0b0d',
    onPrimaryFixedVariant: '#494649',
    surfaceContainerLowest: '#ffffff',
    onSecondary: '#ffffff',
    surfaceContainer: '#efeeeb',
    tertiaryFixedDim: MARCA.acento,
    secondaryFixedDim: MARCA.principalPalido,
    outline: '#7b757a',
    surfaceContainerLow: '#f5f3f0',
    onSurfaceVariant: '#4a454a',
    onPrimaryContainer: '#8f8a8d',
    primaryContainer: '#121113',
    onSurface: '#1b1c1a',
    background: '#fbf9f6',
    tertiaryContainer: MARCA.acentoMedio,
    onPrimary: '#ffffff',
    onTertiary: '#ffffff',
    onError: '#ffffff',
    onErrorContainer: '#93000a',
    onBackground: '#1b1c1a',
    surfaceBright: '#fbf9f6',
    tertiaryFixed: MARCA.acentoClaro,
    inverseOnSurface: '#f2f0ed',
    inverseSurface: '#30312f',
    secondaryContainer: MARCA.principalClaro,
    tertiary: MARCA.acentoOscuro,
    surfaceContainerHigh: '#eae8e5',
    primaryFixedDim: '#cbc5c8',
    onSecondaryFixedVariant: MARCA.principalOscuro,
    surfaceDim: '#dbdad7',
    errorContainer: '#ffdad6',
    surfaceTint: '#615d60',
    /** Rojo de error sobre fondo claro (el CMS en claro). */
    error: '#ba1a1a',
    inversePrimary: '#cbc5c8',
    surfaceContainerHighest: '#e4e2df',
    secondary: MARCA.principalMedio,
    burgundy: MARCA.principal,
    /** Pie de página: un escalón más claro que el fondo, para que no se confunda con él ni con el bloque de encima. */
    footer: '#1a181b',
    glass: 'rgba(18, 17, 19, 0.6)',
    glassBorder: 'rgba(204, 196, 201, 0.1)',
  },
  // Las únicas fuentes del proyecto: ningún componente escribe un nombre de
  // fuente a mano, todos leen de aquí (o del tema, que lee de aquí).
  fonts: {
    /** Web pública y área de hermanos. */
    heading: '"Exo 2 Variable", "Exo 2", sans-serif',
    body: '"Exo 2 Variable", "Exo 2", sans-serif',
    /** El CMS lleva su propia tipografía: la aplica su tema (theme/cms.ts). */
    cms: {
      heading: '"Saira Variable", "Saira", sans-serif',
      body: '"Saira Variable", "Saira", sans-serif',
    },
  },
  spacing: {
    unit: 8,
    mobileMargin: '20px',
    desktopMargin: '64px',
    containerMax: '1280px',
    gutter: 24,
  },
  shadows: {
    card: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
    subtle: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
  },
  /**
   * Colores de los gráficos. Validados con el script de la skill dataviz sobre
   * las superficies reales del proyecto (#fbf9f6 y #121113): pasan la banda de
   * luminosidad, el suelo de croma, la separación para daltonismo y el suelo de
   * visión normal. No sustituir a ojo: hay que revalidar.
   *
   * OJO: sobre fondo claro, el verde y el ámbar quedan por debajo de 3:1 de
   * contraste. Todo valor pintado con ellos lleva etiqueta de texto visible.
   */
  dataviz: {
    series: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100'],
    seriesOscuras: ['#3987e5', '#d95926', '#199e70', '#c98500'],
    estados: { ok: '#1baf7a', aviso: '#eda100', error: '#e34948' },
  },
}

/**
 * Rojo de error de la web pública, que es oscura. El de serie (#ba1a1a) se
 * queda en 2,9:1 sobre #121113 y 2,4:1 sobre #262326, y los avisos de un
 * formulario son justo lo que hay que poder leer: este da 7,8:1 y 6,4:1. Con
 * letra blanca encima no se leería (2,4:1), de ahí el contrastText casi negro.
 */
export const ERROR_SOBRE_OSCURO = {
  main: '#f08a84',
  dark: '#d9655e',
  light: '#f7b1ac',
  contrastText: '#0c0b0d',
}

/**
 * El fondo de la web pública y del área de hermanos, la «vidriera»: el negro
 * de siempre y una franja de luz oro y granate que entra en diagonal desde
 * arriba, como por una ventana de la iglesia, y respira despacio. Lo pidieron
 * porque la web, toda negra, se veía apagada; el negro se queda porque es el
 * color del Grupo. Intensidad, ángulo, ancho, posición y ritmo los eligió el
 * usuario a ojo con unas barras.
 *
 * Va en una capa fija a la ventana (el `::after` del body): pegada al
 * documento, en una página larga se estiraría hasta perderse. Lo que va encima
 * no lleva fondo propio (o lo lleva translúcido) para que se vea; las
 * cabeceras con foto sí, para que la luz no tiña la foto.
 */
export const VIDRIERA = {
  franja: `linear-gradient(90deg, ${alfa(MARCA.acento, 0)} 0%, ${alfa(MARCA.acento, 0.018)} 30%, ${alfa(MARCA.principal, 0.032)} 55%, ${alfa(MARCA.acento, 0.014)} 75%, ${alfa(MARCA.acento, 0)} 100%)`,
  /** Lo más que tapa el granate en el centro de la franja: lo mide la prueba de contraste. */
  granateMaximo: 0.032,
  angulo: '-13deg',
  ancho: '95vw',
  izquierda: '-4vw',
  ritmo: '10s',
}

export const themeOptions: ThemeOptions = {
  palette: {
    mode: 'dark',
    background: {
      default: designTokens.colors.primaryContainer,
      paper: designTokens.colors.primaryContainer,
    },
    primary: {
      main: designTokens.colors.secondary,
      contrastText: designTokens.colors.onSecondary,
      dark: MARCA.principalOscuro,
      light: MARCA.principalClaro,
    },
    secondary: {
      main: designTokens.colors.tertiaryContainer,
      contrastText: designTokens.colors.onTertiary,
      dark: designTokens.colors.tertiary,
      light: designTokens.colors.tertiaryFixed,
    },
    error: ERROR_SOBRE_OSCURO,
    text: {
      primary: designTokens.colors.surfaceContainerLowest,
      secondary: designTokens.colors.surfaceVariant,
    },
    divider: designTokens.colors.outlineVariant,
  },
  typography: {
    fontFamily: designTokens.fonts.body,
    h1: {
      fontFamily: designTokens.fonts.heading,
      fontSize: '64px',
      lineHeight: 1.1,
      letterSpacing: '-0.02em',
      fontWeight: 400,
    },
    h2: {
      fontFamily: designTokens.fonts.heading,
      fontSize: '48px',
      lineHeight: 1.2,
      fontWeight: 400,
    },
    h3: {
      fontFamily: designTokens.fonts.heading,
      fontSize: '32px',
      lineHeight: 1.3,
      fontWeight: 400,
    },
    h4: {
      fontFamily: designTokens.fonts.heading,
      fontSize: '24px',
      lineHeight: 1.3,
      fontWeight: 400,
    },
    h5: {
      fontFamily: designTokens.fonts.heading,
      fontSize: '20px',
      lineHeight: 1.3,
      fontWeight: 400,
    },
    h6: {
      fontFamily: designTokens.fonts.heading,
      fontSize: '18px',
      lineHeight: 1.3,
      fontWeight: 400,
    },
    body1: {
      fontFamily: designTokens.fonts.body,
      fontSize: '18px',
      lineHeight: 1.6,
      fontWeight: 400,
    },
    body2: {
      fontFamily: designTokens.fonts.body,
      fontSize: '16px',
      lineHeight: 1.6,
      fontWeight: 400,
    },
    button: {
      fontFamily: designTokens.fonts.body,
      fontSize: '14px',
      fontWeight: 600,
      letterSpacing: '0.05em',
      textTransform: 'uppercase',
    },
    overline: {
      fontFamily: designTokens.fonts.body,
      fontSize: '12px',
      fontWeight: 600,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
    },
    caption: {
      fontFamily: designTokens.fonts.body,
      fontSize: '12px',
      lineHeight: 1.5,
    },
  },
  shape: {
    borderRadius: 8,
  },
  breakpoints: {
    values: {
      xs: 0,
      sm: 600,
      md: 900,
      lg: 1200,
      xl: 1536,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        // Para las hojas .css (home.css), que no pueden importar MARCA.
        ':root': VARIABLES_MARCA,
        body: {
          backgroundColor: designTokens.colors.primaryContainer,
          color: designTokens.colors.surfaceContainerLowest,
          // Detrás de todo: #root aísla su contenido (index.css), así que los
          // zIndex negativos de las fotos no se van por debajo de esta capa.
          '&::after': {
            content: '""',
            position: 'fixed',
            top: '-30vh',
            left: VIDRIERA.izquierda,
            width: VIDRIERA.ancho,
            height: '160vh',
            zIndex: -1,
            pointerEvents: 'none',
            background: VIDRIERA.franja,
            transform: `rotate(${VIDRIERA.angulo})`,
            // Solo se anima la opacidad: la tarjeta gráfica la mueve sin
            // repintar, también en el móvil.
            '@keyframes vidrieraRespira': {
              '0%, 100%': { opacity: 0.6 },
              '50%': { opacity: 1 },
            },
            '@media (prefers-reduced-motion: no-preference)': {
              animation: `vidrieraRespira ${VIDRIERA.ritmo} ease-in-out infinite`,
            },
          },
        },
        a: {
          textDecoration: 'none',
          color: 'inherit',
        },
        // El navegador no hereda la fuente en los controles de formulario: sin
        // esto, un botón que no es de MUI (los contadores de Tesorería, el
        // interruptor de modo del CMS) salía en Arial.
        'button, input, select, textarea': {
          fontFamily: 'inherit',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: '8px',
          padding: '14px 32px',
          transition: 'all 0.3s ease',
        },
        contained: {
          backgroundColor: designTokens.colors.burgundy,
          color: designTokens.colors.onSecondary,
          '&:hover': {
            backgroundColor: MARCA.principalHover,
            opacity: 0.9,
          },
        },
      },
    },
    MuiContainer: {
      styleOverrides: {
        root: {
          maxWidth: designTokens.spacing.containerMax,
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
      },
    },
    // En modo oscuro, MUI pinta el campo que rellena el navegador (el correo
    // guardado) con un azul fijo, #266798, que no es de la web. Se cambia por
    // el gris de las tarjetas: tiene que ser opaco, porque es una sombra por
    // dentro que tapa el fondo que pone el navegador.
    MuiOutlinedInput: {
      styleOverrides: {
        input: {
          '&:-webkit-autofill': {
            WebkitBoxShadow: '0 0 0 100px #1c1a1d inset',
            WebkitTextFillColor: designTokens.colors.surfaceContainerLowest,
            caretColor: designTokens.colors.surfaceContainerLowest,
          },
        },
      },
    },
  },
}

// esES: los textos que MUI pone solo («Close», «Open», «Go to page 3»), en español.
const theme = createTheme(themeOptions, esES)

export default theme
