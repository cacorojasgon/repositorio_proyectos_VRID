// Compila src/ en un único HTML.
// Uso: node scripts/build.mjs [demo.json|--sin-demo] [salida.html] [--servidor|--pruebas-servidor]
//  - Con un archivo de datos, lo incrusta como demostración: solo se muestra en modo local.
//  - --sin-demo: la página parte vacía (artefacto con datos reales en la base compartida).
//  - --servidor: despliegue propio (Vercel). Requiere la clave pública de Clerk en
//    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY o CLERK_PUBLISHABLE_KEY (con o sin prefijo); agrega una política de seguridad
//    de contenido que solo admite la API propia y el dominio de Clerk.
//  - --pruebas-servidor: como --servidor, con identidad simulada (solo para pruebas locales).
//  - --vercel: despliegue por etapas. Según MODO_DESPLIEGUE (demostracion | servidor | auto, por omisión
//    auto) compila en modo servidor o, si aún no hay clave de Clerk, en modo demostración con los datos
//    de ejemplo, que quedan solo en el navegador. Con MODO_DESPLIEGUE=servidor, la falta de clave es error.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { cargarReglas } from './reglas-node.mjs';
import { variable, nombresPresentes } from '../servidor/entorno.mjs';

const raiz = resolve(dirname(new URL(import.meta.url).pathname), '..');
const banderas = process.argv.slice(2).filter(a => a.startsWith('--') && a !== '--sin-demo');
const pos = process.argv.slice(2).filter(a => !banderas.includes(a));
const arg = pos[0] || `${raiz}/data/ejemplo.json`;
const salida = resolve(pos[1] || `${raiz}/dist/index.html`);
const leer = p => readFileSync(resolve(raiz, p), 'utf8');
const falla = m => { console.error('✖ ' + m); process.exit(1); };

// Despliegue por etapas en Vercel: decide si la página usa el servidor o queda en demostración.
let servidor = banderas.includes('--servidor'), fuenteDemo = arg;
if (banderas.includes('--vercel')) {
  const modo = String(process.env.MODO_DESPLIEGUE || 'auto').trim().toLowerCase();
  if (!['auto', 'demostracion', 'servidor'].includes(modo)) falla(`MODO_DESPLIEGUE debe ser demostracion, servidor o auto (es «${modo}»).`);
  const hayClerk = !!variable(process.env, 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_PUBLISHABLE_KEY');
  servidor = modo === 'servidor' || (modo === 'auto' && hayClerk);
  if (servidor) fuenteDemo = '--sin-demo';
  else {
    fuenteDemo = `${raiz}/data/ejemplo.json`;
    console.log(`ℹ Etapa de demostración (MODO_DESPLIEGUE=${modo}${hayClerk ? '' : ', sin clave de Clerk'}): la página usa los datos de ejemplo y no escribe en el servidor.`);
  }
}

let demo = null;
if (fuenteDemo !== '--sin-demo') {
  demo = JSON.parse(readFileSync(resolve(fuenteDemo), 'utf8'));
  const { errores } = cargarReglas().validarConjunto(demo, null);
  if (errores.length) falla(`${errores.length} errores en ${fuenteDemo}:\n  - ` + errores.slice(0, 20).join('\n  - '));
}

let config = null, csp = '';
if (servidor) {
  const pk = variable(process.env, 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_PUBLISHABLE_KEY');
  const m = pk.match(/^pk_(test|live)_(.+)$/);
  if (!m) {
    const vistas = nombresPresentes(process.env, 'CLERK');
    falla((pk ? 'La clave pública de Clerk no empieza con pk_test_ ni pk_live_.' : 'Falta la clave pública de Clerk (NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY).') +
      ` Entorno de Vercel: ${process.env.VERCEL_ENV || 'local'}. Variables con CLERK disponibles en la compilación: ${vistas.length ? vistas.join(', ') : 'ninguna'}.` +
      ' Conecta Clerk al proyecto en Vercel para este entorno y vuelve a desplegar.');
  }
  const host = Buffer.from(m[2], 'base64').toString('utf8').replace(/\$$/, '');
  if (!/^[a-z0-9.-]+$/i.test(host)) falla('La clave pública de Clerk no tiene el formato esperado.');
  // Textos del formulario de ingreso en español latinoamericano; se incrustan porque Clerk no publica las traducciones en su CDN.
  const { esMX } = await import('@clerk/localizations/es-MX');
  config = { api: '/api', clerk: { publishableKey: pk, host, version: process.env.CLERK_JS_VERSION || '6', uiVersion: process.env.CLERK_UI_VERSION || '1', localization: esMX } };
  csp = [`default-src 'none'`, `script-src 'unsafe-inline' https://${host} https://challenges.cloudflare.com https://cdn.protect.clerk.com`, `style-src 'unsafe-inline'`,
    `img-src 'self' data: blob: https://img.clerk.com`, `connect-src 'self' https://${host} https://cdn.protect.clerk.com`, `frame-src https://challenges.cloudflare.com`,
    `worker-src 'self' blob:`, `font-src 'self' data:`, `base-uri 'none'`, `form-action 'self'`].join('; ');
} else if (banderas.includes('--pruebas-servidor')) {
  config = { api: '/api', pruebas: true };
  csp = `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'`;
} else if (banderas.includes('--vercel')) {
  // Demostración publicada: sin conexiones externas.
  csp = `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'`;
}

const partes = { 'styles.css': leer('src/styles.css'), 'reglas.js': leer('src/reglas.js'), 'store.js': leer('src/store.js'), 'app.js': leer('src/app.js') };
for (const [n, s] of Object.entries(partes)) if (/<\/(script|style)/i.test(s)) falla(`${n} contiene una etiqueta de cierre que rompería el HTML`);
const json = v => (v ? JSON.stringify(v).replace(/</g, '\\u003c') : 'null');
// split/join evita que los patrones $& de String.replace alteren el contenido
const html = leer('src/template.html')
  .split('@@CSP@@').join(csp ? `<meta http-equiv="Content-Security-Policy" content="${csp}">` : '')
  .split('/*@@CSS@@*/').join(partes['styles.css'])
  .split('/*@@REGLAS@@*/').join(partes['reglas.js'])
  .split('/*@@STORE@@*/').join(partes['store.js'])
  .split('/*@@APP@@*/').join(partes['app.js'])
  .split('@@DEMO@@').join(json(demo))
  .split('@@CONFIG@@').join(json(config));

mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, html);
const modo = config ? (config.pruebas ? 'servidor de pruebas' : `servidor con Clerk (${config.clerk.host})`) : banderas.includes('--vercel') ? 'Vercel, etapa de demostración' : 'artefacto o modo local';
console.log(`✔ ${salida} (${(html.length / 1024).toFixed(1)} KB) · ${modo} · ${demo ? `demostración con ${demo.proyectos.length} proyectos` : 'sin datos de demostración'}`);
