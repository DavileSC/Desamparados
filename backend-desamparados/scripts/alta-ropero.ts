// Da de alta en el ropero las prendas de cada talla, numeradas «talla-número»
// (M-1 ... M-95) y disponibles. Los números del Grupo no van en git: cada
// instalación da los suyos al ejecutarlo.
//
// Uso (desde backend-desamparados):
//   npm run ropero:alta -- tunica S=56 M=95 capirote L=79 faraona M=28
//   npm run ropero:alta -- --confirmar tunica S=56 M=95 capirote L=79 faraona M=28
//
// Sin --confirmar solo cuenta qué crearía y qué ya existe. Repetirla no
// duplica nada: lo que ya está en el ropero se salta (createMany con
// skipDuplicates sobre la clave tipo + número).
import 'dotenv/config';
import { EstadoPrenda } from '@prisma/client';
import db from '../src/config/db.js';
import { leerLotesDeRopero, prendasDeLosLotes, USO_ALTA_ROPERO } from '../src/domain/ropero-alta.js';

const argumentos = process.argv.slice(2);
const confirmar = argumentos.includes('--confirmar');
const lectura = leerLotesDeRopero(argumentos.filter((a) => a !== '--confirmar'));

if ('error' in lectura) {
  console.error(`[Ropero] ${lectura.error}\n\n${USO_ALTA_ROPERO}`);
  process.exit(1);
}

try {
  const prendas = prendasDeLosLotes(lectura.lotes);
  const existentes = await db.prenda.findMany({
    where: { OR: lectura.lotes.map((l) => ({ tipo: l.tipo })) },
    select: { tipo: true, numero: true },
  });
  const yaEstan = new Set(existentes.map((p) => `${p.tipo}|${p.numero}`));
  const nuevas = prendas.filter((p) => !yaEstan.has(`${p.tipo}|${p.numero}`));

  for (const lote of lectura.lotes) {
    const delTipo = prendas.filter((p) => p.tipo === lote.tipo);
    const faltan = nuevas.filter((p) => p.tipo === lote.tipo).length;
    console.log(`[Ropero] ${lote.tipo}: ${delTipo.length} pedidas, ${delTipo.length - faltan} ya estaban, ${faltan} por crear.`);
  }

  if (!confirmar) {
    console.log(`[Ropero] Sin --confirmar no se ha creado nada. Se crearían ${nuevas.length} prenda(s).`);
  } else {
    const { count } = await db.prenda.createMany({
      data: nuevas.map((p) => ({ ...p, estado: EstadoPrenda.DISPONIBLE })),
      skipDuplicates: true,
    });
    console.log(`[Ropero] Creadas ${count} prenda(s) disponibles.`);
  }
} catch (error) {
  console.error('[Ropero] No se pudo dar de alta:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
