// Lectura de variables de entorno tolerante a prefijos: las integraciones del Marketplace de Vercel
// permiten conectar un recurso con un prefijo (por ejemplo STORAGE_DATABASE_URL o CLERK1_CLERK_SECRET_KEY).

// Valor de la primera variable que se llame exactamente como uno de los nombres, o que termine en _nombre.
export function variable(env, ...nombres) {
  for (const n of nombres) if (env[n]) return env[n];
  const claves = Object.keys(env).sort();
  for (const n of nombres) {
    const k = claves.find(c => c.endsWith('_' + n) && env[c]);
    if (k) return env[k];
  }
  return '';
}

// Solo nombres (nunca valores) de las variables que contienen alguno de los fragmentos: para diagnosticar.
export function nombresPresentes(env, ...fragmentos) {
  return Object.keys(env).filter(k => fragmentos.some(f => k.includes(f)) && env[k]).sort();
}
