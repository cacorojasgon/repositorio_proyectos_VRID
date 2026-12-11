// Pruebas de interacción del modo servidor (despliegue propio) contra el servidor local:
// misma API que en Vercel, Postgres en memoria (PGlite) e identidad simulada.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { iniciarServidorLocal } from '../servidor/local.mjs';

const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));
const dir = mkdtempSync(join(tmpdir(), 'seg-srv-'));
const html = join(dir, 'index.html');
let browser, srv;

before(async () => {
  execFileSync(process.execPath, ['scripts/build.mjs', '--sin-demo', html, '--pruebas-servidor'], { stdio: 'pipe' });
  srv = await iniciarServidorLocal({ html, env: { DOMINIOS_PERMITIDOS: 'unab.cl' } });
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await browser?.close(); await srv?.cerrar(); rmSync(dir, { recursive: true, force: true }); });

async function abrir(token) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of 40[139]/.test(m.text())) errores.push(m.text()); });
  await page.addInitScript(t => { window.__TOKEN_PRUEBA__ = t; }, token);
  await page.goto(srv.url);
  await page.waitForSelector('#main h2');
  return { page, ctx, errores };
}
async function ir(page, v) {
  await page.evaluate(v => { location.hash = v; }, v);
  await page.waitForFunction(v => document.querySelector('nav a[aria-current="page"]')?.getAttribute('href') === '#' + v, v);
}
const toast = page => page.locator('#toast');

test('base vacía, importación y datos visibles para otra persona', async () => {
  const a = await abrir('prueba:ana:editor');
  await a.page.getByText('La base está vacía').waitFor();
  assert.match(await a.page.locator('#connText').innerText(), /compartidos con el equipo/);
  await a.page.locator('#fImp').setInputFiles(resolve('data/ejemplo.json'));
  await a.page.locator('#bImpOk').click();
  await toast(a.page).getByText(/registros importados/).waitFor();
  await a.page.getByText('Resultado por convocatoria').waitFor();
  const b = await abrir('prueba:beto:lector');
  await b.page.getByText('Resultado por convocatoria').waitFor();
  assert.match(await b.page.locator('#connText').innerText(), /solo lectura/);
  assert.equal(await b.page.getByRole('button', { name: /^Agregar|Importar/ }).count(), 0);
  assert.deepEqual(a.errores, []); assert.deepEqual(b.errores, []);
  await a.ctx.close(); await b.ctx.close();
});

test('edición concurrente entre dos personas: la segunda recibe el aviso de conflicto', async () => {
  const a = await abrir('prueba:ana:editor'), b = await abrir('prueba:carla:editor');
  for (const x of [a, b]) {
    await ir(x.page, 'cartera');
    await x.page.locator('tr[data-id="DEMO25I01"]').click();
    await x.page.locator('#pdlg').getByRole('button', { name: 'Editar proyecto' }).click();
  }
  await a.page.locator('#f_obs').fill('Cambio de Ana');
  await a.page.locator('#frm button[type=submit]').click();
  await toast(a.page).getByText('Cambios guardados').waitFor();
  await b.page.locator('#f_obs').fill('Cambio de Carla');
  await b.page.locator('#frm button[type=submit]').click();
  await toast(b.page).getByText(/Otra persona modificó este registro/).waitFor();
  const [r] = await srv.db.consulta("SELECT data->>'obs' AS obs, autor_id FROM registros WHERE col='proyectos' AND id='DEMO25I01'", []);
  assert.deepEqual(r, { obs: 'Cambio de Ana', autor_id: 'ana' });
  await a.ctx.close(); await b.ctx.close();
});

test('historial con nombre de la persona y eliminación bloqueada por el servidor', async () => {
  const a = await abrir('prueba:ana:editor');
  await ir(a.page, 'obligaciones');
  await a.page.locator('button[data-action="estado-obl"][data-id="o2"][data-v="Realizado"]').click();
  await toast(a.page).getByText('Estado actualizado: Realizado').waitFor();
  await ir(a.page, 'datos');
  await a.page.getByText('Persona ana').first().waitFor();
  await ir(a.page, 'cartera');
  await a.page.locator('tr[data-id="DEMO25I03"]').click();
  await a.page.locator('#pdlg').getByRole('button', { name: 'Eliminar' }).click();
  await a.page.locator('#pdlg').getByRole('button', { name: 'Confirmar eliminación' }).click();
  await toast(a.page).getByText(/registros asociados/).waitFor();
  await a.ctx.close();
});

test('una cuenta de otro dominio no accede a los datos', async () => {
  const x = await abrir('prueba:eva:editor:eva@otro.cl');
  await x.page.getByText('Tu cuenta no pertenece a un dominio autorizado.').waitFor();
  assert.equal(await x.page.locator('tr[data-id]').count(), 0);
  await x.ctx.close();
});
