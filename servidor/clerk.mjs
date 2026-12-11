// Identidad con Clerk: verificación del token de sesión y datos básicos de la persona.
import { createClerkClient, verifyToken } from '@clerk/backend';
import { variable } from './entorno.mjs';

const CACHE_MS = 60000;

export function identidadClerk(env) {
  const secretKey = variable(env, 'CLERK_SECRET_KEY');
  if (!secretKey) throw new Error('Falta CLERK_SECRET_KEY: conecta Clerk al proyecto en Vercel.');
  const clerk = createClerkClient({ secretKey });
  // Orígenes desde los que se aceptan sesiones: los declarados, o los dominios del propio despliegue en Vercel.
  const declarados = String(env.ORIGENES_AUTORIZADOS || '').split(',').map(s => s.trim()).filter(Boolean);
  const partes = declarados.length ? declarados : [env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_BRANCH_URL, env.VERCEL_URL].filter(Boolean).map(h => 'https://' + h);
  const cache = new Map();
  const persona = us => ({
    id: us.id,
    nombre: [us.firstName, us.lastName].filter(Boolean).join(' ') || (us.primaryEmailAddress && us.primaryEmailAddress.emailAddress) || '',
    correo: (us.primaryEmailAddress && us.primaryEmailAddress.emailAddress) || '',
    rol: (us.publicMetadata && us.publicMetadata.rol) || 'lector'
  });
  return {
    async autenticar(token) {
      const v = await verifyToken(token, { secretKey, ...(partes.length ? { authorizedParties: partes } : {}) });
      const sub = v && (v.data ? v.data.sub : v.sub);
      if (!sub || (v && v.errors)) return null;
      const c = cache.get(sub);
      if (c && Date.now() - c.t < CACHE_MS) return c.u;
      const u = persona(await clerk.users.getUser(sub));
      cache.set(sub, { t: Date.now(), u });
      return u;
    },
    async perfiles(ids) {
      const r = await clerk.users.getUserList({ userId: ids, limit: ids.length });
      const lista = Array.isArray(r) ? r : (r && r.data) || [];
      return Object.fromEntries(lista.map(us => [us.id, { name: persona(us).nombre }]));
    }
  };
}
