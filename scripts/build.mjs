// Compila src/ + un archivo de datos en un único HTML autocontenido.
// Uso: node scripts/build.mjs [datos.json] [salida.html]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { cargarReglas } from './reglas-node.mjs';

const raiz = resolve(dirname(new URL(import.meta.url).pathname), '..');
const datos = resolve(process.argv[2] || `${raiz}/data/ejemplo.json`);
const salida = resolve(process.argv[3] || `${raiz}/dist/index.html`);
const leer = p => readFileSync(resolve(raiz, p), 'utf8');

const estado = JSON.parse(readFileSync(datos, 'utf8'));
const { errores, avisos } = cargarReglas().validarEstado(estado);
if (errores.length) {
  console.error(`✖ ${errores.length} errores en ${datos}:`);
  errores.slice(0, 20).forEach(e => console.error('  - ' + e));
  process.exit(1);
}

const css = leer('src/styles.css'), reglas = leer('src/reglas.js'), app = leer('src/app.js');
for (const [n, s] of [['styles.css', css], ['reglas.js', reglas], ['app.js', app]]) {
  if (/<\/(script|style)/i.test(s)) { console.error(`✖ ${n} contiene una etiqueta de cierre que rompería el HTML`); process.exit(1); }
}
const json = JSON.stringify(estado).replace(/</g, '\\u003c');
// split/join evita que los patrones $& de String.replace alteren el contenido
const html = leer('src/template.html')
  .split('/*@@CSS@@*/').join(css)
  .split('/*@@REGLAS@@*/').join(reglas)
  .split('/*@@APP@@*/').join(app)
  .split('@@ESTADO@@').join(json);

mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, html);
console.log(`✔ ${salida} (${(html.length / 1024).toFixed(1)} KB) · ${estado.proy.length} postulaciones · ${avisos.length} avisos de calidad`);
