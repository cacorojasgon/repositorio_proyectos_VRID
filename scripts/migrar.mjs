// Une las dos herramientas anteriores en un conjunto de datos para importar en la herramienta consolidada.
// Uso:
//   node scripts/migrar.mjs --postulaciones <html|json> --cartera <html> [--cartera-db <json>] [--salida <json>]
// --cartera-db: exportación de las colecciones de la base de la herramienta de cartera
//   ({obligaciones:[], alertas:[], riesgos:[], bitacora:[], seguimiento:[], proyectos:[], listaespera:[], cartera:[]}).
// La salida por defecto queda en data/privado/ (excluida de git): contiene datos reales.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { leerPostulaciones, convertirPostulaciones, leerCartera, convertirCartera, unir } from './migracion.mjs';
import { cargarReglas } from './reglas-node.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? a.concat([[x.slice(2), arr[i + 1]]]) : a), []));
if (!args.postulaciones && !args.cartera) { console.error('Indica al menos --postulaciones o --cartera'); process.exit(2); }
const raiz = resolve(dirname(new URL(import.meta.url).pathname), '..');
const salida = resolve(args.salida || `${raiz}/data/privado/consolidado.json`);
const conjuntos = [];
if (args.postulaciones) conjuntos.push(convertirPostulaciones(leerPostulaciones(readFileSync(args.postulaciones, 'utf8'))));
if (args.cartera) conjuntos.push(convertirCartera(leerCartera(readFileSync(args.cartera, 'utf8')), args['cartera-db'] ? JSON.parse(readFileSync(args['cartera-db'], 'utf8')) : null));
const { datos, notas } = unir(...conjuntos);
const R = cargarReglas();
const { errores, avisos } = R.validarConjunto(datos, new Date().toISOString().slice(0, 10));
mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, JSON.stringify({ version: 3, ...datos }, null, 1));
console.log(`✔ ${salida}\n  ${R.COLS.map(c => `${datos[c].length} ${c}`).join(' · ')}`);
notas.forEach(n => console.log('  · ' + n));
console.log(`  ${avisos.length} avisos de calidad (revisar con scripts/validate.mjs)`);
if (errores.length) { console.error(`✖ ${errores.length} errores: no importar sin corregir`); errores.slice(0, 20).forEach(e => console.error('  - ' + e)); process.exit(1); }
