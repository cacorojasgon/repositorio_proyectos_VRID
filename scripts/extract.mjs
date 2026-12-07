// Extrae el estado JSON embebido en un HTML publicado del artefacto.
// Uso: node scripts/extract.mjs artefacto.html salida.json
import { readFileSync, writeFileSync } from 'node:fs';

const [entrada, salida] = process.argv.slice(2);
if (!entrada || !salida) { console.error('Uso: node scripts/extract.mjs artefacto.html salida.json'); process.exit(2); }
const m = readFileSync(entrada, 'utf8').match(/<script type="application\/json" id="state">([\s\S]*?)<\/script>/);
if (!m) { console.error('✖ No se encontró el bloque <script id="state">'); process.exit(1); }
const estado = JSON.parse(m[1]);
writeFileSync(salida, JSON.stringify(estado, null, 1) + '\n');
console.log(`✔ ${salida}: ${estado.proy?.length ?? 0} postulaciones, ${estado.acc?.length ?? 0} acciones`);
