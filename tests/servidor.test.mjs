// Pruebas de la API (núcleo del servidor) sobre Postgres en memoria (PGlite), sin navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearNucleo, configAcceso } from '../servidor/nucleo.mjs';
import { basePGlite, identidadPrueba } from '../servidor/local.mjs';

const EJEMPLO = JSON.parse(readFileSync('data/ejemplo.json', 'utf8'));
function nucleo(env = {}) {
  const db = basePGlite(), id = identidadPrueba();
  const m = crearNucleo({ db, autenticar: id.autenticar, perfiles: id.perfiles, acceso: configAcceso(env) });
  const llamar = (metodo, ruta, { token = 'prueba:u1', cuerpo, cabeceras = {}, query = {} } = {}) =>
    m({ metodo, ruta, query, cuerpo, cabeceras: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...cabeceras } });
  return { db, llamar };
}
const importar = (llamar, datos = EJEMPLO) => llamar('POST', '/importar', { cuerpo: { datos } });

test('sin sesión responde 401 y un dominio no autorizado 403', async () => {
  const { llamar } = nucleo({ DOMINIOS_PERMITIDOS: 'unab.cl' });
  assert.equal((await llamar('GET', '/datos', { token: '' })).estado, 401);
  assert.equal((await llamar('GET', '/datos', { token: 'falso' })).estado, 401);
  assert.equal((await llamar('GET', '/sesion', { token: 'prueba:u2:editor:persona@otro.cl' })).estado, 403);
  const s = await llamar('GET', '/sesion');
  assert.equal(s.estado, 200); assert.equal(s.cuerpo.usuario.id, 'u1'); assert.equal(s.cuerpo.puedeEscribir, true);
});

test('lectura: un rol lector no puede escribir; EDITORES habilita por correo', async () => {
  const { llamar } = nucleo({ EDITORES: 'jefa@unab.cl' });
  assert.equal((await llamar('GET', '/sesion', { token: 'prueba:u3:lector' })).cuerpo.puedeEscribir, false);
  assert.equal((await importar((m, r, o = {}) => llamar(m, r, { ...o, token: 'prueba:u3:lector' }))).estado, 403);
  assert.equal((await llamar('GET', '/sesion', { token: 'prueba:u4:lector:jefa@unab.cl' })).cuerpo.puedeEscribir, true);
});

test('importar crea el esquema, guarda todo con autoría y responde con ETag', async () => {
  const { llamar } = nucleo();
  const r = await importar(llamar);
  assert.equal(r.estado, 200);
  const total = ['convocatorias', 'proyectos', 'tareas', 'obligaciones', 'alertas', 'riesgos', 'bitacora', 'sesiones'].reduce((s, c) => s + EJEMPLO[c].length, 0);
  assert.equal(r.cuerpo.n, total);
  const d = await llamar('GET', '/datos');
  assert.equal(d.cuerpo.colecciones.proyectos.length, EJEMPLO.proyectos.length);
  const p = d.cuerpo.colecciones.proyectos.find(x => x.id === 'DEMO25I01');
  assert.equal(p.autorId, 'u1'); assert.ok(p.actualizado); assert.equal(p.monto, 230000000);
  assert.equal(d.cuerpo.colecciones.historial[0].accion, 'importar');
  assert.equal((await llamar('GET', '/datos', { cabeceras: { 'if-none-match': d.cabeceras.ETag } })).estado, 304);
});

test('importar rechaza un archivo con errores sin escribir', async () => {
  const { llamar } = nucleo();
  const r = await importar(llamar, { ...EJEMPLO, tareas: [{ id: 't', proyecto: 'NO', tipo: 'Otra', desc: 'x', estado: 'Pendiente' }] });
  assert.equal(r.estado, 400);
  assert.equal((await llamar('GET', '/datos')).cuerpo.colecciones.proyectos.length, 0);
});

test('edición concurrente: el segundo guardado con la misma base se rechaza', async () => {
  const { llamar } = nucleo();
  await importar(llamar);
  const p = (await llamar('GET', '/datos')).cuerpo.colecciones.proyectos.find(x => x.id === 'DEMO25I01');
  const datos = { ...p }; delete datos.id; delete datos.actualizado; delete datos.autorId;
  const a = await llamar('PUT', '/registros/proyectos/DEMO25I01', { cuerpo: { data: { ...datos, obs: 'A' }, base: p.actualizado } });
  assert.equal(a.estado, 200);
  const b = await llamar('PUT', '/registros/proyectos/DEMO25I01', { token: 'prueba:u2', cuerpo: { data: { ...datos, obs: 'B' }, base: p.actualizado } });
  assert.equal(b.estado, 409); assert.equal(b.cuerpo.conflicto, true);
  const final = (await llamar('GET', '/datos')).cuerpo.colecciones;
  assert.equal(final.proyectos.find(x => x.id === 'DEMO25I01').obs, 'A');
  assert.match(final.historial[0].resumen, /Campos: obs/);
});

test('gestora DITT responsable: se guarda y se valida como texto corto', async () => {
  const { llamar } = nucleo();
  await importar(llamar);
  const p = (await llamar('GET', '/datos')).cuerpo.colecciones.proyectos.find(x => x.id === 'DEMO25I01');
  const datos = { ...p }; delete datos.id; delete datos.actualizado; delete datos.autorId;
  assert.equal((await llamar('PUT', '/registros/proyectos/DEMO25I01', { cuerpo: { data: { ...datos, gestora: 'x'.repeat(301) }, base: p.actualizado } })).estado, 400);
  assert.equal((await llamar('PUT', '/registros/proyectos/DEMO25I01', { cuerpo: { data: { ...datos, gestora: 'Gestora ficticia' }, base: p.actualizado } })).estado, 200);
  assert.equal((await llamar('GET', '/datos')).cuerpo.colecciones.proyectos.find(x => x.id === 'DEMO25I01').gestora, 'Gestora ficticia');
});

test('crear valida con las reglas comunes y no pisa un registro existente', async () => {
  const { llamar } = nucleo();
  await importar(llamar);
  const malo = await llamar('PUT', '/registros/tareas/tx', { cuerpo: { data: { proyecto: 'NO', tipo: 'Otra', desc: 'x', estado: 'Pendiente' } } });
  assert.equal(malo.estado, 400); assert.match(malo.cuerpo.motivo, /inexistente/);
  const ok = await llamar('PUT', '/registros/tareas/tx', { cuerpo: { data: { proyecto: 'CARTERA', tipo: 'Otra', desc: 'x', estado: 'Pendiente' } } });
  assert.equal(ok.estado, 200); assert.equal(ok.cuerpo.registro.autorId, 'u1');
  assert.equal((await llamar('PUT', '/registros/tareas/tx', { cuerpo: { data: { proyecto: 'CARTERA', tipo: 'Otra', desc: 'y', estado: 'Pendiente' } } })).estado, 409);
  const cumplida = await llamar('PUT', '/registros/tareas/ty', { cuerpo: { data: { proyecto: 'CARTERA', tipo: 'Otra', desc: 'x', estado: 'Pendiente', ingreso: '2026-12-01', cumplida: '2026-12-05' } } });
  assert.equal(cumplida.estado, 400); assert.match(cumplida.cuerpo.motivo, /solo corresponde a tareas completadas/);
  assert.equal((await llamar('PUT', '/registros/otra/tx', { cuerpo: { data: {} } })).estado, 400);
  assert.equal((await llamar('PUT', '/registros/tareas/con%20espacio', { cuerpo: { data: {} } })).estado, 400);
});

test('eliminar se bloquea con registros asociados y registra el historial', async () => {
  const { llamar } = nucleo();
  await importar(llamar);
  const b = await llamar('DELETE', '/registros/proyectos/DEMO25I03');
  assert.equal(b.estado, 409); assert.match(b.cuerpo.motivo, /registros asociados/);
  assert.equal((await llamar('DELETE', '/registros/riesgos/r1')).estado, 200);
  assert.equal((await llamar('DELETE', '/registros/riesgos/r1')).estado, 404);
  const h = (await llamar('GET', '/datos')).cuerpo.colecciones.historial;
  assert.equal(h[0].accion, 'eliminar'); assert.equal(h[0].doc, 'r1');
});

test('perfiles y rutas inexistentes', async () => {
  const { llamar } = nucleo();
  assert.deepEqual((await llamar('POST', '/perfiles', { cuerpo: { ids: ['a', 'b'] } })).cuerpo, { a: { name: 'Persona a' }, b: { name: 'Persona b' } });
  assert.equal((await llamar('GET', '/nada')).estado, 404);
});

test('variables de entorno: nombre exacto, con prefijo de integración y diagnóstico solo con nombres', async () => {
  const { variable, nombresPresentes } = await import('../servidor/entorno.mjs');
  assert.equal(variable({ DATABASE_URL: 'a', STORAGE_DATABASE_URL: 'b' }, 'DATABASE_URL'), 'a');
  assert.equal(variable({ STORAGE_DATABASE_URL: 'b' }, 'DATABASE_URL', 'POSTGRES_URL'), 'b');
  assert.equal(variable({ POSTGRES_URL: 'c' }, 'DATABASE_URL', 'POSTGRES_URL'), 'c');
  assert.equal(variable({ X_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk' }, 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_PUBLISHABLE_KEY'), 'pk');
  assert.equal(variable({ OTRA: 'z', DATABASE_URL: '' }, 'DATABASE_URL'), '');
  assert.deepEqual(nombresPresentes({ CLERK_SECRET_KEY: 's', B_CLERK_X: 'v', VACIA_CLERK: '', OTRA: 'o' }, 'CLERK'), ['B_CLERK_X', 'CLERK_SECRET_KEY']);
});

test('despliegue por etapas: sin clave de Clerk compila la demostración; con MODO_DESPLIEGUE=servidor exige la clave', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, readFileSync: leer } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(tmpdir() + '/etapas-');
  const limpio = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.includes('CLERK') && k !== 'MODO_DESPLIEGUE'));
  const compilar = (env, salida) => spawnSync(process.execPath, ['scripts/build.mjs', '--sin-demo', salida, '--vercel'], { env: { ...limpio, ...env }, encoding: 'utf8' });
  const r1 = compilar({}, dir + '/a.html');
  assert.equal(r1.status, 0, r1.stderr);
  const html = leer(dir + '/a.html', 'utf8');
  assert.match(html, /<script type="application\/json" id="config">null<\/script>/);
  assert.match(html, /connect-src 'self'/);
  assert.doesNotMatch(html, /id="demo">null</);
  const r2 = compilar({ MODO_DESPLIEGUE: 'servidor' }, dir + '/b.html');
  assert.equal(r2.status, 1);
  assert.match(r2.stderr, /Falta la clave pública de Clerk/);
  const pk = 'pk_test_' + Buffer.from('ejemplo.clerk.accounts.dev$').toString('base64');
  const r3 = compilar({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk }, dir + '/c.html');
  assert.equal(r3.status, 0, r3.stderr);
  assert.match(leer(dir + '/c.html', 'utf8'), /"api":"\/api"/);
  const r4 = compilar({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk, MODO_DESPLIEGUE: 'demostracion' }, dir + '/d.html');
  assert.equal(r4.status, 0, r4.stderr);
  assert.match(leer(dir + '/d.html', 'utf8'), /id="config">null</);
  assert.equal(compilar({ MODO_DESPLIEGUE: 'otro' }, dir + '/e.html').status, 1);
});

test('estado de la conexión: informa piezas faltantes sin sesión ni valores', async () => {
  const guardado = { ...process.env };
  for (const k of Object.keys(process.env)) if (/CLERK|DATABASE_URL|POSTGRES_URL|MODO_DESPLIEGUE/.test(k)) delete process.env[k];
  try {
    const { default: handler } = await import('../api/index.js');
    let estado = 0, cuerpo = null;
    const res = { setHeader() {}, status(s) { estado = s; return this; }, json(c) { cuerpo = c; }, end() {} };
    await handler({ method: 'GET', url: '/api/index?ruta=estado', headers: {} }, res);
    assert.equal(estado, 200);
    assert.deepEqual({ base: cuerpo.base, identidad: cuerpo.identidad, modo: cuerpo.modo }, { base: 'falta', identidad: 'falta', modo: 'auto' });
    await handler({ method: 'GET', url: '/api/index?ruta=datos', headers: {} }, res);
    assert.equal(estado, 503);
  } finally { Object.assign(process.env, guardado); }
});
