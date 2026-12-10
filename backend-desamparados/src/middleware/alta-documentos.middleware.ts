import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { fileTypeFromBuffer } from 'file-type';
import { privateStorageDir } from './upload.middleware.js';
import { conExtensionWebp, FOTO_SIN_SESION, FotoDemasiadoGrande, prepararFoto } from '../controllers/subida.controller.js';
import { scanBufferClamav } from '../utils/clamd.js';
import { MAXIMO_ADULTOS_POR_ALTA, MAXIMO_MENORES_POR_ALTA } from '../schemas/auth.schema.js';
import type { DocumentosDelAltaDto } from '../dtos/auth.dto.js';

/**
 * Los documentos que se adjuntan al alta: la foto y el certificado de
 * bautismo de cada persona. Es la única subida de la API sin sesión, así que
 * va aparte de la del CMS y con sus propias reglas:
 *
 *  - Dos ficheros por persona, cada uno con su campo y sus tipos. Los de
 *    quien manda la solicitud van en `foto` y `certificadoBautismo`; los de
 *    cada familiar, por su posición en la lista: `menores.0.foto`,
 *    `adultos.1.certificadoBautismo`… Un campo de una posición que no está en
 *    la solicitud se rechaza (y en las rutas de una sola persona, todos los
 *    de familiares). La foto, JPG o PNG;
 *    el certificado, PDF o una foto (JPG o PNG), que es como se escanea o se
 *    fotografía. Nada de Word: un .doc puede llevar macros, y quien lo sube
 *    no tiene sesión.
 *  - Van a storage/private: los ve Secretaría desde el CMS y nadie más.
 *  - Se comprueban por su contenido real (no por la extensión que dice el
 *    navegador), pasan por el antivirus y la foto pierde sus metadatos.
 *  - El resto del alta viaja como JSON en el campo `datos`, y se deja en
 *    `req.body` para que `validate(registerSchema)` lo mire igual que siempre.
 *  - Si el alta no sale adelante por lo que sea (datos que no validan, un DNI
 *    repetido, la trampa de robots), los ficheros se borran al responder. Solo
 *    se quedan si el controlador marca `res.locals.conservarDocumentos`.
 *
 * Los nombres que se guardan en la ficha los pone el servidor
 * (`req.documentosDelAlta`), nunca el cuerpo: el esquema del alta no admite
 * nombres de fichero, así que nadie puede enlazar su ficha a un documento ajeno.
 */

const MAX_BYTES_CERTIFICADO = 10 * 1024 * 1024;
// La foto de carné del alta se queda en 5 MB aunque las del CMS admitan más:
// la envía cualquiera sin sesión, y foto y certificado de cada ficha tienen que
// caber en los 40 MB por envío de nginx (la web los reduce antes, `reducirFoto`).
const MAX_BYTES_FOTO_ALTA = 5 * 1024 * 1024;

/** Lo que admite cada campo: tipos reales (los que ve file-type) y extensiones. */
const DOCUMENTOS = {
  foto: {
    tipos: { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'] } as Record<string, string[]>,
    tope: MAX_BYTES_FOTO_ALTA,
    formato: 'La foto tiene que ser JPG o PNG.',
    pesada: 'La foto pesa más de 5 MB. Redúcela antes de adjuntarla.',
  },
  certificadoBautismo: {
    tipos: { 'application/pdf': ['.pdf'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'] } as Record<string, string[]>,
    tope: MAX_BYTES_CERTIFICADO,
    formato: 'El certificado tiene que ser PDF o una foto (JPG o PNG).',
    pesada: 'El certificado pesa más de 10 MB. Redúcelo antes de adjuntarlo.',
  },
} as const;

type CampoDocumento = keyof typeof DOCUMENTOS;
const TIPOS_DE_DOCUMENTO = Object.keys(DOCUMENTOS) as CampoDocumento[];

/** Los campos que admite el alta: los de quien la manda y los de cada familiar por su posición. */
const CAMPOS: string[] = [
  ...TIPOS_DE_DOCUMENTO,
  ...Array.from({ length: MAXIMO_MENORES_POR_ALTA }, (_, i) => TIPOS_DE_DOCUMENTO.map((t) => `menores.${i}.${t}`)).flat(),
  ...Array.from({ length: MAXIMO_ADULTOS_POR_ALTA }, (_, i) => TIPOS_DE_DOCUMENTO.map((t) => `adultos.${i}.${t}`)).flat(),
];

/** De qué es un campo: su tipo (lo que dice qué se admite) y de quién es. */
function leerCampo(campo: string): { tipo: CampoDocumento; lista?: 'menores' | 'adultos'; posicion?: number } | null {
  if ((TIPOS_DE_DOCUMENTO as string[]).includes(campo)) return { tipo: campo as CampoDocumento };
  const m = /^(menores|adultos)\.(\d+)\.(foto|certificadoBautismo)$/.exec(campo);
  return m ? { lista: m[1] as 'menores' | 'adultos', posicion: Number(m[2]), tipo: m[3] as CampoDocumento } : null;
}

/** Los nombres ya comprobados, para las fichas. */
type DocumentosDelAlta = DocumentosDelAltaDto;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      documentosDelAlta?: DocumentosDelAlta;
      /** Nombre ya comprobado de un documento suelto (perfil del hermano). */
      documentoPropio?: string;
    }
  }
}

class DocumentoRechazado extends Error {
  constructor(public campo: string, message: string, public status = 400) {
    super(message);
  }
}

// El nombre lo pone el servidor; el del cliente solo aporta la extensión.
const almacen = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, privateStorageDir),
  filename: (_req, file, cb) => cb(null, `${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
});

const subida = multer({
  storage: almacen,
  fileFilter: (_req, file, cb) => {
    const campo = leerCampo(file.fieldname);
    if (!campo) return cb(new DocumentoRechazado('foto', 'Solo se adjuntan la foto y el certificado de bautismo.'));
    const reglas = DOCUMENTOS[campo.tipo];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!Object.values(reglas.tipos).flat().includes(ext)) {
      return cb(new DocumentoRechazado(file.fieldname, reglas.formato));
    }
    cb(null, true);
  },
  // Multer corta en el tope mayor; el de cada campo se aplica después.
  limits: { fileSize: MAX_BYTES_CERTIFICADO, files: CAMPOS.length, fields: 1, fieldSize: 64 * 1024 },
}).fields(CAMPOS.map((name) => ({ name, maxCount: 1 })));

const ficherosDe = (req: Request): Express.Multer.File[] =>
  Object.values((req.files ?? {}) as Record<string, Express.Multer.File[]>).flat();

/** Borra los ficheros del alta; los que ya no estén se dan por borrados. */
const borrarFicheros = (req: Request) =>
  Promise.all(ficherosDe(req).map((fichero) => fs.unlink(fichero.path).catch(() => {})));

const rechazar = (res: Response, campo: string, message: string, status = 400) =>
  res.status(status).json({ status: 'error', message, errors: [{ field: campo, message }] });

/**
 * Recibe el alta en multipart (con documentos) o en JSON (sin ellos, como las
 * webs de antes). En los dos casos deja en `req.body` el alta en JSON.
 */
export function recibirAlta(req: Request, res: Response, next: NextFunction) {
  if (!req.is('multipart/form-data')) return next();

  subida(req, res, (error: unknown) => {
    // Pase lo que pase después, lo que no se conserve expresamente se borra.
    res.on('finish', () => {
      if (res.locals.conservarDocumentos) return;
      void borrarFicheros(req);
    });

    if (error instanceof DocumentoRechazado) return rechazar(res, error.campo, error.message);
    if (error instanceof multer.MulterError) {
      const campo = CAMPOS.includes(error.field ?? '') ? error.field! : 'certificadoBautismo';
      return error.code === 'LIMIT_FILE_SIZE'
        ? rechazar(res, campo, DOCUMENTOS[leerCampo(campo)!.tipo].pesada, 413)
        : rechazar(res, campo, 'No se han podido recibir los documentos. Vuelve a adjuntarlos.');
    }
    if (error) return next(error);

    try {
      req.body = JSON.parse(String(req.body?.datos ?? ''));
    } catch {
      return res.status(400).json({ status: 'error', message: 'La solicitud ha llegado incompleta. Vuelve a enviarla.' });
    }
    next();
  });
}

/**
 * La comprobación de un solo fichero, la misma en el alta y en el perfil: tipo
 * por su contenido, extensión que cuadre, tope, antivirus y, en las imágenes,
 * WebP sin metadatos. Deja en `fichero` el nombre y la ruta con los que queda
 * guardado (cambian si la imagen pasa a WebP). Si lo rechaza, lanza
 * `DocumentoRechazado` y el que llama borra los ficheros.
 */
async function comprobarFichero(campo: string, tipoDeCampo: CampoDocumento, fichero: Express.Multer.File) {
  const reglas = DOCUMENTOS[tipoDeCampo];

  const original = await fs.readFile(fichero.path);
  const tipo = await fileTypeFromBuffer(original);
  const extensiones = tipo ? reglas.tipos[tipo.mime] : undefined;
  if (!extensiones) throw new DocumentoRechazado(campo, reglas.formato);
  if (!extensiones.includes(path.extname(fichero.filename).toLowerCase())) {
    throw new DocumentoRechazado(campo, `${reglas.formato} La extensión no corresponde con lo que contiene.`);
  }
  if (fichero.size > reglas.tope) throw new DocumentoRechazado(campo, reglas.pesada, 413);

  const analisis = await scanBufferClamav(original);
  if (analisis.veredicto === 'infectado') {
    console.error(`[Alta] Documento rechazado por el antivirus (${campo}): ${analisis.reason}`);
    throw new DocumentoRechazado(campo, 'El antivirus ha rechazado este documento.');
  }
  if (analisis.veredicto === 'no-disponible') {
    // No es culpa del documento, y la solicitud no tiene por qué esperar:
    // se puede mandar sin él y entregarlo en Secretaría.
    console.error(`[Alta] Antivirus no disponible: ${analisis.reason}`);
    throw new DocumentoRechazado(campo, 'Ahora mismo no se pueden revisar los documentos. Inténtalo más tarde, o envía la solicitud sin él y entrégalo en Secretaría.', 503);
  }

  if (tipo!.mime.startsWith('image/')) {
    let limpia: Buffer;
    try {
      limpia = await prepararFoto(original, FOTO_SIN_SESION);
    } catch (error) {
      if (error instanceof FotoDemasiadoGrande) {
        throw new DocumentoRechazado(campo, 'La foto es demasiado grande (tiene más de 40 megapíxeles). Hazle una captura o redúcela antes de adjuntarla.', 413);
      }
      throw new DocumentoRechazado(campo, tipoDeCampo === 'foto' ? 'No se ha podido leer la foto. Comprueba que no está dañada.' : 'No se ha podido leer la foto del certificado. Comprueba que no está dañada.');
    }
    if (limpia.length > reglas.tope) throw new DocumentoRechazado(campo, reglas.pesada, 413);
    // Sale en WebP: se guarda con su extensión y el original se va.
    const enWebp = conExtensionWebp(fichero.filename);
    const rutaWebp = path.join(path.dirname(fichero.path), enWebp);
    await fs.writeFile(rutaWebp, limpia);
    if (enWebp !== fichero.filename) await fs.unlink(fichero.path);
    fichero.path = rutaWebp;
    fichero.filename = enWebp;
  }
}

/**
 * Comprueba cada documento de verdad: tipo por su contenido, que la extensión
 * cuadre, su tope, el antivirus y, en las fotos (también un certificado
 * fotografiado), fuera metadatos: el GPS del móvil dice dónde vive quien se
 * apunta. Va después de validar el alta: no
 * se analiza nada de una solicitud que no iba a salir.
 */
export async function comprobarDocumentosDelAlta(req: Request, res: Response, next: NextFunction) {
  const recibidos = (req.files ?? {}) as Partial<Record<string, Express.Multer.File[]>>;
  const documentos: DocumentosDelAlta = {};
  // Cuántos familiares trae la solicitud (ya validada): un documento de una
  // posición que no existe no tendría ficha donde ir.
  const cuantos = { menores: req.body?.menores?.length ?? 0, adultos: req.body?.adultos?.length ?? 0 };
  try {
    for (const campo of CAMPOS) {
      const fichero = recibidos[campo]?.[0];
      if (!fichero) continue;
      const { tipo: tipoDeCampo, lista, posicion } = leerCampo(campo)!;
      if (lista && posicion! >= cuantos[lista]) {
        throw new DocumentoRechazado(campo, 'Hay un documento de una persona que no está en la solicitud. Vuelve a adjuntarlo.');
      }
      await comprobarFichero(campo, tipoDeCampo, fichero);
      if (lista) {
        const deLaLista = (documentos[lista] ??= {});
        (deLaLista[posicion!] ??= {})[tipoDeCampo] = fichero.filename;
      } else {
        documentos[tipoDeCampo] = fichero.filename;
      }
    }
  } catch (error) {
    if (error instanceof DocumentoRechazado) {
      // Un documento rechazado se borra antes de responder, no al terminar la
      // respuesta: quien recibe el 400 no debe encontrarlo aún en disco.
      await borrarFicheros(req);
      return rechazar(res, error.campo, error.message, error.status);
    }
    return next(error);
  }
  req.documentosDelAlta = documentos;
  next();
}

/**
 * Un documento suelto desde el perfil del hermano (`foto` o
 * `certificadoBautismo`): mismas reglas que el alta, un solo campo. Deja el
 * fichero ya comprobado en `req.documentoPropio`; si algo falla, no queda nada
 * en disco. Quien lo usa se encarga de borrarlo si no llega a guardarlo en la
 * ficha.
 */
export function recibirDocumentoPropio(tipoDeCampo: CampoDocumento) {
  const reglas = DOCUMENTOS[tipoDeCampo];
  const unico = multer({
    storage: almacen,
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!Object.values(reglas.tipos).flat().includes(ext)) return cb(new DocumentoRechazado(tipoDeCampo, reglas.formato));
      cb(null, true);
    },
    limits: { fileSize: MAX_BYTES_CERTIFICADO, files: 1, fields: 0 },
  }).single(tipoDeCampo);

  return (req: Request, res: Response, next: NextFunction) => {
    unico(req, res, async (error: unknown) => {
      const borrarEste = () => (req.file ? fs.unlink(req.file.path).catch(() => {}) : Promise.resolve());
      if (error instanceof DocumentoRechazado) return rechazar(res, error.campo, error.message, error.status);
      if (error instanceof multer.MulterError) {
        await borrarEste();
        return error.code === 'LIMIT_FILE_SIZE'
          ? rechazar(res, tipoDeCampo, reglas.pesada, 413)
          : rechazar(res, tipoDeCampo, `Adjunta un solo fichero en el campo «${tipoDeCampo}».`);
      }
      if (error) { await borrarEste(); return next(error); }
      if (!req.file) return rechazar(res, tipoDeCampo, 'No se ha recibido ningún fichero.');
      try {
        await comprobarFichero(tipoDeCampo, tipoDeCampo, req.file);
      } catch (fallo) {
        await borrarEste();
        if (fallo instanceof DocumentoRechazado) return rechazar(res, fallo.campo, fallo.message, fallo.status);
        return next(fallo);
      }
      req.documentoPropio = req.file.filename;
      next();
    });
  };
}
