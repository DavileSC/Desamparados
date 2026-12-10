import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Role } from '@prisma/client';
import db from '../src/config/db.js';
import { AuthService } from '../src/services/auth.service.js';
import { sesionDe } from '../src/services/auth/sesion-2fa.js';
import { crearUsuarioPrueba, borrarUsuarioPrueba, PASSWORD_PRUEBA } from './fixtures/usuarios.js';
import { ponerNumeroVisible } from './fixtures/numero-visible.js';
import { SIN_DB } from './fixtures/sin-db.js';

/**
 * El puesto habitual es del escalafón de Secretaría: con el interruptor del
 * número apagado no debe salir en ninguna respuesta de sesión (login, `/me` y
 * el final del segundo factor), no solo en las fichas de «mis perfiles».
 */

let dbDisponible = false;
let n = 0;
const ipUnica = () => `10.9.0.${++n % 250}`;

before(async () => {
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000).unref());
  dbDisponible = await Promise.race([db.$queryRaw`SELECT 1`.then(() => true).catch(() => false), timeout]);
});

after(async () => {
  await db.$disconnect();
});

async function hermanoConPuesto() {
  const user = await crearUsuarioPrueba(Role.USER);
  await db.hermano.create({
    data: {
      userId: user.id, nombre: 'Con', apellidos: 'Puesto', fechaNacimiento: new Date('1980-01-01'),
      activo: true, esTitular: true, puesto: 'Varal 3',
    },
  });
  return user;
}

for (const [visible, esperado] of [[false, null], [true, 'Varal 3']] as const) {
  test(`con el número ${visible ? 'visible' : 'oculto'}, la sesión trae el puesto ${esperado === null ? 'a null' : 'real'}`, async (t) => {
    if (!dbDisponible) return t.skip(SIN_DB);
    const user = await hermanoConPuesto();
    const restaurar = await ponerNumeroVisible(visible);
    try {
      const login = await AuthService.loginUser({ email: user.email, password: PASSWORD_PRUEBA, contexto: 'hermanos' }, ipUnica());
      if (login.status !== 'OK') throw new Error('se esperaba una sesión');
      assert.equal(login.user.perfiles[0].puesto, esperado, 'login');

      const yo = await AuthService.perfilSesion(user.id);
      assert.equal(yo.perfiles[0].puesto, esperado, '/me');

      const fin2fa = await sesionDe(
        { id: user.id, email: user.email, role: Role.USER, twoFactorEnabled: false, hermanos: [{ id: 1, nombre: 'X', esTitular: true, puesto: 'Varal 3' }] },
        false, 'hermanos',
      );
      assert.equal(fin2fa.user.perfiles[0].puesto, esperado, 'final del 2FA');
    } finally {
      await restaurar();
      await db.hermano.deleteMany({ where: { userId: user.id } });
      await borrarUsuarioPrueba(user.id);
    }
  });
}
