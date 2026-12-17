import { type } from 'arktype';
import { ordenQuery, paginacionQuery, textoRequerido } from '../config/common';
import { ORDENES_ENSERES, ORDENES_PRENDAS } from '../domain/ordenacion.js';
import { imagenOpcional } from './noticia.schema';
import { MAXIMO_POR_TALLA_WEB, MAXIMO_TALLAS_WEB, TALLA_VALIDA } from '../domain/ropero-alta.js';

// =================================================================
//  ENUMS COMUNES
// =================================================================

// Enums para el Ropero
const tipoPrendaSchema = type("'TUNICA' | 'CAPIROTE' | 'FARAONA' | 'CAPA' | 'OTRO'");
const estadoPrendaSchema = type("'DISPONIBLE' | 'PRESTADA' | 'ARREGLANDO'");
// PRESTADA no se elige: la pone «Asignar», que es lo que guarda también quién
// la tiene. Dada de alta como prestada, la prenda quedaba prestada a nadie.
const estadoAltaPrendaSchema = type("'DISPONIBLE' | 'ARREGLANDO'");

// Unidades de un lote: enteras. Un 2.5 llegaba hasta Prisma (columna Int) y
// salía como un 500. El tope solo evita desbordar la columna.
const cantidadSchema = type("0 <= number.integer <= 100000");

// Validador de fecha común
const fechaIsoSchema = type("string").matching(/^\d{4}-\d{2}-\d{2}/);

// La ficha de patrimonio: textos sin etiquetas, la tasación en euros con dos
// decimales y hasta doce fotos más, cada una con su pie.
const textoCorto = (max: number) => type(`string <= ${max}`).matching(/^[^<>]*$/).or("null");
const textoLargo = (max: number) => type(`string <= ${max}`).matching(/^[^<>]*$/).or("null");
const tasacionSchema = type("0 <= number <= 9999999999.99")
    .narrow((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6)
    .describe("un importe en euros con dos decimales como mucho")
    .or("null");
const MAX_FOTOS_ENSER = 12;
const fotosSchema = type({ url: imagenOpcional, pie: type("string <= 160").matching(/^[^<>]*$/) })
    .array().atMostLength(MAX_FOTOS_ENSER);

// =================================================================
//  1. SCHEMAS DE ENSERES (Lotes)
// =================================================================

export const createEnserSchema = type({
    body: {
        nombre: textoRequerido,
        "referencia?": "string",
        "categoria?": "string",
        "ubicacion?": "string",
        
        // Cantidades desglosadas (opcionales, si no vienen el servicio asume 0)
        "cantidadOptimo?": cantidadSchema,
        "cantidadBueno?": cantidadSchema,
        "cantidadReparar?": cantidadSchema,
        
        "imagenUrl?": imagenOpcional,
        "fechaAdquisicion?": fechaIsoSchema,
        // La ficha de patrimonio (todo opcional; vacío o null, se borra).
        "descripcion?": textoLargo(5000),
        "autor?": textoCorto(160),
        "epoca?": textoCorto(80),
        "materiales?": textoCorto(255),
        "dimensiones?": textoCorto(120),
        "conservacion?": textoLargo(5000),
        "fotos?": fotosSchema,
        "valorTasacion?": tasacionSchema,
        "fechaTasacion?": fechaIsoSchema.or("'' | null"),
        "tasadoPor?": textoCorto(160),
    }
});

export const updateEnserSchema = type({
    body: {
        "nombre?": textoRequerido,
        "referencia?": "string",
        "categoria?": "string",
        "ubicacion?": "string",
        
        "cantidadOptimo?": cantidadSchema,
        "cantidadBueno?": cantidadSchema,
        "cantidadReparar?": cantidadSchema,
        
        "imagenUrl?": imagenOpcional,
        "fechaAdquisicion?": fechaIsoSchema,
        // La ficha de patrimonio (todo opcional; vacío o null, se borra).
        "descripcion?": textoLargo(5000),
        "autor?": textoCorto(160),
        "epoca?": textoCorto(80),
        "materiales?": textoCorto(255),
        "dimensiones?": textoCorto(120),
        "conservacion?": textoLargo(5000),
        "fotos?": fotosSchema,
        "valorTasacion?": tasacionSchema,
        "fechaTasacion?": fechaIsoSchema.or("'' | null"),
        "tasadoPor?": textoCorto(160),
    }
});

// Sin `...paginacionQuery`, `validate` borra page y limit en silencio y el
// listado sirve siempre la primera página. Cubierto por test/integration.test.ts.
export const queryEnserSchema = type({
    query: {
        ...paginacionQuery,
        "search?": "string",
        "ubicacion?": "string",
        "categoria?": "string",
        "necesitaReparacion?": "'true' | 'false'",
        "orden?": ordenQuery(ORDENES_ENSERES)
    }
});

// =================================================================
//  2. SCHEMAS DE ROPERO (Unitario)
// =================================================================

export const createPrendaSchema = type({
    body: {
        numero: textoRequerido, // Obligatorio, es el identificador de la túnica
        tipo: tipoPrendaSchema, // Obligatorio
        "talla?": "string",
        "estado?": estadoAltaPrendaSchema,
        "observaciones?": "string"
    }
});

// Alta por tallas (docs/ropero-alta-por-tallas.md). Las tallas repetidas las
// rechaza el servicio con un mensaje; aquí solo la forma.
export const ultimasPrendasSchema = type({
    query: { tipo: tipoPrendaSchema }
});

export const loteDePrendasSchema = type({
    body: {
        tipo: tipoPrendaSchema,
        tallas: type({
            talla: type("string").matching(TALLA_VALIDA).describe("una talla en mayúsculas: letras y cifras, hasta 10"),
            cantidad: type(`1 <= number.integer <= ${MAXIMO_POR_TALLA_WEB}`)
        }).array().atLeastLength(1).atMostLength(MAXIMO_TALLAS_WEB)
    }
});

export const updatePrendaSchema = type({
    body: {
        "numero?": textoRequerido,
        "tipo?": tipoPrendaSchema,
        "talla?": "string",
        // Admite PRESTADA para que el formulario de edición pueda reenviar el
        // estado que ya tenía; cambiar a o desde PRESTADA lo impide el servicio.
        "estado?": estadoPrendaSchema,
        "observaciones?": "string"
    }
});

// Mismo motivo que en los enseres: el ropero pagina por su cuenta y necesita
// declarar page y limit para que lleguen al servicio.
export const queryPrendaSchema = type({
    query: {
        ...paginacionQuery,
        "q?": "string <= 100",
        "numero?": "string",
        "tipo?": tipoPrendaSchema,
        "estado?": estadoPrendaSchema,
        // Una o varias tallas separadas por comas («L,XL»), cada una exacta.
        "talla?": "string <= 200",
        "orden?": ordenQuery(ORDENES_PRENDAS)
    }
});

// =================================================================
//  3. PRÉSTAMOS DEL ROPERO
// =================================================================

// Se presta a la ficha que el CMS encontró por nombre y apellidos: su id.
// Por número de hermano no: la albacería no se lo sabe y un dígito de más se
// la prestaba a otro sin que nada lo avisara.
export const asignarPrendaSchema = type({ body: { hermanoId: type("number.integer > 0") } });
// Vuelve rota (queda «arreglando») o no (queda disponible).
export const devolverPrendaSchema = type({ body: { "rota?": "boolean" } });
export const totalCingulosSchema = type({ body: { total: type("number.integer >= 0").narrow((n) => n <= 5000).describe("un número de cíngulos entre 0 y 5000") } });
// Buscar hermanos para prestarles: por nombre y apellidos.
export const buscarHermanosRoperoSchema = type({ query: { q: type("string <= 100") } });
