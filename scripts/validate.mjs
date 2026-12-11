// Valida un conjunto de datos (exportación JSON de la herramienta o resultado de la migración).
// Uso: node scripts/validate.mjs datos.json [AAAA-MM-DD]
import { readFileSync } from 'node:fs';
import { cargarReglas } from './reglas-node.mjs';

const R = cargarReglas();
const archivo = process.argv[2];
if (!archivo) { console.error('Uso: node scripts/validate.mjs datos.json [AAAA-MM-DD]'); process.exit(2); }
const hoy = process.argv[3] || new Date().toISOString().slice(0, 10);
const D = JSON.parse(readFileSync(archivo, 'utf8'));
const { errores, avisos } = R.validarConjunto(D, hoy);
const n = R.COLS.map(c => `${(D[c] || []).length} ${c}`).join(' · ');
if (errores.length) { console.error(`✖ ${errores.length} errores en ${archivo}`); errores.forEach(e => console.error('  - ' + e)); process.exit(1); }
console.log(`✔ ${archivo}: 0 errores · ${avisos.length} avisos de calidad (al ${hoy})\n  ${n}`);
avisos.forEach(a => console.log(`  · ${a.proy ? a.proy + ': ' : ''}${a.msg}`));
