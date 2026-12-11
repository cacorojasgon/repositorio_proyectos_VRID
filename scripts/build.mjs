// Compila src/ en un único HTML autocontenido.
// Uso: node scripts/build.mjs [demo.json|--sin-demo] [salida.html]
//  - Con un archivo de datos, lo incrusta como demostración: solo se muestra cuando la página
//    no tiene base compartida y el navegador no guarda datos propios.
//  - Con --sin-demo, la página parte vacía (versión para publicar con datos reales en la base).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { cargarReglas } from './reglas-node.mjs';

const raiz = resolve(dirname(new URL(import.meta.url).pathname), '..');
const arg = process.argv[2] || `${raiz}/data/ejemplo.json`;
const salida = resolve(process.argv[3] || `${raiz}/dist/index.html`);
const leer = p => readFileSync(resolve(raiz, p), 'utf8');

let demo = null;
if (arg !== '--sin-demo') {
  demo = JSON.parse(readFileSync(resolve(arg), 'utf8'));
  const { errores } = cargarReglas().validarConjunto(demo, null);
  if (errores.length) {
    console.error(`✖ ${errores.length} errores en ${arg}:`);
    errores.slice(0, 20).forEach(e => console.error('  - ' + e));
    process.exit(1);
  }
}

const partes = { 'styles.css': leer('src/styles.css'), 'reglas.js': leer('src/reglas.js'), 'store.js': leer('src/store.js'), 'app.js': leer('src/app.js') };
for (const [n, s] of Object.entries(partes)) {
  if (/<\/(script|style)/i.test(s)) { console.error(`✖ ${n} contiene una etiqueta de cierre que rompería el HTML`); process.exit(1); }
}
const json = demo ? JSON.stringify(demo).replace(/</g, '\\u003c') : 'null';
// split/join evita que los patrones $& de String.replace alteren el contenido
const html = leer('src/template.html')
  .split('/*@@CSS@@*/').join(partes['styles.css'])
  .split('/*@@REGLAS@@*/').join(partes['reglas.js'])
  .split('/*@@STORE@@*/').join(partes['store.js'])
  .split('/*@@APP@@*/').join(partes['app.js'])
  .split('@@DEMO@@').join(json);

mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, html);
console.log(`✔ ${salida} (${(html.length / 1024).toFixed(1)} KB) · ${demo ? `demostración con ${demo.proyectos.length} proyectos` : 'sin datos de demostración'}`);
