// Carga del cliente de Clerk en la página compilada para Vercel, con Clerk simulado en la red:
// deben pedirse los dos paquetes (sesión y formularios) desde el dominio de la instancia, respetando la CSP,
// y los formularios deben entregarse a clerk.load como ui.ClerkUI.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { iniciarServidorLocal } from '../servidor/local.mjs';

const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));
const HOST = 'ejemplo.clerk.accounts.dev';
const PK = 'pk_test_' + Buffer.from(HOST + '$').toString('base64');
const dir = mkdtempSync(join(tmpdir(), 'seg-clerk-'));
const html = join(dir, 'index.html');
let browser, srv;

before(async () => {
  execFileSync(process.execPath, ['scripts/build.mjs', '--sin-demo', html, '--vercel'], { stdio: 'pipe', env: { ...process.env, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: PK } });
  srv = await iniciarServidorLocal({ html, env: {} });
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await browser?.close(); await srv?.cerrar(); rmSync(dir, { recursive: true, force: true }); });

// Clerk simulado: clerk-js exige ui.ClerkUI para montar formularios, como la versión real.
const CLERK_JS = `window.Clerk = { user: null, async load(o) { this.ui = o && o.ui && o.ui.ClerkUI; this.idioma = o && o.localization && o.localization.locale; },
  mountSignIn(n) { if (!this.ui) throw new Error('componentes no disponibles'); n.innerHTML = '<form id="clerk-signin" lang="' + this.idioma + '">Formulario</form>'; },
  mountUserButton() {} };`;
const CLERK_UI = 'window.__internal_ClerkUICtor = class { static version = "1.0.0"; };';

async function abrir(rutas) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errores = [], pedidos = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  await page.route(`https://${HOST}/**`, r => { const u = r.request().url(); pedidos.push(u); const cuerpo = rutas(u); return cuerpo === null ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: cuerpo, headers: { 'access-control-allow-origin': '*' } }); });
  await page.goto(srv.url);
  return { page, errores, pedidos };
}

test('sin sesión carga clerk-js y ui desde la instancia y muestra el formulario de ingreso en español', async () => {
  const { page, errores, pedidos } = await abrir(u => u.includes('/clerk-js@') ? CLERK_JS : u.includes('/ui@') ? CLERK_UI : '');
  await page.waitForSelector('#clerk-signin');
  assert.equal(await page.getAttribute('#clerk-signin', 'lang'), 'es-MX');
  assert.equal(await page.textContent('#connText'), 'Ingresa con tu cuenta para ver los datos');
  assert.ok(pedidos.some(u => u.endsWith('/npm/@clerk/clerk-js@6/dist/clerk.browser.js')));
  assert.ok(pedidos.some(u => u.endsWith('/npm/@clerk/ui@1/dist/ui.browser.js')));
  assert.deepEqual(errores, []);
  await page.context().close();
});

test('si el paquete de formularios no carga, la página lo informa', async () => {
  const { page } = await abrir(u => u.includes('/clerk-js@') ? CLERK_JS : null);
  await page.waitForSelector('.banner');
  assert.match(await page.textContent('#main'), /No fue posible cargar el servicio de identidad/);
  await page.context().close();
});
