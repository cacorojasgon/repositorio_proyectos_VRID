// Función de Vercel: todas las rutas /api/* llegan aquí (ver rewrites en vercel.json).
import { crearNucleo, configAcceso } from '../servidor/nucleo.mjs';
import { baseNeon } from '../servidor/neon.mjs';
import { identidadClerk } from '../servidor/clerk.mjs';
import { variable } from '../servidor/entorno.mjs';

let manejar = null;
function nucleo() {
  if (!manejar) {
    const id = identidadClerk(process.env);
    manejar = crearNucleo({ db: baseNeon(variable(process.env, 'DATABASE_URL', 'POSTGRES_URL')), autenticar: id.autenticar, perfiles: id.perfiles, acceso: configAcceso(process.env) });
  }
  return manejar;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let m;
  try { m = nucleo(); } catch (e) { console.error('[api] configuración', e.message); res.status(503).json({ motivo: 'El servidor no está configurado: ' + e.message }); return; }
  const url = new URL(req.url, 'http://x');
  // La reescritura entrega la ruta en ?ruta=; si la plataforma conserva la URL original, se toma del camino.
  const ruta = '/' + String(url.searchParams.get('ruta') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+/, '').replace(/^index\/?/, '');
  url.searchParams.delete('ruta');
  const r = await m({ metodo: req.method, ruta, query: Object.fromEntries(url.searchParams), cabeceras: req.headers, cuerpo: req.body });
  for (const [k, v] of Object.entries(r.cabeceras)) res.setHeader(k, v);
  if (r.cuerpo === null) { res.status(r.estado).end(); return; }
  res.status(r.estado).json(r.cuerpo);
}
