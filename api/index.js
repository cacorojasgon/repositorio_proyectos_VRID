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

// Estado de la conexión por etapas: solo dice qué piezas están configuradas y si la base responde.
// No requiere sesión ni revela valores; el despliegue queda tras la protección de Vercel.
async function estado() {
  const url = variable(process.env, 'DATABASE_URL', 'POSTGRES_URL');
  let base = 'falta';
  if (url) {
    try { await baseNeon(url).consulta('select 1', []); base = 'conectada'; }
    catch (e) { console.error('[api] estado de la base', e.message); base = 'error'; }
  }
  const identidad = variable(process.env, 'CLERK_SECRET_KEY') ? 'configurada' : 'falta';
  const pagina = variable(process.env, 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_PUBLISHABLE_KEY') ? 'con clave pública de Clerk' : 'sin clave pública de Clerk';
  return { base, identidad, pagina, modo: process.env.MODO_DESPLIEGUE || 'auto', entorno: process.env.VERCEL_ENV || 'local' };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const camino = new URL(req.url, 'http://x');
  if (req.method === 'GET' && (camino.searchParams.get('ruta') === 'estado' || camino.pathname === '/api/estado')) { res.status(200).json(await estado()); return; }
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
