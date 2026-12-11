// Núcleo de la API: rutas, autorización, validación y concurrencia. No depende de Vercel, Neon ni Clerk:
// recibe la base (consulta, transaccion) y la verificación de identidad como dependencias.
import { cargarReglas } from '../scripts/reglas-node.mjs';

const R = cargarReglas();
const COLS = [...R.COLS];
const LIM_HISTORIAL = 500;

export const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS registros (
     col text NOT NULL, id text NOT NULL, data jsonb NOT NULL,
     actualizado text NOT NULL, autor_id text NOT NULL DEFAULT '',
     PRIMARY KEY (col, id))`,
  `CREATE TABLE IF NOT EXISTS historial (
     n bigserial PRIMARY KEY, t text NOT NULL, autor_id text NOT NULL DEFAULT '',
     col text NOT NULL, doc text NOT NULL, accion text NOT NULL, resumen text NOT NULL DEFAULT '')`
];

const respuesta = (estado, cuerpo, cabeceras) => ({ estado, cuerpo, cabeceras: cabeceras || {} });
const error = (estado, motivo, extra) => respuesta(estado, { motivo, ...(extra || {}) });
const ahora = () => new Date().toISOString();
const sinMeta = o => { const r = { ...(o || {}) }; delete r.id; R.META.forEach(k => delete r[k]); return r; };
const fila = r => ({ id: r.id, ...r.data, actualizado: r.actualizado, autorId: r.autor_id });

/* Configuración de acceso, desde variables de entorno. */
export function configAcceso(env) {
  const lista = v => String(v || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return { dominios: lista(env.DOMINIOS_PERMITIDOS), editores: lista(env.EDITORES) };
}
function autorizar(u, acceso) {
  if (!u) return { estado: 401, motivo: 'Debes ingresar para usar la herramienta.' };
  const correo = (u.correo || '').toLowerCase();
  if (acceso.dominios.length && !acceso.dominios.some(d => correo.endsWith('@' + d))) return { estado: 403, motivo: 'Tu cuenta no pertenece a un dominio autorizado.' };
  return { puedeEscribir: u.rol === 'editor' || acceso.editores.includes(correo) };
}

export function crearNucleo({ db, autenticar, perfiles, acceso }) {
  let esquemaListo = null;
  const asegurarEsquema = () => (esquemaListo ||= (async () => { for (const s of ESQUEMA) await db.consulta(s, []); })().catch(e => { esquemaListo = null; throw e; }));
  const registrar = (u, col, doc, accion, resumen) =>
    db.consulta('INSERT INTO historial (t, autor_id, col, doc, accion, resumen) VALUES ($1,$2,$3,$4,$5,$6)', [ahora(), u.id, col, doc, accion, String(resumen).slice(0, 300)]);
  async function conjunto(cols) {
    const rows = await db.consulta('SELECT col, id, data, actualizado, autor_id FROM registros WHERE col = ANY($1::text[])', [cols]);
    const D = Object.fromEntries(cols.map(c => [c, []]));
    for (const r of rows) D[r.col].push(fila(r));
    return D;
  }
  async function ids() {
    const rows = await db.consulta('SELECT col, id FROM registros', []);
    const m = {}; for (const r of rows) (m[r.col] ||= new Set()).add(r.id);
    return m;
  }

  const rutas = {
    'GET /sesion': async (u, a) => respuesta(200, { usuario: { id: u.id, nombre: u.nombre || '' }, puedeEscribir: a.puedeEscribir }),

    'GET /datos': async (u, a, req) => {
      const [{ n, c }] = await db.consulta('SELECT (SELECT coalesce(max(n),0) FROM historial)::text AS n, (SELECT count(*) FROM registros)::text AS c', []);
      const etag = `W/"${n}-${c}"`;
      if (req.cabeceras['if-none-match'] === etag) return respuesta(304, null, { ETag: etag });
      const D = await conjunto(COLS);
      const h = await db.consulta('SELECT n, t, autor_id, col, doc, accion, resumen FROM historial ORDER BY n DESC LIMIT $1', [LIM_HISTORIAL]);
      D.historial = h.map(x => ({ id: 'h' + x.n, t: x.t, autorId: x.autor_id, col: x.col, doc: x.doc, accion: x.accion, resumen: x.resumen }));
      return respuesta(200, { version: 3, colecciones: D }, { ETag: etag });
    },

    'PUT /registros/:col/:id': async (u, a, req) => {
      if (!a.puedeEscribir) return error(403, 'Tu acceso a esta herramienta es de solo lectura.');
      const { col, id } = req.params;
      const rec = sinMeta(req.cuerpo && req.cuerpo.data);
      const base = req.cuerpo ? req.cuerpo.base : undefined;
      const existentes = await ids();
      const E = R.erroresRegistro(col, { ...rec, id }, (c, x) => !!(existentes[c] && existentes[c].has(x)));
      if (E.length) return error(400, E[0]);
      const [cur] = await db.consulta('SELECT data FROM registros WHERE col=$1 AND id=$2', [col, id]);
      const t = ahora();
      const filas = base === undefined || base === null
        ? await db.consulta('INSERT INTO registros (col, id, data, actualizado, autor_id) VALUES ($1,$2,$3::jsonb,$4,$5) ON CONFLICT DO NOTHING RETURNING id', [col, id, JSON.stringify(rec), t, u.id])
        : await db.consulta('UPDATE registros SET data=$3::jsonb, actualizado=$4, autor_id=$5 WHERE col=$1 AND id=$2 AND actualizado=$6 RETURNING id', [col, id, JSON.stringify(rec), t, u.id, String(base)]);
      if (!filas.length) return error(409, cur ? 'Otra persona modificó este registro.' : 'El registro ya no existe.', { conflicto: true });
      await registrar(u, col, id, cur ? 'editar' : 'crear', R.resumenCambio(cur && cur.data, rec));
      return respuesta(200, { registro: { id, ...rec, actualizado: t, autorId: u.id } });
    },

    'DELETE /registros/:col/:id': async (u, a, req) => {
      if (!a.puedeEscribir) return error(403, 'Tu acceso a esta herramienta es de solo lectura.');
      const { col, id } = req.params;
      const bloqueo = R.bloqueoEliminacion(col, id, await conjunto(['proyectos', 'tareas', 'obligaciones', 'alertas', 'riesgos', 'bitacora']));
      if (bloqueo) return error(409, bloqueo);
      const f = await db.consulta('DELETE FROM registros WHERE col=$1 AND id=$2 RETURNING id', [col, id]);
      if (!f.length) return error(404, 'El registro no existe.');
      await registrar(u, col, id, 'eliminar', 'Registro eliminado');
      return respuesta(200, { ok: true });
    },

    'POST /importar': async (u, a, req) => {
      if (!a.puedeEscribir) return error(403, 'Tu acceso a esta herramienta es de solo lectura.');
      const D = req.cuerpo && req.cuerpo.datos;
      const { errores } = R.validarConjunto(D, null);
      if (errores.length) return error(400, `${errores.length} errores. Primero: ${errores[0]}`);
      const t = ahora(), cs = [], is = [], ds = [];
      for (const c of COLS) for (const r of (D[c] || [])) { cs.push(c); is.push(r.id); ds.push(JSON.stringify(sinMeta(r))); }
      await db.transaccion([
        { texto: `INSERT INTO registros (col, id, data, actualizado, autor_id)
                  SELECT c, i, d::jsonb, $4, $5 FROM unnest($1::text[], $2::text[], $3::text[]) AS x(c, i, d)
                  ON CONFLICT (col, id) DO UPDATE SET data = EXCLUDED.data, actualizado = EXCLUDED.actualizado, autor_id = EXCLUDED.autor_id`, valores: [cs, is, ds, t, u.id] },
        { texto: 'INSERT INTO historial (t, autor_id, col, doc, accion, resumen) VALUES ($1,$2,$3,$4,$5,$6)', valores: [t, u.id, '*', '*', 'importar', `${cs.length} registros importados`] }
      ]);
      return respuesta(200, { n: cs.length });
    },

    'POST /perfiles': async (u, a, req) => {
      const lista = ((req.cuerpo && req.cuerpo.ids) || []).map(String).filter(x => x && x.length <= 100).slice(0, 100);
      return respuesta(200, lista.length ? await perfiles(lista) : {});
    }
  };

  function encontrar(metodo, ruta) {
    const partes = ruta.split('/').filter(Boolean);
    for (const [clave, fn] of Object.entries(rutas)) {
      const [m, patron] = clave.split(' ');
      const pp = patron.split('/').filter(Boolean);
      if (m !== metodo || pp.length !== partes.length) continue;
      const params = {}; let ok = true;
      pp.forEach((p, i) => { if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(partes[i]); else if (p !== partes[i]) ok = false; });
      if (ok) return { fn, params };
    }
    return null;
  }

  /* req: { metodo, ruta, query, cabeceras (minúsculas), cuerpo } → { estado, cuerpo, cabeceras } */
  return async function manejar(req) {
    const r = encontrar(req.metodo, req.ruta);
    if (!r) return error(404, 'Ruta inexistente.');
    if (r.params.col !== undefined && (!COLS.includes(r.params.col) || !R.RE_ID.test(r.params.id || ''))) return error(400, 'Colección o identificador inválido.');
    const token = String(req.cabeceras.authorization || '').replace(/^Bearer\s+/i, '');
    let u = null;
    try { u = token ? await autenticar(token) : null; } catch (e) { u = null; }
    const a = autorizar(u, acceso);
    if (a.estado) return error(a.estado, a.motivo);
    try {
      await asegurarEsquema();
      return await r.fn(u, a, { ...req, params: r.params, query: req.query || {} });
    } catch (e) {
      console.error('[api]', req.metodo, req.ruta, e);
      return error(500, 'Error interno del servidor.');
    }
  };
}
