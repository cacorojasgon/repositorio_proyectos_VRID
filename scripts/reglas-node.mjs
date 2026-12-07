// Carga src/reglas.js (script de navegador) en un contexto aislado de Node.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import vm from 'node:vm';

export function cargarReglas() {
  const raiz = resolve(dirname(new URL(import.meta.url).pathname), '..');
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(resolve(raiz, 'src/reglas.js'), 'utf8'), ctx, { filename: 'src/reglas.js' });
  return ctx.Reglas;
}
