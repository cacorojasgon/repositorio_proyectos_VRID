// Pruebas de interacción real con Chromium (Playwright). Compila data/ejemplo.json en un HTML temporal.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

// Usa la dependencia local (npm install) o, si no existe, la instalación global de Playwright.
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));

const dir = mkdtempSync(join(tmpdir(), 'seg-e2e-'));
const html = join(dir, 'index.html');
const URL_APP = pathToFileURL(html).href;
let browser;

before(async () => {
  execFileSync(process.execPath, ['scripts/build.mjs', 'data/ejemplo.json', html], { stdio: 'pipe' });
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await browser?.close(); rmSync(dir, { recursive: true, force: true }); });

async function abrir({ claude, storage } = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  if (claude) await page.addInitScript(claude);
  if (storage) await page.addInitScript(storage);
  await page.goto(URL_APP);
  return { page, ctx, errores };
}

test('carga sin errores y KPIs coherentes', async () => {
  const { page, ctx, errores } = await abrir();
  const kpis = await page.locator('.kpis').innerText();
  assert.match(kpis, /mejor posición: 3/);
  assert.doesNotMatch(kpis, /Infinity|NaN|undefined/);
  assert.match(kpis, /1 registradas que no se enviaron/);
  assert.match(await page.locator('.dq').innerText(), /Lista de espera sin posición/);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test('sin lista de espera en el filtro la mejor posición es «—» (antes Infinity)', async () => {
  const { page, ctx } = await abrir();
  await page.click('button[data-f="estado"][data-v="Adjudicado"]');
  assert.match(await page.locator('.kpis').innerText(), /mejor posición: —/);
  assert.equal(await page.getAttribute('button[data-f="estado"][data-v="Adjudicado"]', 'aria-pressed'), 'true');
  await ctx.close();
});

test('filas accesibles por teclado y foco devuelto al cerrar', async () => {
  const { page, ctx } = await abrir();
  await page.click('[data-tab="postulaciones"]');
  const fila = page.locator('tr.ck').first();
  await fila.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role=dialog]');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('role')), 'dialog');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[role=dialog]').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.matches('tr.ck')), true);
  await ctx.close();
});

test('validación del formulario conserva lo escrito', async () => {
  const { page, ctx } = await abrir();
  await page.click('[data-tab="postulaciones"]');
  await page.locator('tr.ck').first().click();
  await page.fill('#fp [name=monto]', '-5');
  await page.click('#fp button[type=submit]');
  await page.waitForSelector('.toast');
  assert.match(await page.locator('.toast').last().innerText(), /negativo/);
  assert.equal(await page.inputValue('#fp [name=monto]'), '-5');
  await ctx.close();
});

test('CSV neutraliza fórmulas', async () => {
  const { page, ctx } = await abrir();
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#bCsv')]);
  const txt = readFileSync(await d.path(), 'utf8');
  assert.match(txt, /"'=HYPERLINK/);
  assert.match(txt, /Revisora DGI/);
  await ctx.close();
});

test('borrador obsoleto no se aplica y queda descargable', async () => {
  const storage = `localStorage.setItem('seguimientoID:v2:' + location.pathname, JSON.stringify({base:'00000000',estado:{conv:[],proy:[],acc:[]}}))`;
  const { page, ctx } = await abrir({ storage });
  await page.waitForSelector('.toast');
  assert.match(await page.locator('.toast').innerText(), /versión anterior/);
  assert.equal(await page.isVisible('#bDraft'), true);
  assert.match(await page.locator('.kpis').innerText(), /Postulaciones enviadas\s*9/i);
  await ctx.close();
});

const mockClaude = modo => `window.__pub=[];window.claude={use:n=>n==='artifact'?Promise.resolve({publish:h=>{${modo === 'conflict' ? "return Promise.reject({code:'conflict'})" : 'window.__pub.push(h);return Promise.resolve()'}}}):Promise.reject(new Error('no'))}`;

test('guardar publica HTML con el estado nuevo y se puede volver a leer', async () => {
  const { page, ctx, errores } = await abrir({ claude: mockClaude('ok') });
  await page.click('[data-tab="acciones"]');
  await page.selectOption('select[data-ae="a2"]', 'Completada');
  await page.click('#bSave');
  await page.waitForFunction(() => window.__pub.length === 1);
  const pub = await page.evaluate(() => window.__pub[0]);
  const S = JSON.parse(pub.match(/<script type="application\/json" id="state">([\s\S]*?)<\/script>/)[1]);
  assert.equal(S.acc.find(a => a.id === 'a2').estado, 'Completada');
  assert.equal(await page.isDisabled('#bSave'), true);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test('conflicto de versiones bloquea el guardado y lo informa', async () => {
  const { page, ctx } = await abrir({ claude: mockClaude('conflict') });
  await page.click('[data-tab="acciones"]');
  await page.selectOption('select[data-ae="a2"]', 'Completada');
  await page.click('#bSave');
  await page.waitForSelector('text=Conflicto de versiones');
  assert.equal(await page.isDisabled('#bSave'), true);
  await ctx.close();
});

test('descartar cambios restaura la versión publicada', async () => {
  const { page, ctx } = await abrir();
  await page.click('[data-tab="acciones"]');
  await page.selectOption('select[data-ae="a2"]', 'Completada');
  await page.reload();
  assert.match(await page.locator('#st').innerText(), /Cambios sin guardar/);
  await page.click('#bDesc'); await page.click('#bDesc');
  assert.match(await page.locator('#st').innerText(), /Actualizado/);
  await ctx.close();
});

test('importar JSON inválido no altera los datos', async () => {
  const { page, ctx } = await abrir();
  await page.setInputFiles('#fImp', { name: 'malo.json', mimeType: 'application/json', buffer: Buffer.from('{"conv":[],"proy":[{"id":"x"}],"acc":[]}') });
  await page.waitForSelector('.toast');
  assert.match(await page.locator('.toast').innerText(), /No se importó/);
  assert.match(await page.locator('#st').innerText(), /Actualizado/);
  await ctx.close();
});
