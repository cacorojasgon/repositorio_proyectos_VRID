// Pruebas de interacción real con Chromium (Playwright).
// Compila data/ejemplo.json en un HTML temporal y simula la base compartida del entorno de artefactos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

// Usa la dependencia local (npm install) o, si no existe, la instalación global de Playwright.
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));

const dir = mkdtempSync(join(tmpdir(), 'seg-e2e-'));
const html = join(dir, 'index.html');
const URL_APP = pathToFileURL(html).href;
const EJEMPLO = JSON.parse(readFileSync('data/ejemplo.json', 'utf8'));
let browser;

before(async () => {
  execFileSync(process.execPath, ['scripts/build.mjs', 'data/ejemplo.json', html], { stdio: 'pipe' });
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await browser?.close(); rmSync(dir, { recursive: true, force: true }); });

/* Base compartida simulada: misma interfaz que claude.use('db'), 'user' y 'downloads'. */
function baseSimulada({ seed, puede, lento }) {
  const store = {}, subs = {};
  const copia = v => JSON.parse(JSON.stringify(v));
  for (const [c, rows] of Object.entries(seed || {})) if (Array.isArray(rows)) store[c] = new Map(rows.map(({ id, ...r }) => [id, r]));
  const snap = c => ({ docs: [...(store[c] || new Map()).entries()].map(([id, d]) => ({ id, data: () => copia(d) })) });
  const emitir = c => (subs[c] || []).forEach(f => setTimeout(() => f(snap(c)), 0));
  window.__base = { escrituras: 0, descargas: [], escribir(c, id, rec) { (store[c] ||= new Map()).set(id, rec); emitir(c); }, leer: (c, id) => store[c] && store[c].get(id), cuenta: c => (store[c] ? store[c].size : 0) };
  const db = { collection: c => ({
    onSnapshot(cb) { (subs[c] ||= []).push(cb); if (!lento) setTimeout(() => cb(snap(c)), 0); return () => {}; },
    doc: id => ({
      async set(rec) { if (puede === false) throw new Error('permiso denegado'); window.__base.escrituras++; (store[c] ||= new Map()).set(id, copia(rec)); emitir(c); },
      async delete() { if (puede === false) throw new Error('permiso denegado'); store[c] && store[c].delete(id); emitir(c); }
    })
  }) };
  const user = { id: async () => 'u-prueba', can: async () => puede ?? true, profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: 'Persona de prueba' }])) };
  const downloads = { save: async ({ filename, data }) => { window.__base.descargas.push({ filename, texto: await data.text() }); } };
  window.claude = { use: async cap => ({ db, user, downloads })[cap] || null };
}

async function abrir(opts) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  if (opts) await page.addInitScript(baseSimulada, opts);
  await page.goto(URL_APP);
  await page.waitForSelector('#main h2');
  return { page, ctx, errores };
}
const toast = page => page.locator('#toast');
// Cambia de vista y espera a que la navegación y el contenido se hayan redibujado.
async function ir(page, v) {
  await page.evaluate(v => { location.hash = v; }, v);
  await page.waitForFunction(v => document.querySelector('nav a[aria-current="page"]')?.getAttribute('href') === '#' + v, v);
}

test('modo local: carga la demostración sin errores y con indicadores coherentes', async () => {
  const { page, ctx, errores } = await abrir();
  await assert.doesNotReject(page.getByText('Datos de demostración').waitFor());
  const txt = await page.locator('#main').innerText();
  assert.match(txt, /67%/);
  assert.match(txt, /mejor posición vigente: 3/i);
  assert.match(txt, /\$835 M/);
  assert.match(await page.locator('#connText').innerText(), /demostración/);
  for (const v of ['postulaciones', 'listas-espera', 'cartera', 'obligaciones', 'tareas', 'bitacora', 'sesiones', 'convocatorias', 'datos']) {
    await ir(page, v);
  }
  assert.deepEqual(errores, []);
  await ctx.close();
});

test('base compartida vacía: no siembra datos al cargar y permite importar la migración', async () => {
  const { page, ctx, errores } = await abrir({ seed: {} });
  await page.getByText('La base está vacía').waitFor();
  assert.equal(await page.evaluate(() => window.__base.escrituras), 0, 'la carga no escribe datos');
  assert.match(await page.locator('#connText').innerText(), /compartidos con el equipo/);
  await page.locator('#fImp').setInputFiles(resolve('data/ejemplo.json'));
  await page.locator('#bImpOk').click();
  await page.waitForFunction(() => window.__base.cuenta('proyectos') === 13);
  await assert.doesNotReject(toast(page).getByText(/registros importados/).waitFor());
  assert.equal(await page.evaluate(() => window.__base.cuenta('obligaciones')), EJEMPLO.obligaciones.length);
  const p = await page.evaluate(() => window.__base.leer('proyectos', 'DEMO25I01'));
  assert.equal(p.autorId, 'u-prueba'); assert.ok(p.actualizado);
  await page.getByText('Resultado por convocatoria').waitFor();
  assert.deepEqual(errores, []);
  await ctx.close();
});

test('importación con errores no escribe nada', async () => {
  const { page, ctx } = await abrir({ seed: {} });
  const malo = { ...EJEMPLO, tareas: [{ id: 'tx', proyecto: 'NO-EXISTE', tipo: 'Otra', desc: 'x', estado: 'Pendiente' }] };
  await page.locator('#fImp').setInputFiles({ name: 'malo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(malo)) });
  await page.getByText(/No se puede importar: 1 errores/).waitFor();
  assert.equal(await page.locator('#bImpOk').count(), 0);
  assert.equal(await page.evaluate(() => window.__base.escrituras), 0);
  await ctx.close();
});

test('carga masiva por planilla CSV: revisa los cambios antes de guardar', async () => {
  const { page, ctx, errores } = await abrir({ seed: EJEMPLO });
  await ir(page, 'postulaciones');
  const cab = await page.locator('#main thead').textContent();
  assert.match(cab, /Rev\. DGI/); assert.match(cab, /Gestora DITT/);
  await page.getByRole('button', { name: 'Carga masiva' }).click();
  await page.getByText('Descargar plantilla').waitFor();
  const csv = 'ID;Resultado;Posición LE;Gestora DITT\r\nDEMO26F03;Lista de espera;9;Gestora ficticia\r\n';
  await page.locator('#fCsv').setInputFiles({ name: 'resolucion.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByText(/1 postulaciones con cambios \(3 campos\) y 0 nuevas/).waitFor();
  assert.equal(await page.evaluate(() => window.__base.escrituras), 0, 'la revisión no escribe');
  await page.locator('#bCsvOk').click();
  await page.waitForFunction(() => (window.__base.leer('proyectos', 'DEMO26F03') || {}).gestora === 'Gestora ficticia');
  const p = await page.evaluate(() => window.__base.leer('proyectos', 'DEMO26F03'));
  assert.equal(p.estado, 'Lista de espera'); assert.equal(p.posLE, 9);
  // La plantilla trae los datos de la convocatoria; sin cambios no hay nada que guardar.
  await page.getByRole('button', { name: 'Carga masiva' }).click();
  await page.getByRole('button', { name: 'Descargar plantilla' }).click();
  await page.waitForFunction(() => window.__base.descargas.some(d => d.filename.startsWith('plantilla_')));
  const plantilla = await page.evaluate(() => window.__base.descargas.find(d => d.filename.startsWith('plantilla_')).texto);
  await page.locator('#dlg').getByRole('button', { name: 'Cerrar' }).click();
  assert.match(plantilla.split('\r\n')[0], /Nota de corte.*Posiciones de lista de espera ya activadas/);
  await page.locator('#fCsv').setInputFiles({ name: 'plantilla.csv', mimeType: 'text/csv', buffer: Buffer.from(plantilla) });
  await page.getByText(/La planilla no trae cambios/).waitFor();
  assert.equal(await page.locator('#bCsvOk').count(), 0);
  // Activación de lista de espera: postulación y convocatoria en un solo paso.
  await page.locator('#dlg').getByRole('button', { name: 'Cancelar' }).click();
  const act = 'ID;Resultado;Adjudicado por activación de lista de espera;Posiciones de lista de espera ya activadas\r\nDEMO26F01;Adjudicado;Sí;2\r\n';
  await page.locator('#fCsv').setInputFiles({ name: 'activacion.csv', mimeType: 'text/csv', buffer: Buffer.from(act) });
  await page.getByText(/1 convocatorias con cambios/).waitFor();
  await page.locator('#bCsvOk', { hasText: 'Guardar 1 postulaciones y 1 convocatorias' }).click();
  await page.waitForFunction(() => (window.__base.leer('convocatorias', 'fonis-2026') || {}).activadosLE === 2);
  assert.equal((await page.evaluate(() => window.__base.leer('proyectos', 'DEMO26F01'))).origenLE, true);
  // Una planilla con errores no habilita el guardado.
  await page.getByRole('button', { name: 'Carga masiva' }).click();
  await page.locator('#fCsv').setInputFiles({ name: 'mala.csv', mimeType: 'text/csv', buffer: Buffer.from('ID;Resultado\nDEMO26F03;Ganado\n') });
  await page.getByText(/No se puede cargar: 1 errores/).waitFor();
  assert.equal(await page.locator('#bCsvOk').count(), 0);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test('tareas: vencimiento, atraso y fecha de cumplimiento al completar', async () => {
  const { page, ctx, errores } = await abrir({ seed: EJEMPLO });
  await ir(page, 'tareas');
  const main = page.locator('#main');
  await main.getByText(/Abiertas con plazo vencido/).waitFor();
  // Compromiso de sesión vencido: atraso en días y fecha de ingreso tomada de la sesión.
  const t6 = main.locator('tr', { has: page.locator('select[data-id="t6"]') });
  assert.match(await t6.innerText(), /Vence 28-11-2026 · \d+ días de atraso/);
  assert.match(await t6.innerText(), /Ingreso \d{2}-\d{2}-\d{4}/);
  // Completada con reprogramación: plazo original, tiempo de cumplimiento y atraso.
  await page.locator('#tEst').selectOption('todos');
  const t4 = await main.locator('tr', { has: page.locator('select[data-id="t4"]') }).innerText();
  assert.match(t4, /Plazo original 20-06-2026/); assert.match(t4, /Cumplida 05-07-2026 · 34 días · 5 días de atraso/);
  // Filtro de atrasadas.
  await page.locator('#tEst').selectOption('atrasadas');
  await page.waitForFunction(() => !document.querySelector('#main select[data-id="t4"]') && document.querySelector('#main select[data-id="t6"]'));
  const ids = await main.locator('tbody select[data-action-change="estado-tarea"]').evaluateAll(s => s.map(x => x.dataset.id));
  assert.ok(ids.includes('t6')); assert.ok(!ids.includes('t4'));
  // Completar desde el listado registra la fecha de cumplimiento de hoy.
  await page.locator('select[data-id="t6"]').selectOption('Completada');
  await page.waitForFunction(() => (window.__base.leer('tareas', 't6') || {}).estado === 'Completada');
  const t = await page.evaluate(() => window.__base.leer('tareas', 't6'));
  const hoy = await page.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  assert.equal(t.cumplida, hoy); assert.equal(t.plazoOriginal, '2026-11-28');
  assert.deepEqual(errores, []);
  await ctx.close();
});

test('ficha del proyecto: ciclo de vida, repostulación vinculada y foco al cerrar', async () => {
  const { page, ctx } = await abrir();
  await ir(page, 'listas-espera');
  const fila = page.locator('tr[data-id="DEMO26F01"]');
  await fila.focus(); await page.keyboard.press('Enter');
  const ficha = page.locator('#pdlg');
  await ficha.getByText('Repostulación de').waitFor();
  assert.match(await ficha.innerText(), /DEMO25F07 · FONIS 2025/);
  await ficha.getByRole('button', { name: /DEMO25F07/ }).click();
  await page.locator('#pdTitle', { hasText: 'DEMO25F07' }).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#pdlg').open);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.id), 'DEMO26F01');
  await ctx.close();
});

test('adjudicar una postulación la lleva a la cartera con fase «Por iniciar»', async () => {
  const { page, ctx } = await abrir();
  await ir(page, 'postulaciones');
  await page.locator('tr[data-id="DEMO26F03"]').click();
  await page.locator('#pdlg').getByRole('button', { name: 'Editar proyecto' }).click();
  await page.locator('#f_estado').selectOption('Adjudicado');
  await page.locator('#f_monto').fill('80000000');
  await page.locator('#frm button[type=submit]').click();
  await toast(page).getByText('Cambios guardados').waitFor();
  await page.keyboard.press('Escape');
  await ir(page, 'cartera');
  const fila = page.locator('tr[data-id="DEMO26F03"]');
  await fila.waitFor();
  assert.match(await fila.innerText(), /Por iniciar/);
  await ctx.close();
});

test('edición concurrente: el segundo guardado se rechaza sin sobrescribir', async () => {
  const { page, ctx } = await abrir({ seed: EJEMPLO });
  await ir(page, 'cartera');
  await page.locator('tr[data-id="DEMO25I01"]').click();
  await page.locator('#pdlg').getByRole('button', { name: 'Editar proyecto' }).click();
  await page.locator('#f_obs').fill('Cambio de quien llegó tarde');
  await page.evaluate(() => { const r = window.__base.leer('proyectos', 'DEMO25I01'); window.__base.escribir('proyectos', 'DEMO25I01', { ...r, obs: 'Cambio de otra persona', actualizado: '2026-12-11T10:00:00Z' }); });
  await page.waitForTimeout(50);
  await page.locator('#frm button[type=submit]').click();
  await toast(page).getByText(/Otra persona modificó este registro/).waitFor();
  assert.equal((await page.evaluate(() => window.__base.leer('proyectos', 'DEMO25I01'))).obs, 'Cambio de otra persona');
  await ctx.close();
});

test('eliminar exige confirmación y se bloquea si hay registros asociados', async () => {
  const { page, ctx } = await abrir({ seed: EJEMPLO });
  await ir(page, 'cartera');
  await page.locator('tr[data-id="DEMO25I03"]').click();
  const b = page.locator('#pdlg').getByRole('button', { name: 'Eliminar' });
  await b.click();
  await page.locator('#pdlg').getByRole('button', { name: 'Confirmar eliminación' }).click();
  await toast(page).getByText(/registros asociados/).waitFor();
  assert.ok(await page.evaluate(() => window.__base.leer('proyectos', 'DEMO25I03')));
  await ctx.close();
});

test('historial registra autoría por identificador y muestra el nombre del perfil', async () => {
  const { page, ctx } = await abrir({ seed: EJEMPLO });
  await ir(page, 'obligaciones');
  await page.locator('button[data-action="estado-obl"][data-id="o2"][data-v="Realizado"]').click();
  await toast(page).getByText('Estado actualizado: Realizado').waitFor();
  await ir(page, 'datos');
  await page.getByText('Persona de prueba').first().waitFor();
  const h = await page.evaluate(() => window.__base.cuenta('historial'));
  assert.equal(h, 1);
  await ctx.close();
});

test('CSV neutraliza fórmulas y el texto con etiquetas no se ejecuta', async () => {
  const seed = JSON.parse(JSON.stringify(EJEMPLO));
  seed.proyectos.find(p => p.id === 'DEMO26T01').titulo = '<img src=x onerror="window.__xss=1">Título con etiqueta';
  const { page, ctx } = await abrir({ seed });
  await ir(page, 'postulaciones');
  await page.getByText('<img src=x onerror="window.__xss=1">Título con etiqueta').waitFor();
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  await page.locator('button[data-action="csv"][data-que="postulaciones"]').click();
  await page.waitForFunction(() => window.__base.descargas.length === 1);
  const { filename, texto } = await page.evaluate(() => window.__base.descargas[0]);
  assert.match(filename, /\.csv$/);
  assert.ok(texto.includes(`"'=HYPERLINK(""https://ejemplo.invalid""`));
  assert.ok(texto.includes(`"'+caso de prueba`));
  await ctx.close();
});

test('solo lectura y carga pendiente bloquean la edición', async () => {
  const lectura = await abrir({ seed: EJEMPLO, puede: false });
  await lectura.page.getByText('solo lectura').waitFor();
  await ir(lectura.page, 'tareas');
  await lectura.page.locator('select[data-action-change="estado-tarea"]').first().waitFor();
  assert.equal(await lectura.page.locator('select[data-action-change="estado-tarea"]:not([disabled])').count(), 0);
  assert.equal(await lectura.page.getByRole('button', { name: /^Agregar/ }).count(), 0);
  await lectura.ctx.close();

  const lenta = await abrir({ seed: EJEMPLO, lento: true });
  await lenta.page.getByText('Cargando datos compartidos').waitFor();
  assert.equal(await lenta.page.getByRole('button', { name: /^Agregar|Importar/ }).count(), 0);
  assert.equal(await lenta.page.evaluate(() => window.__base.escrituras), 0);
  await lenta.ctx.close();
});

test('vista móvil sin desborde horizontal de la página', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(URL_APP + '#cartera');
  await page.waitForSelector('#main h2');
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(w <= 392, `ancho de página ${w}`);
  await ctx.close();
});
