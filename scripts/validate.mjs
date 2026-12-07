// Valida uno o más archivos de estado. Uso: node scripts/validate.mjs data/ejemplo.json [otro.json ...]
import { readFileSync } from 'node:fs';
import { cargarReglas } from './reglas-node.mjs';

const R = cargarReglas();
const archivos = process.argv.slice(2);
if (!archivos.length) { console.error('Indica al menos un archivo JSON'); process.exit(2); }
let fallo = false;
for (const f of archivos) {
  let S;
  try { S = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { console.error(`✖ ${f}: JSON ilegible (${e.message})`); fallo = true; continue; }
  const { errores, avisos } = R.validarEstado(S);
  console.log(`${errores.length ? '✖' : '✔'} ${f}: ${errores.length} errores, ${avisos.length} avisos`);
  errores.forEach(e => console.log('  error  ' + e));
  avisos.forEach(a => console.log(`  aviso  ${a.proy ?? 'general'}: ${a.msg}`));
  if (errores.length) fallo = true;
}
process.exit(fallo ? 1 : 0);
