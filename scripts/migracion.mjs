// Conversión de las dos herramientas anteriores al modelo consolidado (versión 3).
//  - Herramienta de postulaciones (v0.2): estado JSON en <script id="state"> o exportación JSON.
//  - Herramienta de cartera de adjudicados: catálogo en el código (P_BASE, WL, WL_NOTES, REQS)
//    y, opcionalmente, la exportación de sus colecciones de la base compartida.
import vm from 'node:vm';
import { cargarReglas } from './reglas-node.mjs';

const R = cargarReglas();
const vacio = v => v === '' || v == null;
const limpiar = o => Object.fromEntries(Object.entries(o).filter(([, v]) => !vacio(v)));
const slug = s => R.normTitulo(s).replace(/ /g, '-').slice(0, 60) || 'sin-nombre';
const numero = v => { if (vacio(v)) return ''; const n = typeof v === 'number' ? v : Number(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : ''; };
const entero = v => { const n = numero(v); return n === '' ? '' : Math.round(n); };
const nota = v => { if (vacio(v)) return ''; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : ''; };
const anio = s => { const m = String(s || '').match(/(20\d\d)/); return m ? +m[1] : 0; };
function instrumentoDe(texto) {
  const t = String(texto || '');
  if (R.INSTRUMENTOS[t]) return t;
  if (/fonis/i.test(t)) return 'FONIS';
  if (/tecnolog[ií]as avanzadas|^TA\b/i.test(t)) return 'TA';
  if (/investigaci[oó]n tecnol[oó]gica|^IT\b/i.test(t)) return 'IT';
  if (/idea i\+d/i.test(t)) return 'IDeA I+D';
  return 'Otros';
}
const ROL_POST = { 'Beneficiaria principal': 'Beneficiaria principal', 'Beneficiaria secundaria': 'Beneficiaria asociada', 'Colaboradora': 'Colaboradora', 'Sin información': 'Sin información' };
const FASE_CAT = { 'Vigente': 'Vigente', 'En cierre': 'En cierre', 'Término anticipado': 'Término anticipado', 'Situación especial': 'Situación especial', 'Asociada': 'Sin información' };

/* ---------- Herramienta de postulaciones ---------- */
export function leerPostulaciones(texto) {
  const t = texto.trim();
  if (t.startsWith('{')) return JSON.parse(t);
  const m = texto.match(/<script type="application\/json" id="state">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('No se encontró el estado de la herramienta de postulaciones');
  return JSON.parse(m[1]);
}
export function convertirPostulaciones(S) {
  const out = R.conjuntoVacio(), mapaConv = {}, mapaProy = {}, usados = new Set();
  for (const c of S.conv || []) {
    const id = slug(c.nombre); mapaConv[c.id] = id;
    out.convocatorias.push(limpiar({ id, nombre: c.nombre, instrumento: instrumentoDe(c.instrumento || c.nombre), agencia: c.agencia, periodo: c.periodo, cierre: c.cierre,
      resolucion: c.resolucion, adjTotal: entero(c.adjTotal), leTotal: entero(c.leTotal), corte: numero(c.corte), nota: c.nota }));
  }
  for (const p of S.proy || []) {
    const folio = String(p.folio || '').trim().toUpperCase();
    const id = folio && R.RE_ID.test(folio) && !usados.has(folio) ? folio : 'pos-' + p.id;
    usados.add(id); mapaProy[p.id] = id;
    out.proyectos.push(limpiar({ id, codigo: folio, conv: mapaConv[p.conv], titulo: p.titulo, responsable: p.ir, rol: ROL_POST[p.rol] || 'Sin información',
      entidades: p.entidades, revisora: p.revisora, gestora: p.gestora, envio: p.envio, estado: R.ESTADOS.includes(p.estado) ? p.estado : 'En evaluación',
      nota: numero(p.nota), posLE: entero(p.posLE), ranking: p.ranking, monto: numero(p.monto), obs: p.obs,
      fase: p.estado === 'Adjudicado' ? 'Por iniciar' : '' }));
  }
  for (const a of S.acc || []) {
    if (!mapaProy[a.proy]) continue;
    out.tareas.push(limpiar({ id: 't-' + a.id, proyecto: mapaProy[a.proy], tipo: R.TAREA_TIPOS.includes(a.tipo) ? a.tipo : 'Otra', desc: a.desc,
      unidad: 'DGI', resp: a.resp, fecha: a.fecha, estado: R.TAREA_EST.includes(a.estado) ? a.estado : 'Pendiente' }));
  }
  return out;
}

/* ---------- Herramienta de cartera de adjudicados ---------- */
export function leerCartera(html) {
  const ini = html.indexOf('const INSTRUMENTOS'), fin = html.indexOf('let P = P_BASE;');
  if (ini < 0 || fin < 0) throw new Error('No se encontró el catálogo de la herramienta de cartera');
  const res = vm.runInNewContext(html.slice(ini, fin) + ';({P_BASE, WL, WL_NOTES: typeof WL_NOTES==="undefined"?{}:WL_NOTES, REQS: typeof REQS==="undefined"?[]:REQS})', {}, { timeout: 2000 });
  // La herramienta descontaba posiciones ya activadas con una regla fija en el código (w.pos-N para un concurso).
  const act = html.match(/c==="([^"]+)"\?`<td class="num">\$\{w\.estado==="No activado"\?w\.pos-(\d+)/);
  return { ...JSON.parse(JSON.stringify(res)), activados: act ? { [act[1]]: +act[2] } : {} };
}
export function convertirCartera(C, db) {
  const out = R.conjuntoVacio(), convs = new Map();
  const convDe = (conc, inst, rex) => {
    const id = slug(conc);
    if (!convs.has(id)) convs.set(id, { id, nombre: conc, instrumento: instrumentoDe(inst || conc), agencia: 'ANID' });
    const c = convs.get(id); if (!c.resolucion && rex && /fallo/i.test(rex) && !/no incorporad/i.test(rex)) c.resolucion = rex.replace(/\s*\(.*\)\s*$/, '');
    return id;
  };
  const ov = Object.fromEntries(((db && db.cartera) || []).map(o => [o.id, o]));
  const meta = Object.fromEntries(((db && db.proyectos) || []).map(o => [o.id, o]));
  const base = (C.P_BASE || []).filter(b => !(ov[b.code] && ov[b.code].eliminado));
  const nuevos = Object.values(ov).filter(o => !o.eliminado && !(C.P_BASE || []).some(b => b.code === o.id)).map(o => ({ ...o, code: o.id }));
  for (const b0 of base.concat(nuevos)) {
    const o = ov[b0.code] ? { ...b0, ...ov[b0.code], code: b0.code } : b0;
    const m = meta[o.code] || {};
    const informe = o.informeFinal === true ? 'Sí' : o.informeFinal === false ? 'No' : 'Sin dato';
    out.proyectos.push(limpiar({ id: o.code, codigo: o.code, conv: convDe(o.conc, o.inst, o.rex), titulo: o.titulo, responsable: o.dir || m.director,
      rol: o.rol === 'Principal' ? 'Beneficiaria principal' : 'Beneficiaria asociada', entidades: o.entidades, region: o.region,
      estado: 'Adjudicado', nota: nota(o.nota), origenLE: o.origenLE ? true : '', rexAdj: /no incorporad/i.test(o.rex || '') ? '' : o.rex, monto: numero(o.monto), dur: entero(o.dur),
      cuotas: o.cuotas, fuente: o.fuente, area: o.area, sc: R.SC.includes(o.sc) ? o.sc : '', fase: FASE_CAT[o.cat] || 'Sin información',
      termino: o.termino, nuevaTermino: o.nuevaTermino, actoTermino: o.actoTermino, informeFinal: informe, ejecutivo: m.ejecutivo, estadoDGI: m.estadoDGI, obs: o.extra }));
  }
  for (const w of C.WL || []) {
    const principal = /^UNAB\b/.test(String(w.entidades || '').trim());
    out.proyectos.push(limpiar({ id: w.code, codigo: w.code, conv: convDe(w.conc, null, w.rex), titulo: w.titulo, rol: principal ? 'Beneficiaria principal' : 'Beneficiaria asociada',
      entidades: w.entidades, region: w.region, estado: w.estado === 'No activado' ? 'Lista de espera' : 'Adjudicado', posLE: entero(w.pos), nota: nota(w.nota), monto: numero(w.monto),
      obs: 'Lista de espera: ' + (w.rex || '') }));
  }
  for (const c of convs.values()) {
    const rq = (C.REQS || []).find(r => r.conc === c.nombre);
    if (rq) { c.bases = rq.bases; c.requisitos = rq.items.map(([k, v]) => `${k}: ${v}`).join('\n'); }
    if (C.WL_NOTES && C.WL_NOTES[c.nombre]) c.notaLE = C.WL_NOTES[c.nombre];
    if (C.activados && C.activados[c.nombre]) c.activadosLE = C.activados[c.nombre];
    out.convocatorias.push(limpiar(c));
  }
  if (db) {
    const ref = id => (id === 'CARTERA' || out.proyectos.some(p => p.id === id)) ? id : null;
    for (const o of db.obligaciones || []) if (ref(o.proyecto)) out.obligaciones.push(limpiar({ id: 'o-' + o.id, proyecto: o.proyecto, obligacion: o.obligacion, fecha: o.fecha, responsable: o.responsable, fuente: o.fuente, estado: R.OBL_EST.includes(o.estado) ? o.estado : 'Pendiente' }));
    for (const a of db.alertas || []) if (ref(a.proyecto)) out.alertas.push(limpiar({ id: 'a-' + a.id, proyecto: a.proyecto, alerta: a.alerta, nivel: R.NIVEL.includes(a.nivel) ? a.nivel : 'Media', responsable: a.responsable, fecha: a.fecha, estado: ['Abierta', 'En gestión', 'Cerrada'].includes(a.estado) ? a.estado : 'Abierta' }));
    for (const r of db.riesgos || []) if (ref(r.proyecto)) out.riesgos.push(limpiar({ id: 'r-' + r.id, proyecto: r.proyecto, riesgo: r.riesgo, probabilidad: R.NIVEL.includes(r.probabilidad) ? r.probabilidad : 'Media', impacto: R.IMPACTO.includes(r.impacto) ? r.impacto : 'Medio', mitigacion: r.mitigacion, responsable: r.responsable, fecha: r.fecha, estado: ['Activo', 'Mitigado', 'Cerrado'].includes(r.estado) ? r.estado : 'Activo' }));
    const conAutor = (t, a) => a ? `${t}\n(Registrado por: ${a})` : t;
    for (const b of db.bitacora || []) if (ref(b.proyecto) && ref(b.proyecto) !== 'CARTERA') out.bitacora.push(limpiar({ id: 'b-' + b.id, proyecto: b.proyecto, tipo: R.BIT_TIPOS.includes(b.tipo) ? b.tipo : 'Otro', fecha: b.fecha, descripcion: conAutor(b.descripcion, b.autor), estado: R.BIT_EST.includes(b.estado) ? b.estado : 'Abierto', responsable: b.responsable }));
    const le = (db.listaespera || []).filter(c => ref(c.proyecto)).sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
    for (const c of le) {
      const tipo = { 'Postulación a la convocatoria siguiente': 'Reformulación' }[c.tipo] || (R.BIT_TIPOS.includes(c.tipo) ? c.tipo : 'Otro');
      out.bitacora.push(limpiar({ id: 'le-' + c.id, proyecto: c.proyecto, tipo, fecha: c.fecha, descripcion: conAutor(c.comentario, c.autor), estado: 'Abierto', responsable: c.responsable }));
      const p = out.proyectos.find(x => x.id === c.proyecto);
      if (p && c.postulacion && c.postulacion !== 'Por confirmar' && R.REPOST.includes(c.postulacion)) p.repostulacion = c.postulacion;
    }
    for (const s of db.seguimiento || []) {
      out.sesiones.push(limpiar({ id: 's-' + s.id, mes: s.mes, fecha: s.fecha, participantes: s.participantes, temas: s.temas, comentarios: s.comentarios }));
      (s.compromisos || []).forEach((c, i) => out.tareas.push(limpiar({ id: `c-${s.id}-${i}`, proyecto: ref(c.proyecto) || 'CARTERA', tipo: 'Compromiso de sesión', desc: c.descripcion,
        unidad: R.UNIDADES.includes(c.unidad) ? c.unidad : 'Otra', resp: c.responsable, ingreso: s.fecha, fecha: c.fecha, estado: c.estado === 'Cumplido' ? 'Completada' : R.TAREA_EST.includes(c.estado) ? c.estado : 'Pendiente', sesion: 's-' + s.id })));
    }
  }
  return out;
}

/* ---------- Unión y vínculos de repostulación ---------- */
export function unir(...conjuntos) {
  const out = R.conjuntoVacio(), notas = [];
  for (const D of conjuntos) for (const c of R.COLS) for (const r of D[c] || []) {
    const i = out[c].findIndex(x => x.id === r.id);
    if (i < 0) out[c].push({ ...r });
    else { notas.push(`${c} ${r.id}: aparece en ambas fuentes; se combinan sus campos (prevalece la cartera en datos de ejecución)`); out[c][i] = { ...out[c][i], ...r }; }
  }
  // Misma propuesta en convocatorias distintas: la más reciente queda como repostulación de la anterior.
  const conv = id => out.convocatorias.find(c => c.id === id) || {};
  const orden = p => conv(p.conv).cierre || String(anio(conv(p.conv).nombre));
  const grupos = new Map();
  for (const p of out.proyectos) { const k = R.normTitulo(p.titulo); if (k.length >= 25) (grupos.get(k) || grupos.set(k, []).get(k)).push(p); }
  for (const ps of grupos.values()) {
    if (ps.length < 2) continue;
    ps.sort((a, b) => orden(a).localeCompare(orden(b)));
    for (let i = 1; i < ps.length; i++) {
      if (ps[i].conv === ps[i - 1].conv) continue;
      if (!ps[i].antecedente) ps[i].antecedente = ps[i - 1].id;
      if (['No adjudicado', 'Lista de espera'].includes(ps[i - 1].estado) && !ps[i - 1].repostulacion) ps[i - 1].repostulacion = 'Sí postuló';
      notas.push(`Repostulación detectada por título: ${ps[i].id} (${conv(ps[i].conv).nombre}) ← ${ps[i - 1].id} (${conv(ps[i - 1].conv).nombre}). Verificar.`);
    }
  }
  return { datos: out, notas };
}
