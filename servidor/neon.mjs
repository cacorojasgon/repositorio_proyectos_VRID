// Adaptador de la base: Postgres en Neon (controlador HTTP sin conexión persistente).
import { neon } from '@neondatabase/serverless';

export function baseNeon(url) {
  if (!url) throw new Error('Falta DATABASE_URL: conecta la base Neon al proyecto en Vercel.');
  const sql = neon(url);
  return {
    consulta: (texto, valores) => sql.query(texto, valores),
    transaccion: pasos => sql.transaction(pasos.map(p => sql.query(p.texto, p.valores)))
  };
}
