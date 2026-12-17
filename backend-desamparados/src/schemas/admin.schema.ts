import { type } from 'arktype';
import { idParam, paginacionQuery } from '../config/common';
import { esSeccionCms } from '../domain/permisos';
import { esClaveConfiguracion, normalizarValorConfiguracion, type ClaveConfiguracion } from '../domain/configuracion';

// Excluimos 'USER' porque ese es el rol base.
const staffRoleSchema = type("'ADMIN' | 'TESORERIA' | 'ALBACERIA' | 'HERMANO_MAYOR' | 'REDES' | 'SECRETARIA'");

// Un cargo fijo o uno de los creados desde Accesos, nunca los dos ni ninguno.
export const promoteUserSchema = type({
    body: type({
        userId: "number",
        "role?": staffRoleSchema,
        "rolPersonalizadoId?": "number.integer > 0"
    }).narrow((cuerpo, ctx) =>
        (cuerpo.role === undefined) !== (cuerpo.rolPersonalizadoId === undefined)
        || ctx.reject({ message: 'indica un cargo (role) o un rol creado (rolPersonalizadoId), solo uno' }))
});

/** Una clave del catálogo de secciones marcables (Sistema no está: no se puede marcar). */
const seccionDelCatalogo = type("string")
    .narrow((clave) => esSeccionCms(clave))
    .describe("una sección del CMS que se pueda marcar");

const datosDeRol = {
    nombre: type("string").narrow((n, ctx) => {
        const t = n.trim();
        return (t.length >= 2 && t.length <= 40) || ctx.reject({ message: 'de 2 a 40 caracteres' });
    }),
    // Sin repetidas y al menos una: un rol sin secciones no abre nada.
    secciones: seccionDelCatalogo.array().narrow((lista, ctx) =>
        (lista.length >= 1 && new Set(lista).size === lista.length)
        || ctx.reject({ message: 'al menos una sección, sin repetir' }))
};

export const crearRolSchema = type({ body: datosDeRol });
export const editarRolSchema = type({ params: { id: idParam }, body: datosDeRol });
export const rolIdSchema = type({ params: { id: idParam } });

export const demoteUserSchema = type({
    body: {
        userId: "number"
    }
});

// Para actualizar valores de la tabla de Configuración. Las claves salen de la
// misma lista que usa el servicio: antes estaban escritas dos veces y podían
// separarse sin que nada avisara. Con `narrow` y no con `type.enumerated`: con
// la lista vacía (hoy no hay ninguna), arktype solo diría «never».
const allowedConfigKeys = type("string")
    .narrow((clave) => esClaveConfiguracion(clave))
    .describe("un parámetro de configuración que exista");

/**
 * El valor se valida según la clave y sale ya normalizado. La regla vive en
 * src/domain/configuracion.ts.
 *
 * Va con `narrow` + `pipe` sobre el cuerpo entero y no como una unión por clave:
 * arktype 2.1 revienta al describir el error de una unión cuyas ramas llevan
 * `narrow` (TypeError en predicate.js), y eso sería un 500 en vez de un 400.
 */
export const updateConfigSchema = type({
    body: type({ key: allowedConfigKeys, value: "string" })
        .narrow((cuerpo, ctx) => {
            const resultado = normalizarValorConfiguracion(cuerpo.key as ClaveConfiguracion, cuerpo.value);
            return resultado.ok || ctx.reject({ path: ['value'], message: resultado.error });
        })
        .pipe((cuerpo) => {
            const resultado = normalizarValorConfiguracion(cuerpo.key as ClaveConfiguracion, cuerpo.value);
            // El narrow de arriba ya ha descartado los valores inválidos.
            return { key: cuerpo.key, value: resultado.ok ? resultado.valor : cuerpo.value };
        })
});

/**
 * Buscador de usuarios para ascender. Sin esquema, `?q=a&q=b` llegaba al
 * servicio como un array y Prisma respondía con un 500; declarado, es un 400.
 */
export const searchUsersSchema = type({
    query: {
        "q?": "string"
    }
});

/**
 * Consulta del registro de auditoría: paginada y filtrable por acción y por
 * usuario. `validate` sustituye `req.query` por lo validado, así que la
 * paginación hay que declararla o se perdería (ver notas-del-proyecto.md §7).
 */
export const auditLogsQuerySchema = type({
    query: {
        ...paginacionQuery,
        "action?": type("string").matching(/^[A-Za-z0-9_]{1,64}$/).describe("un código de acción"),
        "userId?": type("string").matching(/^\d+$/).describe("un id de usuario numérico")
    }
});
