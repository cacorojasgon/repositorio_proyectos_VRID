// Servidor local con la misma API que el despliegue en Vercel, para desarrollo y pruebas.
// Base: PGlite (Postgres en memoria). Identidad simulada: token «prueba:<id>[:<rol>[:<correo>]]».
// Nunca se usa en producción: la función de Vercel (api/index.js) solo acepta sesiones de Clerk.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { crearNucleo, configAcceso } from './nucleo.mjs';

export function basePGlite() {
  const pg = new PGlite();
  return {
    pg,
    consulta: async (texto, valores) => (await pg.query(texto, valores)).rows,
    transaccion: pasos => pg.transaction(async tx => { for (const p of pasos) await tx.query(p.texto, p.valores); })
  };
}
export function identidadPrueba() {
  return {
    async autenticar(token) {
      const [pref, id, rol, correo] = token.split(':');
      if (pref !== 'prueba' || !id) return null;
      return { id, nombre: 'Persona ' + id, correo: correo || id + '@unab.cl', rol: rol || 'editor' };
    },
    async perfiles(ids) { return Object.fromEntries(ids.map(i => [i, { name: 'Persona ' + i }])); }
  };
}
export async function iniciarServidorLocal({ html, puerto = 0, env = {} }) {
  const db = basePGlite(), id = identidadPrueba();
  const manejar = crearNucleo({ db, autenticar: id.autenticar, perfiles: id.perfiles, acceso: configAcceso(env) });
  const pagina = readFileSync(html);
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    if (!url.pathname.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(pagina); return; }
    let cuerpo = '';
    for await (const c of req) cuerpo += c;
    const r = await manejar({ metodo: req.method, ruta: url.pathname.slice(4), query: Object.fromEntries(url.searchParams), cabeceras: req.headers, cuerpo: cuerpo ? JSON.parse(cuerpo) : undefined });
    res.writeHead(r.estado, { 'Content-Type': 'application/json', ...r.cabeceras });
    res.end(r.cuerpo === null ? '' : JSON.stringify(r.cuerpo));
  });
  await new Promise(ok => srv.listen(puerto, ok));
  return { url: `http://localhost:${srv.address().port}`, db, cerrar: () => new Promise(ok => srv.close(ok)) };
}

// Uso directo: node servidor/local.mjs [pagina.html] [puerto]
if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await iniciarServidorLocal({ html: process.argv[2] || 'dist/pruebas/index.html', puerto: +(process.argv[3] || 3000) });
  console.log(`Servidor local en ${s.url} (identidad simulada; datos en memoria)`);
}
