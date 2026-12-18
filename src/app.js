/* Interfaz de la herramienta consolidada. Depende de globalThis.Reglas y globalThis.Store. */
(function () {
'use strict';
const R = Reglas, ST = Store;
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n === '' || n == null || isNaN(+n)) ? 'Sin dato' : '$' + Math.round(+n).toLocaleString('es-CL');
const mm = n => '$' + (n / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M';
const num2 = n => (n === '' || n == null) ? '—' : (+n).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtD = s => { if (!s) return '—'; const [y, m, d] = String(s).slice(0, 10).split('-'); return d && m && y ? `${d}-${m}-${y}` : esc(s); };
const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const mesLargo = s => { if (!s) return 'Sin mes'; const [y, m] = s.split('-').map(Number); const t = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms || 3200); }

/* ---------- Acceso a datos ---------- */
const L = c => ST.list(c);
const proy = id => ST.get('proyectos', id);
const conv = id => ST.get('convocatorias', id) || { nombre: '—', instrumento: 'Otros' };
const lab = id => id === R.CARTERA ? 'Cartera' : (proy(id) ? (proy(id).codigo || 'Sin código') : id);
const inst = p => R.INSTRUMENTOS[conv(p.conv).instrumento] || R.INSTRUMENTOS.Otros;
const chip = (t, k) => `<span class="chip ${k || ''}">${esc(t)}</span>`;
const ECHIP = { 'Adjudicado': 'danger', 'Lista de espera': 'info', 'No adjudicado': 'neutral', 'No enviada': 'ne', 'En evaluación': 'warn', 'En preparación': 'warn' };
const estadoChip = p => chip(p.estado, ECHIP[p.estado]);
function sitChip(p) { const s = R.situacion(p, hoy()); return s ? chip(s.t, s.k === 'asociada' ? 'neutral' : s.k) : ''; }
const abiertasDe = id => L('tareas').filter(t => t.proyecto === id && t.estado !== 'Completada').length;

/* ---------- Navegación ---------- */
const VISTAS = [
  ['resumen', 'Resumen'], ['postulaciones', 'Postulaciones'], ['listas-espera', 'Listas de espera'], ['cartera', 'Cartera en ejecución'],
  ['obligaciones', 'Obligaciones, alertas y riesgos'], ['tareas', 'Tareas y compromisos'], ['bitacora', 'Bitácora'],
  ['sesiones', 'Sesiones DGI–DITT'], ['convocatorias', 'Convocatorias y requisitos'], ['datos', 'Datos e historial']];
const UI = { q: '', conv: 'todas', estado: 'todos', rol: 'todos', cq: '', crol: 'Beneficiaria principal', cfase: 'todas', oProy: 'todos', oEst: 'todos', oHoriz: 'todos', tTipo: 'todos', tEst: 'abiertas', tq: '', bProy: 'todos' };
const vistaActual = () => { const h = location.hash.slice(1); return VISTAS.some(([k]) => k === h) ? h : 'resumen'; };
const compartido = () => ST.mode === 'compartido' || ST.mode === 'servidor';
const editable = () => !['conectando', 'sin-sesion'].includes(ST.mode) && ST.cargado && ST.puedeEscribir;
const btn = (txt, attrs, cls) => editable() ? `<button type="button" class="btn ${cls || ''}" ${attrs}>${txt}</button>` : '';

/* ---------- Vistas ---------- */
function stripHTML(items) { return `<div class="strip">${items.map(([v, t]) => `<div><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('')}</div>`; }

function barrasConvocatoria(P) {
  const cs = L('convocatorias').filter(c => P.some(p => p.conv === c.id)).sort((a, b) => (b.cierre || '').localeCompare(a.cierre || ''));
  if (!cs.length) return '<div class="empty">Sin postulaciones registradas.</div>';
  const col = { 'Adjudicado': 'var(--primary)', 'Lista de espera': 'var(--info)', 'No adjudicado': 'var(--muted)', 'No enviada': 'var(--line)', 'En evaluación': 'var(--warn)', 'En preparación': 'var(--warn-soft)' };
  return cs.map(c => {
    const X = P.filter(p => p.conv === c.id); const n = X.length || 1;
    const cuenta = e => X.filter(p => p.estado === e).length;
    return `<div class="conv-row"><div><strong>${esc(c.nombre)}</strong><span class="muted small">${X.length} registros · ${esc(c.resolucion || 'sin resolución de fallo')}</span></div>
      <div class="sbar" role="img" aria-label="${esc(R.ESTADOS.map(e => e + ': ' + cuenta(e)).join(', '))}">${R.ESTADOS.map(e => cuenta(e) ? `<div title="${esc(e)}: ${cuenta(e)}" style="width:${cuenta(e) / n * 100}%;background:${col[e]}"></div>` : '').join('')}</div>
      <div class="leg2">${R.ESTADOS.map(e => cuenta(e) ? `<span><i style="background:${col[e]}"></i>${esc(e)} <strong>${cuenta(e)}</strong></span>` : '').join('')}</div></div>`;
  }).join('');
}

function lineaDeTiempo() {
  const rows = L('proyectos').filter(p => R.enCartera(p) && p.rol === 'Beneficiaria principal' && p.termino && p.dur);
  if (!rows.length) return '<div class="empty">Sin proyectos con fecha de término y duración registradas.</div>';
  const ini = rows.map(R.inicioEstimado), fin = rows.map(R.terminoEfectivo);
  const y0 = Math.min(...ini.map(s => +s.slice(0, 4)), new Date().getFullYear()), y1 = Math.max(...fin.map(s => +s.slice(0, 4))) + 1;
  const t0 = Date.UTC(y0, 0, 1), span = Date.UTC(y1, 0, 1) - t0;
  const pct = s => Math.max(0, Math.min(100, (R.parseD(s) - t0) / span * 100));
  const years = []; for (let y = y0; y <= y1; y++) years.push(y);
  return `<div class="tl-wrap"><div class="tl">
    <div class="tl-axis">${years.map(y => `<span style="left:${pct(y + '-01-01')}%">${y}</span>`).join('')}</div>
    ${rows.sort((a, b) => R.terminoEfectivo(a).localeCompare(R.terminoEfectivo(b))).map(p => {
      const i = R.inicioEstimado(p), f = R.terminoEfectivo(p), l = pct(i), w = Math.max(0.5, pct(f) - l), cierre = f < hoy() || p.fase === 'En cierre';
      return `<div class="tl-row"><div class="lab">${esc(p.codigo || p.id)}</div><div class="tl-track"><button class="tl-bar ${cierre ? 'cierre' : ''}" style="left:${l}%;width:${w}%;background-color:${inst(p).color}" data-action="ficha" data-id="${esc(p.id)}" aria-label="${esc(p.codigo || p.id)}: ${fmtD(i)} a ${fmtD(f)}" title="${esc(p.codigo || p.id)}: inicio estimado ${fmtD(i)}, término ${fmtD(f)}${p.nuevaTermino ? ' (nueva fecha)' : ''}"></button></div></div>`;
    }).join('')}
    <div style="position:absolute;top:0;bottom:0;left:var(--lab);right:0;pointer-events:none"><div class="tl-today" style="left:${pct(hoy())}%"><span>Hoy</span></div></div>
  </div></div>
  <div class="legend">${Object.values(R.INSTRUMENTOS).map(v => `<span><span class="swatch" style="background:${v.color}"></span>${esc(v.nombre)}</span>`).join('')}<span>Barra rayada: plazo cumplido, en cierre.</span></div>
  <p class="note">El inicio se estima restando la duración adjudicada a la fecha oficial de término. Los proyectos sin duración o término no se grafican.</p>`;
}

function viewResumen() {
  const P = L('proyectos'), H = hoy();
  if (ST.vacio()) return `<h2>Resumen</h2><div class="panel"><h3>La base está vacía</h3><p>Para comenzar, importa el archivo consolidado que genera la migración (ver README, sección «Migrar las herramientas anteriores») o agrega una convocatoria y sus postulaciones.</p><div style="display:flex;gap:10px;flex-wrap:wrap">${btn('Importar JSON', 'data-action="importar"', 'primary')}${btn('Agregar convocatoria', 'data-action="nuevo" data-col="convocatorias"')}</div>${editable() ? '' : '<p class="note">La edición se habilita cuando la base termina de cargar y tienes permiso de escritura.</p>'}</div>`;
  const cr = R.conResultado(P), tasa = R.tasaAdjudicacion(P), mejor = R.mejorPosicionLE(P, L('convocatorias'));
  const rep = R.repostulacion(P);
  const vig = P.filter(p => R.enCartera(p) && p.rol === 'Beneficiaria principal' && ['Vigente', 'Por iniciar', 'En cierre'].includes(p.fase));
  const obl = L('obligaciones');
  const venc = obl.filter(o => R.obligacionVencida(o, H)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const prox = obl.filter(o => !R.obligacionVencida(o, H) && o.estado !== 'Realizado' && R.diasEntre(H, o.fecha) <= 60).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const altas = L('alertas').filter(a => a.nivel === 'Alta' && a.estado !== 'Cerrada');
  const tar = L('tareas').filter(t => t.estado !== 'Completada');
  const tarAtr = tar.filter(t => !t.resp || (t.fecha && t.fecha < H)).sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'));
  const li = (fecha, cod, txt, sub) => `<li><span class="nowrap">${fecha}</span><span><b>${esc(cod)}</b> ${esc(txt)}<br><span class="small muted">${esc(sub)}</span></span></li>`;
  return `<h2>Resumen</h2>
  <p class="lede">Estado consolidado al ${fmtD(H)}: del resultado de cada postulación a la ejecución y cierre de los proyectos adjudicados.</p>
  ${ST.demo ? '<div class="banner info">Datos de demostración. No corresponden a personas ni proyectos reales.</div>' : ''}
  <h3>Postulación</h3>
  ${stripHTML([[cr.length, 'Postulaciones con resultado de concurso'], [tasa === null ? '—' : Math.round(tasa * 100) + '%', 'Adjudicadas sobre postulaciones con resultado'], [P.filter(p => p.estado === 'Lista de espera').length, 'En lista de espera; mejor posición vigente: ' + (mejor ?? '—')], [rep.total ? rep.repostularon + ' de ' + rep.total : '—', 'No adjudicadas o en espera que se repostularon']])}
  <h3>Ejecución</h3>
  ${stripHTML([[vig.length, 'Proyectos en ejecución con UNAB como beneficiaria principal'], [mm(vig.reduce((s, p) => s + (+p.monto || 0), 0)), 'Monto adjudicado de esos proyectos'], [venc.length, 'Obligaciones con plazo superado sin registrar como realizadas'], [prox.length, 'Obligaciones que vencen en los próximos 60 días']])}
  <section class="panel"><h3>Resultado por convocatoria</h3>${barrasConvocatoria(P)}</section>
  <section class="panel"><h3>Periodo de ejecución por proyecto</h3>${lineaDeTiempo()}</section>
  <div class="grid2">
    <section class="panel"><h3>Próximos 60 días</h3>${prox.length ? `<ul class="plain">${prox.slice(0, 12).map(o => li(fmtD(o.fecha), lab(o.proyecto), o.obligacion, o.responsable || 'Sin responsable')).join('')}</ul>` : '<div class="empty">Sin obligaciones en los próximos 60 días.</div>'}<p class="note"><a href="#obligaciones">Ver todas las obligaciones</a></p></section>
    <section class="panel"><h3>Plazos superados sin cierre</h3>${venc.length ? `<ul class="plain">${venc.slice(0, 12).map(o => li(fmtD(o.fecha), lab(o.proyecto), o.obligacion, 'Estado registrado: ' + o.estado)).join('')}</ul>` : '<div class="empty">Sin plazos superados pendientes.</div>'}</section>
    <section class="panel"><h3>Alertas de prioridad alta</h3>${altas.length ? `<ul class="plain">${altas.map(a => li(a.fecha ? fmtD(a.fecha) : 'Sin fecha', lab(a.proyecto), a.alerta, a.responsable || 'Sin responsable')).join('')}</ul>` : '<div class="empty">Sin alertas altas abiertas.</div>'}</section>
    <section class="panel"><h3>Tareas sin responsable o atrasadas</h3>${tarAtr.length ? `<ul class="plain">${tarAtr.slice(0, 12).map(t => li(t.fecha ? fmtD(t.fecha) : 'Sin fecha', lab(t.proyecto), t.desc, (t.resp || 'Sin responsable') + ' · ' + t.tipo)).join('')}</ul>` : '<div class="empty">Todas las tareas abiertas tienen responsable y están en plazo.</div>'}<p class="note"><a href="#tareas">${tar.length} tareas abiertas en total</a></p></section>
  </div>`;
}

function filtrarPostulaciones() {
  const q = UI.q.toLowerCase();
  return L('proyectos').filter(p => (UI.conv === 'todas' || p.conv === UI.conv) && (UI.estado === 'todos' || p.estado === UI.estado) && (UI.rol === 'todos' || p.rol === UI.rol) &&
    (!q || [p.codigo, p.titulo, p.responsable, p.entidades, p.revisora, p.gestora].join(' ').toLowerCase().includes(q)));
}
const sel = (id, ui, opts, todos) => `<select id="${id}" data-ui="${ui}"><option value="${todos[0]}">${todos[1]}</option>${opts.map(([v, t]) => `<option value="${esc(v)}" ${UI[ui] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const fila = (p, celdas) => `<tr class="click" tabindex="0" data-action="ficha" data-id="${esc(p.id)}">${celdas}</tr>`;

function viewPostulaciones() {
  const ord = { 'Adjudicado': 0, 'Lista de espera': 1, 'En evaluación': 2, 'En preparación': 3, 'No adjudicado': 4, 'No enviada': 5 };
  const P = filtrarPostulaciones().sort((a, b) => ord[a.estado] - ord[b.estado] || (a.posLE || 999) - (b.posLE || 999) || (a.responsable || '').localeCompare(b.responsable || '', 'es'));
  const convs = L('convocatorias').slice().sort((a, b) => (b.cierre || '').localeCompare(a.cierre || ''));
  return `<h2>Postulaciones</h2>
  <p class="lede">Todas las postulaciones con participación UNAB y su resultado. Al marcar una postulación como adjudicada pasa a la Cartera en ejecución, donde se registran plazos, obligaciones y bitácora del mismo registro.</p>
  <div class="toolbar">
    <label>Buscar<input type="search" id="q" data-ui="q" value="${esc(UI.q)}" maxlength="${R.LIM.corto}" placeholder="Código, título, responsable"></label>
    <label>Convocatoria${sel('fConv', 'conv', convs.map(c => [c.id, c.nombre]), ['todas', 'Todas'])}</label>
    <label>Resultado${sel('fEst', 'estado', R.ESTADOS.map(e => [e, e]), ['todos', 'Todos'])}</label>
    <label>Rol UNAB${sel('fRol', 'rol', R.ROLES.map(e => [e, e]), ['todos', 'Todos'])}</label>
    ${btn('Agregar postulación', 'data-action="nuevo" data-col="proyectos"', 'primary')}
    ${btn('Carga masiva', 'data-action="carga"')}
    <button type="button" class="btn" data-action="csv" data-que="postulaciones">Exportar CSV</button>
  </div>
  <div class="tablewrap"><table><thead><tr><th>Código</th><th>Responsable</th><th>Título</th><th>Convocatoria</th><th>Rol UNAB</th><th>Rev. DGI</th><th>Gestora DITT</th><th>Resultado</th><th class="num">Pos. LE</th><th class="num">Nota</th><th class="num">Monto</th><th>Tareas</th></tr></thead><tbody>
  ${P.length ? P.map(p => fila(p, `<td class="code">${esc(p.codigo || '—')}</td><td>${esc(p.responsable || '—')}</td><td class="title-cell">${esc(p.titulo)}</td><td class="nowrap">${esc(conv(p.conv).nombre)}</td><td>${esc(p.rol)}</td><td>${esc(p.revisora || '')}</td><td>${esc(p.gestora || '')}</td><td>${estadoChip(p)}${p.origenLE ? '<div class="small muted">Activado desde lista de espera</div>' : ''}</td><td class="num">${esc(p.posLE ?? '')}</td><td class="num">${p.nota === '' || p.nota == null ? '' : num2(p.nota)}</td><td class="num">${p.estado === 'Adjudicado' && p.monto ? money(p.monto) : ''}</td><td class="nowrap">${abiertasDe(p.id) ? `<strong>${abiertasDe(p.id)}</strong> abiertas` : '<span class="muted">—</span>'}</td>`)).join('') : '<tr><td colspan="11" class="empty">Ninguna postulación coincide con los filtros.</td></tr>'}
  </tbody></table></div><p class="note">${P.length} registros.</p>`;
}

function leCell(id) {
  const cs = L('bitacora').filter(b => b.proyecto === id).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).slice(0, 4);
  return `<div class="le">${cs.length ? cs.map(c => `<div class="le-item"><span class="small muted">${fmtD(c.fecha)}, ${esc(c.tipo)}${c.responsable ? '; ' + esc(c.responsable) : ''}</span><div>${esc(c.descripcion)}</div></div>`).join('') : '<span class="small muted">Sin registros de seguimiento.</span>'}
    ${btn('Agregar registro', `data-action="nuevo" data-col="bitacora" data-proy="${esc(id)}" data-tipo="Continuidad del trabajo con el equipo"`, 'sm')}</div>`;
}
function viewListas() {
  const W = L('proyectos').filter(p => p.estado === 'Lista de espera');
  const by = {}; W.forEach(w => (by[w.conv] ||= []).push(w));
  const repChip = v => v === 'Sí postuló' ? chip('Repostuló', 'ok') : v === 'No postuló' ? chip('No repostuló', 'warn') : v === 'No aplica' ? chip('No aplica', 'neutral') : chip('Repostulación por confirmar', 'neutral');
  return `<h2>Listas de espera</h2>
  <p class="lede">Postulaciones UNAB en listas de espera sin activar, con posición original y vigente, distancia a la nota de corte y seguimiento con los equipos. Al activarse, se marcan como adjudicadas y pasan a la cartera.</p>
  ${Object.keys(by).length ? Object.entries(by).map(([cid, ws]) => { const c = conv(cid); return `<section class="group"><header><h3>${esc(c.nombre)}</h3><span class="muted small">${esc(c.resolucion || '')}${Number.isInteger(c.activadosLE) && c.activadosLE ? ` · ${c.activadosLE} posiciones ya activadas` : ''}</span></header>
    <div class="tablewrap"><table><thead><tr><th>Código</th><th>Título</th><th class="num">Pos. original</th><th class="num">Pos. vigente</th><th class="num">Nota</th><th class="num">Dif. corte</th><th>Repostulación</th></tr></thead><tbody>
    ${ws.sort((a, b) => (a.posLE || 999) - (b.posLE || 999)).map(w => { const d = c.corte !== '' && c.corte != null && w.nota !== '' && w.nota != null ? w.nota - c.corte : null;
      return fila(w, `<td class="code">${esc(w.codigo || '—')}</td><td class="title-cell">${esc(w.titulo)}<div class="small muted">${esc(w.responsable || '')}${w.entidades ? ' · ' + esc(w.entidades) : ''}</div></td><td class="num">${esc(w.posLE ?? '—')}</td><td class="num"><strong>${esc(R.posVigente(w, c) ?? '—')}</strong></td><td class="num">${num2(w.nota)}</td><td class="num">${d === null ? '—' : (d >= 0 ? '+' : '−') + num2(Math.abs(d))}</td><td>${repChip(w.repostulacion)}</td>`) +
        `<tr class="le-row"><td></td><td colspan="6"><span class="label">Seguimiento</span>${leCell(w.id)}</td></tr>`; }).join('')}
    </tbody></table></div>${c.notaLE ? `<p class="note">${esc(c.notaLE)}</p>` : ''}</section>`; }).join('') : '<div class="panel empty">No hay postulaciones en lista de espera.</div>'}
  <p class="note">Posición vigente = posición original menos las posiciones ya activadas registradas en la convocatoria. Diferencia respecto de la nota de corte registrada en la convocatoria.</p>`;
}

function viewCartera() {
  const q = UI.cq.toLowerCase();
  const P = L('proyectos').filter(p => R.enCartera(p) && (UI.crol === 'todos' || p.rol === UI.crol) && (UI.cfase === 'todas' || p.fase === UI.cfase) &&
    (!q || [p.codigo, p.titulo, p.entidades, p.responsable].join(' ').toLowerCase().includes(q)));
  const byInst = {}; P.forEach(p => { const k = conv(p.conv).instrumento || 'Otros'; ((byInst[k] ||= {})[p.conv] ||= []).push(p); });
  const rest = p => { const d = R.diasEntre(hoy(), R.terminoEfectivo(p)); return d === null ? '—' : d < 0 ? '<span class="muted">Terminado</span>' : d + ' días'; };
  const term = p => !R.terminoEfectivo(p) ? 'Por confirmar' : p.nuevaTermino ? `${fmtD(p.nuevaTermino)}<div class="small muted">Nueva fecha${p.actoTermino ? ' (' + esc(p.actoTermino) + ')' : ''}; original ${fmtD(p.termino)}</div>` : fmtD(p.termino);
  return `<h2>Cartera en ejecución</h2>
  <p class="lede">Proyectos adjudicados con participación UNAB, agrupados por instrumento y concurso. Cada fila abre la ficha completa del proyecto: postulación, resultado, ejecución, obligaciones, tareas y bitácora.</p>
  <div class="toolbar">
    <label>Buscar<input type="search" id="cq" data-ui="cq" value="${esc(UI.cq)}" maxlength="${R.LIM.corto}" placeholder="Código, título, entidad o director/a"></label>
    <label>Rol UNAB${sel('cRol', 'crol', R.ROLES.map(e => [e, e]), ['todos', 'Todos'])}</label>
    <label>Fase${sel('cFase', 'cfase', R.FASES.map(e => [e, e]), ['todas', 'Todas'])}</label>
    ${btn('Agregar proyecto adjudicado', 'data-action="nuevo" data-col="proyectos" data-estado="Adjudicado"', 'primary')}
    <button type="button" class="btn" data-action="csv" data-que="cartera">Exportar CSV</button>
  </div>
  ${Object.keys(R.INSTRUMENTOS).filter(k => byInst[k]).map(k => { const all = Object.values(byInst[k]).flat(); const tot = all.filter(p => p.rol === 'Beneficiaria principal').reduce((s, p) => s + (+p.monto || 0), 0);
    return `<section class="group"><header><h3><span class="swatch" style="background:${R.INSTRUMENTOS[k].color}"></span>${esc(R.INSTRUMENTOS[k].nombre)}</h3><span class="muted small">${all.length} proyecto(s); monto UNAB principal ${money(tot)}</span></header>
    ${Object.entries(byInst[k]).sort((a, b) => conv(b[0]).nombre.localeCompare(conv(a[0]).nombre)).map(([cid, ps]) => `<div class="concurso">${esc(conv(cid).nombre)} <span class="muted small">${esc(conv(cid).resolucion || '')}</span></div>
    <div class="tablewrap"><table><thead><tr><th>Código</th><th>Título y entidades</th><th>Duración</th><th class="num">Monto</th><th>Situación</th><th>Término vigente</th><th>Plazo restante</th></tr></thead><tbody>
    ${ps.map(p => fila(p, `<td class="code">${esc(p.codigo || '—')}</td><td class="title-cell">${esc(p.titulo)}<div class="small muted">${esc(p.entidades || '')}${p.responsable ? '; director/a: ' + esc(p.responsable) : ''}</div></td><td class="nowrap">${p.dur ? p.dur + ' meses' : '—'}</td><td class="num">${money(p.monto)}</td><td>${sitChip(p)}${p.origenLE ? `<div style="margin-top:4px">${chip('Activado desde lista de espera', 'info')}</div>` : ''}${p.estadoDGI ? `<div class="small muted">${esc(p.estadoDGI)}</div>` : ''}</td><td style="min-width:150px">${term(p)}</td><td class="nowrap">${rest(p)}</td>`)).join('')}
    </tbody></table></div>`).join('')}</section>`; }).join('') || '<div class="panel empty">Ningún proyecto coincide con los filtros.</div>'}
  <p class="note">Los proyectos con UNAB asociada no aparecen en la cuenta S&C de UNAB; su fecha de término debe confirmarse con la entidad principal.</p>`;
}

function segBtns(o) { return `<div class="seg" role="group" aria-label="Estado de la obligación">${R.OBL_EST.map(e => `<button type="button" data-action="estado-obl" data-id="${esc(o.id)}" data-v="${e}" aria-pressed="${o.estado === e}" ${editable() ? '' : 'disabled'}>${e}</button>`).join('')}</div>`; }
function oblFlag(o) {
  const d = R.diasEntre(hoy(), o.fecha);
  if (o.estado === 'Realizado') return ''; if (o.estado === 'Vencido') return chip('Vencido', 'danger');
  if (d !== null && d < 0) return chip(`Plazo superado hace ${-d} días`, 'danger');
  if (d !== null && d <= 30) return chip(`Vence en ${d} días`, 'warn'); return '';
}
const editLink = (col, id) => editable() ? `<button class="linkbtn" data-action="editar" data-col="${col}" data-id="${esc(id)}">Editar</button>` : '';
const lvl = n => n === 'Alta' || n === 'Alto' ? 'danger' : n === 'Media' || n === 'Medio' ? 'warn' : 'info';
function viewObligaciones() {
  let O = L('obligaciones'); const H = hoy();
  if (UI.oProy !== 'todos') O = O.filter(o => o.proyecto === UI.oProy);
  if (UI.oEst !== 'todos') O = O.filter(o => o.estado === UI.oEst);
  if (UI.oHoriz === '90') O = O.filter(o => o.estado !== 'Realizado' && R.diasEntre(H, o.fecha) <= 90);
  O = O.slice().sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  const codes = [...new Set(L('obligaciones').map(o => o.proyecto))].sort((a, b) => lab(a).localeCompare(lab(b)));
  const A = L('alertas').slice().sort((a, b) => ({ Alta: 0, Media: 1, Baja: 2 }[a.nivel] - { Alta: 0, Media: 1, Baja: 2 }[b.nivel]) || (a.fecha || '').localeCompare(b.fecha || ''));
  const Ri = L('riesgos').slice().sort((a, b) => (a.estado || '').localeCompare(b.estado || ''));
  return `<h2>Obligaciones, alertas y riesgos</h2>
  <p class="lede">Obligaciones derivadas de bases y convenios, alertas vigentes y riesgos de la cartera. El estado de cada obligación se actualiza con los botones de la columna Estado.</p>
  ${stripHTML(R.OBL_EST.map(e => [L('obligaciones').filter(o => o.estado === e).length, e]))}
  <h3>Obligaciones</h3>
  <div class="toolbar">
    <label>Proyecto${sel('oProy', 'oProy', codes.map(c => [c, lab(c)]), ['todos', 'Todos'])}</label>
    <label>Estado${sel('oEst', 'oEst', R.OBL_EST.map(e => [e, e]), ['todos', 'Todos'])}</label>
    <label>Horizonte${sel('oHoriz', 'oHoriz', [['90', 'Pendientes hasta 90 días']], ['todos', 'Todas las fechas'])}</label>
    ${btn('Agregar obligación', 'data-action="nuevo" data-col="obligaciones"', 'primary')}
  </div>
  <div class="tablewrap"><table><thead><tr><th>Fecha límite</th><th>Proyecto</th><th>Obligación</th><th>Responsable</th><th>Estado</th><th></th></tr></thead><tbody>
  ${O.length ? O.map(o => `<tr><td class="nowrap">${fmtD(o.fecha)}<div>${oblFlag(o)}</div></td><td class="code">${esc(lab(o.proyecto))}</td><td style="min-width:240px">${esc(o.obligacion)}${o.fuente ? `<div class="small muted">${esc(o.fuente)}</div>` : ''}</td><td>${esc(o.responsable || '—')}</td><td>${segBtns(o)}</td><td>${editLink('obligaciones', o.id)}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">Sin obligaciones para los filtros seleccionados.</td></tr>'}
  </tbody></table></div>
  <h3>Alertas</h3><div class="toolbar">${btn('Agregar alerta', 'data-action="nuevo" data-col="alertas"', 'primary')}</div>
  <div class="tablewrap"><table><thead><tr><th>Prioridad</th><th>Proyecto</th><th>Alerta</th><th>Responsable</th><th>Revisión</th><th>Estado</th><th></th></tr></thead><tbody>
  ${A.length ? A.map(a => `<tr><td>${chip(a.nivel, lvl(a.nivel))}</td><td class="code">${esc(lab(a.proyecto))}</td><td style="min-width:240px">${esc(a.alerta)}</td><td>${esc(a.responsable || '—')}</td><td class="nowrap">${fmtD(a.fecha)}</td><td>${esc(a.estado)}</td><td>${editLink('alertas', a.id)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Sin alertas registradas.</td></tr>'}
  </tbody></table></div>
  <h3>Riesgos</h3><div class="toolbar">${btn('Agregar riesgo', 'data-action="nuevo" data-col="riesgos"', 'primary')}</div>
  <div class="tablewrap"><table><thead><tr><th>Riesgo</th><th>Alcance</th><th>Probabilidad</th><th>Impacto</th><th>Mitigación</th><th>Responsable</th><th>Revisión</th><th>Estado</th><th></th></tr></thead><tbody>
  ${Ri.length ? Ri.map(r => `<tr><td style="min-width:220px">${esc(r.riesgo)}</td><td class="code">${esc(lab(r.proyecto))}</td><td>${chip(r.probabilidad, lvl(r.probabilidad))}</td><td>${chip(r.impacto, lvl(r.impacto))}</td><td style="min-width:200px">${esc(r.mitigacion || '')}</td><td>${esc(r.responsable || '—')}</td><td class="nowrap">${fmtD(r.fecha)}</td><td>${esc(r.estado)}</td><td>${editLink('riesgos', r.id)}</td></tr>`).join('') : '<tr><td colspan="9" class="empty">Sin riesgos registrados.</td></tr>'}
  </tbody></table></div>`;
}

// Fecha de ingreso de una tarea: la registrada o, para los compromisos sin ella, la fecha de su sesión.
const ingresoTarea = t => t.ingreso || (t.sesion && (ST.get('sesiones', t.sesion) || {}).fecha) || '';
const plazoDe = (t, H) => R.plazoTarea({ ...t, ingreso: ingresoTarea(t) }, H);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;
function celdaPlazo(t, H) {
  const p = plazoDe(t, H), sub = [];
  sub.push(ingresoTarea(t) ? `Ingreso ${fmtD(ingresoTarea(t))}` : 'Ingreso sin dato');
  if (p.reprogramada) sub.push(`Plazo original ${fmtD(p.original)}`);
  if (p.hecha) sub.push(t.cumplida ? `Cumplida ${fmtD(t.cumplida)}${p.dias !== null ? ` · ${dias(p.dias)}` : ''}${p.atraso === null ? '' : p.atraso ? ` · ${dias(p.atraso)} de atraso` : ' · a tiempo'}` : 'Cumplida, sin fecha registrada');
  else if (p.dias !== null) sub.push(`Abierta hace ${dias(p.dias)}`);
  return `<td style="min-width:170px"><div class="nowrap" style="${p.atrasada ? 'color:var(--primary-deep);font-weight:700' : ''}">${t.fecha ? `Vence ${fmtD(t.fecha)}` : 'Sin vencimiento'}${p.atrasada ? ` · ${dias(p.atraso)} de atraso` : ''}</div>${sub.map(x => `<div class="small muted">${x}</div>`).join('')}</td>`;
}
function tablaTareas(T, vacio) {
  const H = hoy();
  return `<div class="tablewrap"><table><thead><tr><th>Estado</th><th>Tipo</th><th>Tarea</th><th>Proyecto</th><th>Unidad y responsable</th><th>Plazo</th><th></th></tr></thead><tbody>
  ${T.length ? T.map(t => `<tr><td><select aria-label="Estado de la tarea" data-action-change="estado-tarea" data-id="${esc(t.id)}" ${editable() ? '' : 'disabled'}>${R.TAREA_EST.map(e => `<option ${e === t.estado ? 'selected' : ''}>${e}</option>`).join('')}</select></td><td>${esc(t.tipo)}${t.sesion && ST.get('sesiones', t.sesion) ? `<div class="small muted">Sesión ${esc(mesLargo(ST.get('sesiones', t.sesion).mes))}</div>` : ''}</td><td style="min-width:240px;white-space:pre-wrap">${esc(t.desc)}</td><td>${t.proyecto === R.CARTERA ? 'Cartera' : `<button class="linkbtn" data-action="ficha" data-id="${esc(t.proyecto)}">${esc(lab(t.proyecto))}</button><div class="small muted">${esc(proy(t.proyecto) ? proy(t.proyecto).estado : '')}</div>`}</td><td>${esc(t.unidad || '')}<div class="${t.resp ? 'small muted' : 'small'}" style="${t.resp ? '' : 'color:var(--primary-deep);font-weight:700'}">${esc(t.resp || 'Sin responsable')}</div></td>${celdaPlazo(t, H)}<td>${editLink('tareas', t.id)}</td></tr>`).join('') : `<tr><td colspan="7" class="empty">${vacio || 'Sin tareas para los filtros seleccionados.'}</td></tr>`}
  </tbody></table></div>`;
}
function viewTareas() {
  const q = UI.tq.toLowerCase(); const o = { 'Pendiente': 0, 'En curso': 1, 'Completada': 2 };
  const H = hoy(), est = t => UI.tEst === 'todos' || (UI.tEst === 'abiertas' ? t.estado !== 'Completada' : UI.tEst === 'atrasadas' ? plazoDe(t, H).atrasada : t.estado === UI.tEst);
  const T = L('tareas').filter(t => (UI.tTipo === 'todos' || t.tipo === UI.tTipo) && est(t) &&
    (!q || [t.desc, t.resp, lab(t.proyecto)].join(' ').toLowerCase().includes(q))).sort((a, b) => o[a.estado] - o[b.estado] || (a.fecha || '9').localeCompare(b.fecha || '9'));
  return `<h2>Tareas y compromisos</h2>
  <p class="lede">Acciones de seguimiento derivadas de los resultados (formalización, acompañamiento, reformulación) y compromisos acordados en las sesiones DGI–DITT, en una sola lista.</p>
  <div class="toolbar">
    <label>Buscar<input type="search" id="tq" data-ui="tq" value="${esc(UI.tq)}" maxlength="${R.LIM.corto}" placeholder="Tarea, responsable o proyecto"></label>
    <label>Tipo${sel('tTipo', 'tTipo', R.TAREA_TIPOS.map(e => [e, e]), ['todos', 'Todos'])}</label>
    <label>Estado${sel('tEst', 'tEst', [['abiertas', 'Abiertas'], ['atrasadas', 'Atrasadas']].concat(R.TAREA_EST.map(e => [e, e])), ['todos', 'Todos'])}</label>
    ${btn('Agregar tarea', 'data-action="nuevo" data-col="tareas"', 'primary')}
  </div>${resumenPlazos(T, H)}${tablaTareas(T)}<p class="note">${T.length} tareas. El atraso se cuenta en días corridos desde el vencimiento vigente hasta hoy o hasta la fecha de cumplimiento.</p>`;
}
// M8 (docs/MEJORAS.md): cumplimiento de plazos sobre las tareas del filtro actual.
function resumenPlazos(T, H) {
  const I = R.indicadoresTareas(T.map(t => ({ ...t, ingreso: ingresoTarea(t) })), H);
  const n = v => v === null ? '—' : dias(Math.round(v));
  return stripHTML([
    [`${I.atrasadas} de ${I.abiertas}`, `Abiertas con plazo vencido${I.atrasadas ? ` · atraso mediano ${n(I.atrasoAbiertas)}` : ''}`],
    [n(I.diasCumplimiento), `Tiempo mediano de cumplimiento, de ingreso a cierre (${I.conDias} completadas con fechas)`],
    [`${I.aTiempo} de ${I.medibles}`, `Completadas dentro del plazo vigente; ${I.aTiempoOriginal} dentro del plazo original${I.medibles - I.aTiempo ? ` · atraso mediano ${n(I.atrasoCompletadas)}` : ''}`],
    [I.reprogramadas, 'Tareas con vencimiento reprogramado']]);
}

function viewBitacora() {
  let B = L('bitacora'); if (UI.bProy !== 'todos') B = B.filter(b => b.proyecto === UI.bProy);
  B = B.slice().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const ps = L('proyectos').slice().sort((a, b) => (a.codigo || a.id).localeCompare(b.codigo || b.id));
  const ec = e => e === 'Resuelto' ? 'ok' : e === 'En trámite ANID' ? 'info' : 'warn';
  return `<h2>Bitácora de proyectos</h2>
  <p class="lede">Registro de gestiones por proyecto: prórrogas, transferencias, modificaciones, informes, rendiciones y seguimiento de listas de espera.</p>
  <div class="toolbar"><label>Proyecto${sel('bProy', 'bProy', ps.map(p => [p.id, (p.codigo || 'Sin código') + ' · ' + p.titulo.slice(0, 50)]), ['todos', 'Todos'])}</label>
  ${btn('Agregar registro', `data-action="nuevo" data-col="bitacora" ${UI.bProy !== 'todos' ? `data-proy="${esc(UI.bProy)}"` : ''}`, 'primary')}</div>
  <div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Proyecto</th><th>Tipo</th><th>Comentario</th><th>Estado</th><th>Responsable</th><th></th></tr></thead><tbody>
  ${B.length ? B.map(b => `<tr><td class="nowrap">${fmtD(b.fecha)}</td><td class="code">${esc(lab(b.proyecto))}</td><td>${esc(b.tipo)}</td><td style="min-width:260px;white-space:pre-wrap">${esc(b.descripcion)}${b.autorId ? `<div class="small muted">Registrado por <span data-uid="${esc(b.autorId)}">…</span></div>` : ''}</td><td>${chip(b.estado, ec(b.estado))}</td><td>${esc(b.responsable || '')}</td><td>${editLink('bitacora', b.id)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Sin registros.</td></tr>'}
  </tbody></table></div>`;
}

function viewSesiones() {
  const S = L('sesiones').slice().sort((a, b) => (b.mes || '').localeCompare(a.mes || ''));
  return `<h2>Sesiones de coordinación DGI–DITT</h2>
  <p class="lede">Reuniones mensuales de coordinación con sus temas y compromisos. Los compromisos se registran como tareas y aparecen también en «Tareas y compromisos».</p>
  <div class="toolbar">${btn('Registrar sesión', 'data-action="nuevo" data-col="sesiones"', 'primary')}</div>
  ${S.length ? S.map(s => { const T = L('tareas').filter(t => t.sesion === s.id); return `<article class="session">
    <header><h3>${esc(mesLargo(s.mes))}</h3><span class="muted small">${s.fecha ? 'Reunión del ' + fmtD(s.fecha) : 'Fecha por definir'}</span>
    <span style="margin-left:auto;display:flex;gap:8px">${btn('Editar sesión', `data-action="editar" data-col="sesiones" data-id="${esc(s.id)}"`, 'sm')}${btn('Agregar compromiso', `data-action="nuevo" data-col="tareas" data-sesion="${esc(s.id)}" data-tipo="Compromiso de sesión" data-proy="${R.CARTERA}"`, 'sm primary')}</span></header>
    <div class="cols"><div><span class="label">Participantes</span><p>${esc(s.participantes || '—')}</p></div><div><span class="label">Temas revisados</span><p>${esc(s.temas || '—')}</p></div></div>
    <div style="margin-bottom:12px"><span class="label">Comentarios</span><p style="margin:2px 0 0;white-space:pre-wrap">${esc(s.comentarios || '—')}</p></div>
    ${tablaTareas(T)}</article>`; }).join('') : '<div class="panel empty">Aún no hay sesiones registradas.</div>'}`;
}

function viewConvocatorias() {
  const C = L('convocatorias').slice().sort((a, b) => (b.cierre || '').localeCompare(a.cierre || ''));
  const reqs = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return i > 0 ? [x.slice(0, i), x.slice(i + 1).trim()] : ['', x]; });
  return `<h2>Convocatorias y requisitos</h2>
  <p class="lede">Concursos con participación UNAB, sus resultados agregados y las obligaciones de bases y convenios que rigen la ejecución.</p>
  <div class="toolbar">${btn('Agregar convocatoria', 'data-action="nuevo" data-col="convocatorias"', 'primary')}</div>
  ${C.map(c => { const P = L('proyectos').filter(p => p.conv === c.id); const rq = reqs(c.requisitos);
    return `<section class="panel"><div class="label" style="color:var(--primary)">${esc((R.INSTRUMENTOS[c.instrumento] || R.INSTRUMENTOS.Otros).nombre)}${c.agencia ? ' · ' + esc(c.agencia) : ''}</div>
    <h3 style="margin:4px 0 12px;font-size:18px;letter-spacing:0;text-transform:none">${esc(c.nombre)}</h3>
    <dl class="req"><dt>Cierre de postulación</dt><dd>${fmtD(c.cierre)}</dd><dt>Resolución de fallo</dt><dd>${esc(c.resolucion || 'Pendiente')}</dd>
    <dt>Registros UNAB</dt><dd>${P.length} (${P.filter(p => p.estado === 'Adjudicado').length} adjudicados, ${P.filter(p => p.estado === 'Lista de espera').length} en lista de espera)</dd>
    ${c.adjTotal !== '' && c.adjTotal != null ? `<dt>Totales del concurso</dt><dd>${esc(c.adjTotal)} adjudicados${c.leTotal !== '' && c.leTotal != null ? '; ' + esc(c.leTotal) + ' en lista de espera' : ''}${c.corte ? '; nota de corte ' + num2(c.corte) : ''}</dd>` : ''}
    ${c.bases ? `<dt>Bases y actos</dt><dd>${esc(c.bases)}</dd>` : ''}
    ${rq.map(([k, v]) => `<dt>${esc(k || 'Requisito')}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${c.nota ? `<p class="note">${esc(c.nota)}</p>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${btn('Editar', `data-action="editar" data-col="convocatorias" data-id="${esc(c.id)}"`, 'sm')}<button class="btn sm" data-action="ver-conv" data-id="${esc(c.id)}">Ver postulaciones</button></div></section>`; }).join('') || '<div class="panel empty">Sin convocatorias registradas.</div>'}
  <section class="panel"><h3>Normas comunes a los instrumentos ANID</h3>
  <dl class="req"><dt>Rendición de cuentas</dt><dd>Res. N° 30/2015 de la Contraloría General de la República, instructivo de rendición de cuentas de ANID y sistema de rendición electrónica.</dd>
  <dt>Situaciones pendientes</dt><dd>Informes finales, rendiciones y reintegros pendientes de proyectos anteriores impiden firmar nuevos convenios.</dd>
  <dt>Seguimiento</dt><dd>Plataforma de Seguimiento y Control de ANID; programación acordada con el ejecutivo o ejecutiva del proyecto.</dd></dl></section>`;
}

function viewDatos() {
  const { avisos } = R.validarConjunto(Object.fromEntries(R.COLS.map(c => [c, L(c)])), hoy());
  const H = L('historial').slice().sort((a, b) => (b.t || '').localeCompare(a.t || '')).slice(0, 80);
  return `<h2>Datos e historial</h2>
  <p class="lede">Calidad de los datos, respaldo e importación, y registro de cambios con autoría.</p>
  <section class="panel"><h3>Calidad de datos · ${avisos.length} avisos</h3>
  ${avisos.length ? `<ul class="dq">${avisos.map(a => `<li><span>${a.proy ? `<button class="linkbtn" data-action="ficha" data-id="${esc(a.proy)}">${esc(lab(a.proy))}</button>` : '<span class="muted">General</span>'}</span><span>${esc(a.msg)}</span></li>`).join('')}</ul>` : '<div class="empty">Sin inconsistencias detectadas.</div>'}
  <p class="note">Los avisos no bloquean la edición. Reglas en src/reglas.js.</p></section>
  <section class="panel"><h3>Respaldo e importación</h3>
  <p class="small" style="margin-top:0">Exportar JSON descarga todas las colecciones. Importar agrega o reemplaza registros por su identificador y no borra los demás.</p>
  <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" data-action="json">Exportar JSON</button><button class="btn" data-action="csv" data-que="postulaciones">CSV de postulaciones</button><button class="btn" data-action="csv" data-que="cartera">CSV de cartera</button>${btn('Importar JSON', 'data-action="importar"', 'primary')}</div></section>
  <section class="panel"><h3>Historial de cambios</h3>
  ${H.length ? `<div class="tablewrap"><table><thead><tr><th>Fecha y hora</th><th>Autoría</th><th>Acción</th><th>Registro</th><th>Detalle</th></tr></thead><tbody>${H.map(h => `<tr><td class="nowrap">${esc(new Date(h.t).toLocaleString('es-CL'))}</td><td>${h.autorId ? `<span data-uid="${esc(h.autorId)}">…</span>` : '<span class="muted">Sin identificar</span>'}</td><td>${esc(h.accion)}</td><td class="code">${esc(h.col)}${h.col === 'proyectos' ? ' · ' + esc(lab(h.doc)) : ''}</td><td>${esc(h.resumen)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Sin cambios registrados.</div>'}
  <p class="note">${compartido() ? 'La autoría se toma de la cuenta con la que cada persona abre la herramienta.' : 'En modo local no hay identificación de personas.'}</p></section>`;
}

const VIEWFN = { resumen: viewResumen, postulaciones: viewPostulaciones, 'listas-espera': viewListas, cartera: viewCartera, obligaciones: viewObligaciones, tareas: viewTareas, bitacora: viewBitacora, sesiones: viewSesiones, convocatorias: viewConvocatorias, datos: viewDatos };

/* ---------- Ficha de proyecto ---------- */
let fichaId = null;
function pasos(p) {
  const st = ['Postulación', 'Resultado', 'Ejecución', 'Cierre'];
  const i = ['En preparación', 'En evaluación'].includes(p.estado) ? 0 : p.estado !== 'Adjudicado' ? 1 : ['Cerrado', 'Término anticipado'].includes(p.fase) ? 3 : 2;
  const det = [p.envio ? 'Enviada ' + fmtD(p.envio) : esc(p.estado === 'No enviada' ? 'No enviada' : 'Sin fecha de envío'), esc(p.estado), R.enCartera(p) ? esc(p.fase || 'Sin fase') : '—', R.enCartera(p) ? 'Término ' + fmtD(R.terminoEfectivo(p)) : '—'];
  return `<div class="steps" aria-label="Etapa del ciclo de vida">${st.map((s, k) => `<div class="${k < i ? 'done' : k === i ? 'now' : ''}" ${k === i ? 'aria-current="step"' : ''}>${s}<small>${det[k]}</small></div>`).join('')}</div>`;
}
function hechos(p) {
  const c = conv(p.conv); const deriv = L('proyectos').filter(x => x.antecedente === p.id);
  const F = [['Convocatoria', esc(c.nombre)], ['Rol UNAB', esc(p.rol)], ['Responsable', esc(p.responsable || '—')], ['Entidades', esc(p.entidades || '—')], ['Región', esc(p.region || '—')], ['Revisora DGI', esc(p.revisora || '—')], ['Gestora DITT responsable', esc(p.gestora || '—')],
    ['Nota final', num2(p.nota)], ['Ranking', esc(p.ranking || '—')], ['Posición LE', p.posLE != null && p.posLE !== '' ? esc(p.posLE) + (p.estado === 'Lista de espera' ? ' (vigente ' + esc(R.posVigente(p, c)) + ')' : '') : '—']];
  if (R.enCartera(p)) F.push(['Resolución', esc(p.rexAdj || c.resolucion || '—')], ['Monto adjudicado', money(p.monto)], ['Duración', p.dur ? p.dur + ' meses' : '—'], ['Cuotas', esc(p.cuotas || '—')], ['Fuente', esc(p.fuente || '—')],
    ['Inicio estimado', fmtD(R.inicioEstimado(p))], ['Término oficial', fmtD(p.termino)], ['Nueva fecha de término', p.nuevaTermino ? fmtD(p.nuevaTermino) + (p.actoTermino ? `<div class="small muted">${esc(p.actoTermino)}</div>` : '') : 'Sin modificación'],
    ['Situación S&C', esc(p.sc || '—')], ['Informe final', esc(p.informeFinal || 'Sin dato')], ['Ejecutivo/a', esc(p.ejecutivo || '—')], ['Estado de gestión DGI', esc(p.estadoDGI || '—')]);
  if (p.antecedente) F.push(['Repostulación de', `<button class="linkbtn" data-action="ficha" data-id="${esc(p.antecedente)}">${esc(lab(p.antecedente))} · ${esc(conv(proy(p.antecedente)?.conv).nombre)}</button>`]);
  if (deriv.length) F.push(['Repostulada en', deriv.map(d => `<button class="linkbtn" data-action="ficha" data-id="${esc(d.id)}">${esc(lab(d.id))} · ${esc(conv(d.conv).nombre)}</button>`).join('<br>')]);
  if (p.repostulacion) F.push(['Convocatoria siguiente', esc(p.repostulacion)]);
  return `<p style="margin-top:0;font-weight:600">${esc(p.titulo)}</p>${pasos(p)}<div class="facts">${F.map(([k, v]) => `<div><span>${k}</span>${v}</div>`).join('')}</div>${p.obs ? `<p class="note" style="white-space:pre-wrap">${esc(p.obs)}</p>` : ''}`;
}
function listasFicha(id) {
  const p = proy(id), H = hoy();
  const O = L('obligaciones').filter(o => o.proyecto === id).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const T = L('tareas').filter(t => t.proyecto === id);
  const B = L('bitacora').filter(b => b.proyecto === id).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const A = L('alertas').filter(a => a.proyecto === id && a.estado !== 'Cerrada');
  const Hs = L('historial').filter(h => h.col === 'proyectos' && h.doc === id).sort((a, b) => (b.t || '').localeCompare(a.t || '')).slice(0, 10);
  return `<div style="display:flex;align-items:center;gap:12px;margin:8px 0 6px"><h4 style="margin:0">Tareas</h4>${btn('Agregar tarea', `data-action="nuevo" data-col="tareas" data-proy="${esc(id)}"`, 'sm primary')}<span class="small muted">Sugeridas: ${esc(R.tareasSugeridas(p).join(' · '))}</span></div>
  ${tablaTareas(T, 'Sin tareas registradas para este proyecto.')}
  ${R.enCartera(p) ? `<div style="display:flex;align-items:center;gap:12px;margin:18px 0 6px"><h4 style="margin:0">Obligaciones e hitos</h4>${btn('Agregar obligación', `data-action="nuevo" data-col="obligaciones" data-proy="${esc(id)}"`, 'sm primary')}</div>
  <div class="tablewrap"><table><thead><tr><th>Fecha</th><th>Obligación</th><th>Estado</th><th></th></tr></thead><tbody>${O.length ? O.map(o => `<tr><td class="nowrap">${fmtD(o.fecha)}<div>${oblFlag(o)}</div></td><td>${esc(o.obligacion)}<div class="small muted">${esc(o.responsable || 'Sin responsable')}</div></td><td>${segBtns(o)}</td><td>${editLink('obligaciones', o.id)}</td></tr>`).join('') : '<tr><td colspan="4" class="empty">Sin obligaciones registradas.</td></tr>'}</tbody></table></div>` : ''}
  ${A.length ? `<h4 style="margin-top:18px">Alertas abiertas</h4><ul class="plain">${A.map(a => `<li>${chip(a.nivel, lvl(a.nivel))}<span>${esc(a.alerta)}</span></li>`).join('')}</ul>` : ''}
  <div style="display:flex;align-items:center;gap:12px;margin:18px 0 6px"><h4 style="margin:0">Bitácora</h4>${btn('Agregar registro', `data-action="nuevo" data-col="bitacora" data-proy="${esc(id)}"`, 'sm primary')}</div>
  ${B.length ? `<ul class="plain">${B.map(b => `<li><span class="nowrap">${fmtD(b.fecha)}</span><span><b>${esc(b.tipo)}</b>, ${esc(b.estado)}<br><span style="white-space:pre-wrap">${esc(b.descripcion)}</span> ${editLink('bitacora', b.id)}</span></li>`).join('')}</ul>` : '<div class="empty">Sin registros en la bitácora.</div>'}
  ${Hs.length ? `<h4 style="margin-top:18px">Cambios en este registro</h4><ul class="plain">${Hs.map(h => `<li><span class="nowrap small">${esc(new Date(h.t).toLocaleDateString('es-CL'))}</span><span class="small">${esc(h.accion)}: ${esc(h.resumen)}${h.autorId ? ` · <span data-uid="${esc(h.autorId)}">…</span>` : ''}</span></li>`).join('')}</ul>` : ''}`;
}
function openFicha(id) {
  const p = proy(id); if (!p) return;
  fichaId = id; const dlg = $('#pdlg');
  if (!dlg.open) dlg._volver = document.activeElement;
  dlg.innerHTML = `<div class="dlg-head"><h3 id="pdTitle">${esc(p.codigo || 'Sin código')}</h3><span id="pdChips"></span><button type="button" class="btn sm x" data-action="cerrar-ficha">Cerrar</button></div>
  <div class="dlg-body"><div id="pdHechos"></div>
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin:0 0 18px">${btn('Editar proyecto', `data-action="editar" data-col="proyectos" data-id="${esc(id)}"`, 'sm primary')}${btn('Eliminar', `data-action="eliminar" data-col="proyectos" data-id="${esc(id)}"`, 'sm danger')}</div>
  <div id="pdListas"></div></div>`;
  refrescarFicha();
  if (!dlg.open) dlg.showModal();
}
function refrescarFicha() {
  const dlg = $('#pdlg'); if (!dlg.open && !$('#pdHechos')) return;
  const p = proy(fichaId); if (!p) { if (dlg.open) dlg.close(); return; }
  $('#pdChips').innerHTML = estadoChip(p) + ' ' + sitChip(p);
  $('#pdHechos').innerHTML = hechos(p); $('#pdListas').innerHTML = listasFicha(fichaId);
}

/* ---------- Formularios ---------- */
function opcionesRef(c) {
  if (c.ref === 'convocatorias') return L('convocatorias').slice().sort((a, b) => (b.cierre || '').localeCompare(a.cierre || '')).map(x => [x.id, x.nombre]);
  if (c.ref === 'proyectos') return (c.cartera ? [[R.CARTERA, 'Cartera completa']] : []).concat(L('proyectos').slice().sort((a, b) => (a.codigo || '~').localeCompare(b.codigo || '~')).map(x => [x.id, (x.codigo || 'Sin código') + ' · ' + x.titulo.slice(0, 60)]));
  if (c.ref === 'sesiones') return L('sesiones').map(x => [x.id, mesLargo(x.mes)]);
  return [];
}
function campoHTML(c, v) {
  const id = 'f_' + c.k, req = c.req ? 'required' : '', val = v ?? '';
  const lbl = `${esc(c.l)}${c.req ? ' *' : ''}`;
  if (c.t === 'enum' || c.t === 'ref' || c.t === 'bool') {
    const opts = c.t === 'enum' ? c.opts.map(o => [o, o]) : c.t === 'bool' ? [['false', 'No'], ['true', 'Sí']] : opcionesRef(c);
    const cur = c.t === 'bool' ? String(!!v) : String(val);
    return `<label for="${id}">${lbl}<select id="${id}" name="${c.k}" ${req}>${c.req || c.t === 'bool' ? '' : '<option value="">Sin dato</option>'}${opts.map(([o, t]) => `<option value="${esc(o)}" ${String(o) === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  }
  if (c.t === 'largo') return `<label for="${id}">${lbl}<textarea id="${id}" name="${c.k}" maxlength="${R.LIM.largo}" ${req}>${esc(val)}</textarea></label>`;
  const type = { num: 'number', entero: 'number', fecha: 'date', mes: 'month' }[c.t] || 'text';
  const extra = c.t === 'num' ? 'step="any" min="0"' : c.t === 'entero' ? 'step="1" min="0"' : `maxlength="${R.LIM.corto}"`;
  return `<label for="${id}">${lbl}<input id="${id}" name="${c.k}" type="${type}" value="${esc(val)}" ${extra} ${req}></label>`;
}
function leerForm(form, campos) {
  const fd = new FormData(form), o = {};
  for (const c of campos) {
    if (!fd.has(c.k)) continue;
    const v = String(fd.get(c.k) ?? '').trim();
    o[c.k] = c.t === 'num' ? (v === '' ? '' : Number(v)) : c.t === 'entero' ? (v === '' ? '' : Number(v)) : c.t === 'bool' ? v === 'true' : v;
  }
  return o;
}
function nuevoIdProyecto(codigo) { const c = String(codigo || '').toUpperCase().replace(/\s+/g, ''); return R.RE_ID.test(c) && !proy(c) ? c : ST.uid('p'); }
function abrirForm(col, id, preset) {
  const s = R.SCHEMA[col], rec = id ? ST.get(col, id) : null;
  if (id && !rec) return;
  const base = rec ? (rec.actualizado || '') : undefined;
  const v = rec ? { ...rec } : { ...preset };
  const campos = s.campos.filter(c => !c.oculto);
  let cuerpo = '';
  if (col === 'proyectos') {
    const secs = [...new Set(campos.map(c => c.sec))];
    cuerpo = secs.map(sec => `<fieldset><legend>${esc(sec)}</legend>${sec === 'Ejecución' ? '<span class="hint">Completar cuando el resultado es «Adjudicado».</span>' : ''}<div class="row2">${campos.filter(c => c.sec === sec).map(c => campoHTML(c, v[c.k])).join('')}</div></fieldset>`).join('');
  } else cuerpo = campos.map(c => campoHTML(c, v[c.k])).join('');
  const dlg = $('#dlg'); dlg._volver = document.activeElement;
  dlg.innerHTML = `<form id="frm" novalidate>
    <div class="dlg-head"><h3 id="dlgTitle">${rec ? 'Editar' : 'Agregar'} ${esc(s.titulo)}</h3><button type="button" class="btn sm x" data-action="cerrar-form">Cerrar</button></div>
    <div class="dlg-body form">${cuerpo}<p class="note">* Campo obligatorio.</p></div>
    <div class="dlg-foot">${rec ? `<button type="button" class="btn danger left" data-action="eliminar" data-col="${col}" data-id="${esc(id)}">Eliminar</button>` : ''}<button type="button" class="btn" data-action="cerrar-form">Cancelar</button><button type="submit" class="btn primary">Guardar</button></div></form>`;
  $('#frm').onsubmit = async e => {
    e.preventDefault();
    const o = { ...(rec || {}), ...(preset && !rec ? preset : {}), ...leerForm(e.target, campos) };
    if (col === 'proyectos' && o.estado === 'Adjudicado' && !o.fase) o.fase = 'Por iniciar';
    const nid = id || (col === 'proyectos' ? nuevoIdProyecto(o.codigo) : ST.uid(col.slice(0, 1)));
    const sub = e.submitter || $('#frm button[type=submit]'); sub.disabled = true;
    const r = await ST.save(col, nid, o, base);
    sub.disabled = false;
    if (!r.ok) { toast(r.motivo, 6000); return; }
    dlg.close(); toast(rec ? 'Cambios guardados' : 'Registro agregado');
    if (col === 'proyectos' && !rec) openFicha(nid);
  };
  dlg.showModal();
}

/* ---------- Exportación e importación ---------- */
let dl = null;
async function descargar(nombre, data, type) {
  if (dl) { try { await dl.save({ filename: nombre, data: new Blob([data], { type }) }); return; } catch (e) { /* otra vía */ } }
  if (window.top === window) { const u = URL.createObjectURL(new Blob([data], { type })); const a = document.createElement('a'); a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); return; }
  try { await navigator.clipboard.writeText(data); toast('Copiado al portapapeles'); } catch (e) { toast('No fue posible exportar'); }
}
function csv(que) {
  const n = v => v === '' || v == null ? '' : String(v).replace('.', ',');
  const P = que === 'cartera' ? L('proyectos').filter(R.enCartera) : filtrarPostulaciones();
  if (que === 'plantilla') {
    // Plantilla de carga masiva: postulaciones del filtro y, al final, los datos de su convocatoria.
    const H = ['ID', 'Código', 'Convocatoria', 'Título', 'Responsable', 'Rol UNAB', 'Revisora DGI', 'Gestora DITT', 'Resultado', 'Posición LE', 'Nota', 'Ranking',
      'Adjudicado por activación de lista de espera', 'Resolución de adjudicación', 'Monto', 'Envío', 'Repostulación', 'Observaciones',
      'Resolución de fallo', 'Nota de corte', 'Adjudicados (total concurso)', 'Lista de espera (total concurso)', 'Posiciones de lista de espera ya activadas'];
    const rows = P.map(p => { const c = conv(p.conv); return [p.id, p.codigo, c.nombre, p.titulo, p.responsable, p.rol, p.revisora, p.gestora, p.estado, p.posLE, n(p.nota), p.ranking,
      p.origenLE ? 'Sí' : '', p.rexAdj, p.monto, p.envio, p.repostulacion, p.obs, c.resolucion, n(c.corte), c.adjTotal, c.leTotal, c.activadosLE]; });
    return '\uFEFF' + [H].concat(rows).map(r => r.map(R.celdaCSV).join(';')).join('\r\n');
  }
  const H = que === 'cartera'
    ? ['ID', 'Código', 'Convocatoria', 'Instrumento', 'Título', 'Rol UNAB', 'Director/a', 'Entidades', 'Monto', 'Duración', 'Fase', 'Situación S&C', 'Término oficial', 'Nueva fecha de término', 'Informe final', 'Obligaciones pendientes', 'Tareas abiertas']
    : ['ID', 'Código', 'Convocatoria', 'Título', 'Responsable', 'Rol UNAB', 'Revisora DGI', 'Gestora DITT', 'Resultado', 'Posición LE', 'Nota', 'Ranking', 'Monto', 'Envío', 'Repostulación', 'Tareas abiertas', 'Observaciones'];
  const rows = P.map(p => que === 'cartera'
    ? [p.id, p.codigo, conv(p.conv).nombre, conv(p.conv).instrumento, p.titulo, p.rol, p.responsable, p.entidades, p.monto, p.dur, p.fase, p.sc, p.termino, p.nuevaTermino, p.informeFinal, L('obligaciones').filter(o => o.proyecto === p.id && o.estado !== 'Realizado').length, abiertasDe(p.id)]
    : [p.id, p.codigo, conv(p.conv).nombre, p.titulo, p.responsable, p.rol, p.revisora, p.gestora, p.estado, p.posLE, n(p.nota), p.ranking, p.monto, p.envio, p.repostulacion, abiertasDe(p.id), p.obs]);
  return '﻿' + [H].concat(rows).map(r => r.map(R.celdaCSV).join(';')).join('\r\n');
}
async function importar(file) {
  if (file.size > 5e6) { toast('El archivo supera 5 MB'); return; }
  let D; try { D = JSON.parse(await file.text()); } catch (e) { toast('El archivo no es JSON válido'); return; }
  const { errores, avisos } = R.validarConjunto(D, hoy());
  const cuenta = R.COLS.map(c => `${(D[c] || []).length} ${c}`).join(', ');
  const dlg = $('#dlg'); dlg._volver = document.activeElement;
  dlg.innerHTML = `<div class="dlg-head"><h3 id="dlgTitle">Importar datos</h3><button type="button" class="btn sm x" data-action="cerrar-form">Cerrar</button></div>
  <div class="dlg-body">${errores.length ? `<p><strong>No se puede importar: ${errores.length} errores.</strong></p><ul class="small">${errores.slice(0, 15).map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : `<p>El archivo contiene ${esc(cuenta)}.</p><p class="small muted">${avisos.length} avisos de calidad de datos (se revisan después en «Datos e historial»). Los registros con el mismo identificador se reemplazan; los demás se conservan.</p>`}</div>
  <div class="dlg-foot"><button type="button" class="btn" data-action="cerrar-form">Cancelar</button>${errores.length ? '' : '<button type="button" class="btn primary" id="bImpOk">Importar</button>'}</div>`;
  dlg.showModal();
  const ok = $('#bImpOk');
  if (ok) ok.onclick = async () => { ok.disabled = true; ok.textContent = 'Importando…'; const r = await ST.importar(D, (i, t) => { ok.textContent = `Importando ${i} de ${t}…`; }); dlg.close(); toast(r.ok ? `${r.n} registros importados` : r.motivo, 7000); };
}

/* ---------- Carga masiva ---------- */
const URL_CONVERSOR = 'https://github.com/cacorojasgon/repositorio_proyectos_VRID#carga-masiva-desde-la-planilla-de-proyectos';
function cargaMasiva() {
  const dlg = $('#dlg'); dlg._volver = document.activeElement;
  const n = filtrarPostulaciones().length;
  dlg.innerHTML = `<div class="dlg-head"><h3 id="dlgTitle">Carga masiva</h3><button type="button" class="btn sm x" data-action="cerrar-form">Cerrar</button></div>
  <div class="dlg-body">
  <h4>Planilla CSV</h4>
  <p class="small" style="margin-top:0">Para correcciones, resoluciones de adjudicación o postulaciones nuevas.</p>
  <ol class="small">
    <li>Descarga la plantilla: trae las ${n} postulaciones del filtro actual, con su ID. Para una resolución, filtra antes por convocatoria.</li>
    <li>Edítala en Excel y guárdala como CSV. Puedes borrar las columnas que no cambias; una celda vacía no cambia nada y «(borrar)» vacía el campo.</li>
    <li>Sin ID, la fila se busca por código de la agencia; si no existe, se agrega como postulación nueva (requiere título, convocatoria, rol UNAB y resultado).</li>
    <li>Las últimas columnas son de la convocatoria de cada fila (resolución de fallo, nota de corte, totales y posiciones de lista de espera activadas). Basta cambiar el valor en una fila de esa convocatoria; una fila sin ID ni código, solo con la convocatoria, actualiza nada más que la convocatoria.</li>
    <li>Antes de guardar verás cada cambio y los errores, si los hay.</li>
  </ol>
  <div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn" data-action="csv" data-que="plantilla">Descargar plantilla</button><button type="button" class="btn primary" data-action="elegir-csv">Cargar planilla CSV</button></div>
  <h4 style="margin-top:18px">Archivo JSON</h4>
  <p class="small" style="margin-top:0">Respaldo o carga desde la planilla de proyectos. Agrega o reemplaza registros completos por su identificador; no borra los demás. Es el archivo que genera el conversor de la planilla de proyectos (ver README).</p>
  <div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn" data-action="importar">Importar JSON</button><a class="btn" href="${URL_CONVERSOR}" target="_blank" rel="noopener noreferrer">Instrucciones del conversor</a></div>
  <p class="note">El conversor se ejecuta en un computador con Python; las instrucciones se abren en una pestaña nueva.</p>
  </div>`;
  dlg.showModal();
}
async function cargarCSV(file) {
  if (file.size > 5e6) { toast('El archivo supera 5 MB'); return; }
  const D = { convocatorias: L('convocatorias'), proyectos: L('proyectos') };
  const nuevoId = (codigo, usados) => { const c = String(codigo || '').toUpperCase().replace(/\s+/g, ''); return R.RE_ID.test(c) && !usados.has(c) ? c : ST.uid('p'); };
  const { errores, cambios, convs, ignoradas, sinCambio } = R.cargaCSV(await file.text(), D, nuevoId);
  const nuevos = cambios.filter(c => c.nuevo).length, campos = cambios.reduce((s, c) => s + c.dif.length, 0);
  const v = x => x === '' || x == null ? '—' : esc(typeof x === 'boolean' ? (x ? 'Sí' : 'No') : typeof x === 'number' ? x.toLocaleString('es-CL') : x);
  const detC = convs.flatMap(c => c.dif.map(d => `<tr><td>${esc(c.rec.nombre)} <span class="small muted">(convocatoria)</span></td><td>${esc(d.l)}</td><td>${v(d.antes)}</td><td>${v(d.despues)}</td></tr>`)).join('');
  const det = detC + cambios.slice(0, 60).flatMap(c => c.dif.map(d => `<tr><td class="code">${esc(c.rec.codigo || c.id)}${c.nuevo ? ' <span class="small muted">(nueva)</span>' : ''}</td><td>${esc(d.l)}</td><td>${d.k === 'conv' ? esc(conv(d.antes).nombre) : v(d.antes)}</td><td>${d.k === 'conv' ? esc(conv(d.despues).nombre) : v(d.despues)}</td></tr>`)).join('');
  const dlg = $('#dlg'); dlg._volver = document.activeElement;
  dlg.innerHTML = `<div class="dlg-head"><h3 id="dlgTitle">Carga masiva: revisión</h3><button type="button" class="btn sm x" data-action="cerrar-form">Cerrar</button></div>
  <div class="dlg-body">${errores.length ? `<p><strong>No se puede cargar: ${errores.length} errores.</strong> Corrige la planilla y vuelve a cargarla; no se guardó nada.</p><ul class="small">${errores.slice(0, 20).map(e => `<li>${esc(e)}</li>`).join('')}</ul>` :
    cambios.length || convs.length ? `<p>${cambios.length - nuevos} postulaciones con cambios (${campos} campos) y ${nuevos} nuevas${convs.length ? `; ${convs.length} convocatorias con cambios` : ''}. ${sinCambio} filas sin cambios.</p>` : `<p>La planilla no trae cambios (${sinCambio} filas iguales a la base).</p>`}
  ${ignoradas.length ? `<p class="small muted">Columnas ignoradas: ${esc(ignoradas.join(', '))}.</p>` : ''}
  ${!errores.length && det ? `<div class="tablewrap"><table><thead><tr><th>Registro</th><th>Campo</th><th>Antes</th><th>Después</th></tr></thead><tbody>${det}</tbody></table></div>${cambios.length > 60 ? `<p class="note">Se muestran las primeras 60 postulaciones.</p>` : ''}` : ''}</div>
  <div class="dlg-foot"><button type="button" class="btn" data-action="cerrar-form">Cancelar</button>${!errores.length && (cambios.length || convs.length) ? `<button type="button" class="btn primary" id="bCsvOk">Guardar ${[cambios.length ? `${cambios.length} postulaciones` : '', convs.length ? `${convs.length} convocatorias` : ''].filter(Boolean).join(' y ')}</button>` : ''}</div>`;
  dlg.showModal();
  const ok = $('#bCsvOk');
  if (ok) ok.onclick = async () => {
    // La importación valida el archivo por sí solo: se incluyen las convocatorias y postulaciones anteriores referidas.
    const P = cambios.map(c => c.rec), ids = new Set(P.map(p => p.id));
    const ants = [...new Set(P.map(p => p.antecedente).filter(a => a && !ids.has(a)))].map(proy).filter(Boolean);
    // Las convocatorias modificadas van con sus cambios; las demás referidas, tal como están.
    const mod = new Map(convs.map(c => [c.id, c.rec]));
    const C = [...new Set(P.concat(ants).map(p => p.conv).concat([...mod.keys()]))].map(id => mod.get(id) || ST.get('convocatorias', id)).filter(Boolean);
    ok.disabled = true; ok.textContent = 'Guardando…';
    const r = await ST.importar({ convocatorias: C, proyectos: P.concat(ants) }, (i, t) => { ok.textContent = `Guardando ${i} de ${t}…`; });
    dlg.close(); toast(r.ok ? [cambios.length ? `${cambios.length} postulaciones` : '', convs.length ? `${convs.length} convocatorias` : ''].filter(Boolean).join(' y ') + ' actualizadas o agregadas' : r.motivo, 7000);
  };
}

/* ---------- Render ---------- */
function setConn() {
  const el = $('#conn'), t = $('#connText'); el.classList.remove('shared', 'local');
  if (ST.mode === 'sin-sesion') { el.classList.add('local'); t.textContent = 'Ingresa con tu cuenta para ver los datos'; return; }
  if (compartido()) {
    el.classList.add(ST.cargado ? 'shared' : 'local');
    t.textContent = ST.sinRespuesta ? 'La base compartida no responde; la edición está bloqueada' : !ST.cargado ? 'Cargando datos compartidos…' : ST.puedeEscribir ? 'Datos compartidos con el equipo' : 'Datos compartidos · solo lectura';
  } else if (ST.mode === 'local') { el.classList.add('local'); t.textContent = 'Modo local: los cambios quedan solo en este navegador' + (ST.demo ? ' · demostración' : ''); }
}
let pend = false;
function render() { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; renderAhora(); }); }
function renderAhora() {
  const v = vistaActual(), main = $('#main');
  const ae = document.activeElement, aid = ae && ae.id && main.contains(ae) ? ae.id : null, selr = aid && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
  if (ST.mode === 'sin-sesion') { setConn(); vistaIngreso(); return; }
  $('#nav').innerHTML = VISTAS.map(([k, l]) => `<a href="#${k}" ${k === v ? 'aria-current="page"' : ''}>${l}</a>`).join('') + '<p class="navnote">Fuentes: plataforma de Seguimiento y Control ANID, bases y resoluciones de cada concurso, registros DGI y DITT.</p>';
  main.innerHTML = (ST.error ? `<div class="banner">${esc(ST.error)}</div>` : '') + VIEWFN[v]();
  if (aid) { const el = document.getElementById(aid); if (el) { el.focus(); if (selr && el.setSelectionRange) try { el.setSelectionRange(selr[0], selr[1]); } catch (e) { /* tipo sin selección */ } } }
  if ($('#pdlg').open) refrescarFicha();
  setConn();
  const ids = [...document.querySelectorAll('[data-uid]')].map(x => x.dataset.uid);
  if (ids.length) ST.nombres(ids).then(m => document.querySelectorAll('[data-uid]').forEach(x => { x.textContent = m[x.dataset.uid] || 'Persona del equipo'; }));
}

/* ---------- Eventos ---------- */
function confirmar(b, fn) { if (b.dataset.ok) { delete b.dataset.ok; fn(); return; } b.dataset.ok = '1'; const t = b.textContent; b.textContent = 'Confirmar eliminación'; setTimeout(() => { if (b.dataset.ok) { delete b.dataset.ok; b.textContent = t; } }, 4000); }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-action]'); if (!b) return; const d = b.dataset, a = d.action;
  if (a === 'ficha') openFicha(d.id);
  else if (a === 'cerrar-ficha') $('#pdlg').close();
  else if (a === 'cerrar-form') $('#dlg').close();
  else if (a === 'nuevo') {
    const pre = {};
    if (d.proy) pre.proyecto = d.proy; if (d.tipo) pre.tipo = d.tipo; if (d.sesion) pre.sesion = d.sesion;
    if (['tareas', 'obligaciones', 'alertas', 'riesgos', 'bitacora'].includes(d.col)) { pre.fecha = d.col === 'tareas' || d.col === 'obligaciones' ? '' : hoy(); pre.estado = { tareas: 'Pendiente', obligaciones: 'Pendiente', alertas: 'Abierta', riesgos: 'Activo', bitacora: 'Abierto' }[d.col]; if (d.col === 'bitacora') pre.fecha = hoy(); }
    if (d.col === 'tareas' && !pre.tipo) { const p = proy(pre.proyecto); pre.tipo = p ? R.tareasSugeridas(p)[0] : 'Otra'; }
    if (d.col === 'tareas') { const ses = d.sesion && ST.get('sesiones', d.sesion); pre.ingreso = (ses && ses.fecha) || hoy(); }
    if (d.col === 'tareas' && d.sesion) pre.unidad = 'DGI y DITT';
    if (d.col === 'proyectos') { pre.estado = d.estado || 'En evaluación'; pre.rol = 'Beneficiaria principal'; pre.conv = UI.conv !== 'todas' ? UI.conv : (L('convocatorias')[0] || {}).id || ''; if (pre.estado === 'Adjudicado') pre.fase = 'Por iniciar'; }
    if (d.col === 'convocatorias') pre.instrumento = 'FONIS';
    if (d.col === 'sesiones') { const n = new Date(); pre.mes = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'); pre.participantes = 'DGI; DITT'; }
    abrirForm(d.col, null, pre);
  }
  else if (a === 'editar') abrirForm(d.col, d.id);
  else if (a === 'eliminar') confirmar(b, async () => { const r = await ST.remove(d.col, d.id); if (!r.ok) { toast(r.motivo, 6000); return; } if ($('#dlg').open) $('#dlg').close(); toast('Registro eliminado'); });
  else if (a === 'estado-obl') { const r = await ST.patch('obligaciones', d.id, { estado: d.v }); toast(r.ok ? 'Estado actualizado: ' + d.v : r.motivo); }
  else if (a === 'ver-conv') { UI.conv = d.id; location.hash = '#postulaciones'; }
  else if (a === 'csv') descargar(`${d.que}_${hoy()}.csv`, csv(d.que), 'text/csv');
  else if (a === 'json') descargar(`seguimiento_id_${hoy()}.json`, JSON.stringify(ST.exportar(), null, 1), 'application/json');
  else if (a === 'importar') $('#fImp').click();
  else if (a === 'carga') cargaMasiva();
  else if (a === 'elegir-csv') $('#fCsv').click();
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'fImp') { const f = t.files[0]; t.value = ''; if (f) importar(f); return; }
  if (t.id === 'fCsv') { const f = t.files[0]; t.value = ''; if (f) cargarCSV(f); return; }
  if (t.dataset.actionChange === 'estado-tarea') { const r = await ST.patch('tareas', t.dataset.id, { estado: t.value }); toast(r.ok ? 'Tarea actualizada' : r.motivo); return; }
  if (t.dataset.ui && t.tagName === 'SELECT') { UI[t.dataset.ui] = t.value; render(); }
});
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.ui; if (k && e.target.tagName === 'INPUT') { UI[k] = e.target.value; render(); } });
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('tr.click')) { e.preventDefault(); openFicha(e.target.dataset.id); }
});
['#dlg', '#pdlg'].forEach(s => $(s).addEventListener('close', () => { const d = $(s); if (s === '#pdlg') fichaId = null; let v = d._volver;
  // Si la vista se volvió a dibujar, el elemento original ya no existe: se busca su equivalente.
  if (v && !document.contains(v) && v.dataset && v.dataset.id) v = document.querySelector(`[data-action="${v.dataset.action}"][data-id="${CSS.escape(v.dataset.id)}"]`);
  if (v && document.contains(v)) v.focus(); d._volver = null; }));
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

/* ---------- Identidad en el despliegue propio (Clerk) ---------- */
let clerk = null;
function vistaIngreso() {
  $('#nav').innerHTML = '';
  if (!$('#ingreso')) $('#main').innerHTML = '<h2>Ingresar</h2><p class="lede">Esta herramienta contiene información interna de proyectos. Ingresa con tu cuenta institucional.</p><div id="ingreso"></div>';
  if (clerk && !$('#ingreso').childElementCount) {
    try { clerk.mountSignIn($('#ingreso'), { forceRedirectUrl: location.href, signUpForceRedirectUrl: location.href }); }
    catch (e) { console.error('[ingreso]', e); $('#ingreso').innerHTML = '<div class="banner">No fue posible mostrar el formulario de ingreso. Recarga la página; si persiste, avisa a quien administra la herramienta.</div>'; }
  }
}
// Clerk se publica en dos paquetes: clerk-js (sesión) y ui (formularios). Ambos se sirven desde el dominio de Clerk
// de la instancia y se cargan en paralelo; los formularios se entregan a clerk.load como ui.ClerkUI.
function cargarScript(src, pk) {
  return new Promise((ok, mal) => {
    const sc = document.createElement('script');
    sc.src = src; sc.crossOrigin = 'anonymous'; sc.async = true; sc.dataset.clerkPublishableKey = pk;
    sc.onload = () => ok(); sc.onerror = () => mal(new Error('No fue posible cargar el servicio de identidad.'));
    document.head.appendChild(sc);
  });
}
async function cargarClerk(cfg) {
  const c = cfg.clerk, base = `https://${c.host}/npm/@clerk`;
  await Promise.all([
    cargarScript(`${base}/clerk-js@${c.version}/dist/clerk.browser.js`, c.publishableKey),
    cargarScript(`${base}/ui@${c.uiVersion || '1'}/dist/ui.browser.js`, c.publishableKey)
  ]);
  if (!window.Clerk || !window.__internal_ClerkUICtor) throw new Error('No fue posible cargar el servicio de identidad.');
  return window.Clerk;
}
async function iniciarServidor(cfg) {
  let token;
  if (cfg.pruebas) token = async () => window.__TOKEN_PRUEBA__ || 'prueba:u-prueba';
  else {
    try { clerk = await cargarClerk(cfg); await clerk.load({ telemetry: false, ui: { ClerkUI: window.__internal_ClerkUICtor }, ...(cfg.clerk.localization ? { localization: cfg.clerk.localization } : {}) }); }
    catch (e) { $('#main').innerHTML = `<div class="banner">${esc(e.message)}</div>`; return; }
    if (!clerk.user) { ST.mode = 'sin-sesion'; renderAhora(); return; }
    const caja = document.createElement('div'); caja.className = 'cuenta'; $('.topbar').appendChild(caja); clerk.mountUserButton(caja);
    token = () => clerk.session.getToken();
  }
  ST.init({ servidor: { api: cfg.api, token }, onChange: render });
}

/* ---------- Arranque ---------- */
let demo = null; try { demo = JSON.parse($('#demo').textContent || 'null'); } catch (e) { demo = null; }
let cfg = null; try { cfg = JSON.parse(($('#config') || {}).textContent || 'null'); } catch (e) { cfg = null; }
renderAhora();
if (cfg && cfg.api) iniciarServidor(cfg);
else ST.init({ claude: window.claude, demo, onChange: render });
if (window.claude && window.claude.use) window.claude.use('downloads').then(x => { dl = x; }).catch(() => { /* sin descargas */ });
})();
