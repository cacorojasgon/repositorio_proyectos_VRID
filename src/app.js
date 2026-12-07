/* Aplicación de seguimiento. Depende de globalThis.Reglas (src/reglas.js). */
(function () {
'use strict';
const R = Reglas;
const SRC = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
const leerPublicado = () => JSON.parse(document.getElementById('state').textContent);
let S = leerPublicado();
let BASE = R.huella(S);
const { ESTADOS, ROLES, TIPOS, ALLT, AEST, LIM } = R;
const ECOL = { 'Adjudicado': 'var(--acc)', 'Lista de espera': 'var(--le)', 'No adjudicado': 'var(--na)', 'En evaluación': 'var(--ev)', 'No enviada': 'var(--ne)' };
const ETXT = { 'Adjudicado': '#fff', 'Lista de espera': 'var(--bg)', 'No adjudicado': '#fff', 'En evaluación': 'var(--ink)', 'No enviada': 'var(--ink)' };
const ACOL = { 'Pendiente': 'var(--acc)', 'En curso': 'var(--le)', 'Completada': 'var(--na)' };
const TABS = [['resumen', 'Resumen'], ['postulaciones', 'Postulaciones'], ['acciones', 'Acciones de seguimiento'], ['convocatorias', 'Convocatorias']];
const KEY = 'seguimientoID:v2:' + location.pathname;
const F = { conv: new Set(), estado: new Set(), rol: new Set(), q: '' };
const AF = { tipo: '', estado: '', q: '' };
let tab = 'resumen', dirty = false, conflict = false, art = null, dl = null, lastFocus = null;

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clp = n => n === '' || n == null || isNaN(+n) ? '—' : '$' + Math.round(+n).toLocaleString('es-CL');
const mm = n => '$' + (n / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M';
const nota = n => n === '' || n == null ? '—' : (+n).toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fd = d => { if (!d) return '—'; const [y, m, dd] = d.split('-'); return dd + '-' + m + '-' + y; };
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const conv = id => S.conv.find(c => c.id === id) || { nombre: '—' };
const proy = id => S.proy.find(p => p.id === id);
const tag = (t, bg, fg) => `<span class="tag" style="background:${bg};color:${fg || '#fff'}">${esc(t)}</span>`;
const etag = e => tag(e, ECOL[e] || 'var(--n2)', ETXT[e]);
const pos = p => Number.isInteger(+p.posLE) && +p.posLE > 0 ? +p.posLE : Infinity;
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function toast(t, ms) { const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), ms || 3200); }

/* ---------- Persistencia local (borrador ligado a la versión publicada) ---------- */
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* sin almacenamiento */ } }
};
function mark() { dirty = true; S.upd = today(); ls.set(KEY, { base: BASE, estado: S }); status(); }
function status() {
  const st = $('st');
  if (conflict) st.innerHTML = '<strong class="warn">Conflicto de versiones</strong><br>exporta tus cambios en JSON y recarga';
  else st.innerHTML = dirty ? '<strong class="warn">Cambios sin guardar</strong><br>se conservan en este navegador' : 'Actualizado<br><strong>' + fd(S.upd) + '</strong>';
  $('bSave').disabled = !dirty || !art || conflict;
  $('bSave').title = art ? '' : 'Guardar solo está disponible dentro del entorno de artefactos de Claude; fuera de él usa Exportar JSON';
  $('bDesc').hidden = !dirty;
  $('bDraft').hidden = !ls.get(KEY + ':obsoleto');
}

/* ---------- Filtros y navegación ---------- */
function filtered() {
  const q = F.q.toLowerCase();
  return S.proy.filter(p => (!F.conv.size || F.conv.has(p.conv)) && (!F.estado.size || F.estado.has(p.estado)) && (!F.rol.size || F.rol.has(p.rol)) &&
    (!q || [p.folio, p.ir, p.titulo, p.entidades, p.revisora].join(' ').toLowerCase().includes(q)));
}
const validTab = t => TABS.some(([k]) => k === t);
function setTab(t) { tab = validTab(t) ? t : 'resumen'; try { history.replaceState(null, '', '#' + tab); } catch (e) { /* iframe sin historial */ } render(); }
function nav() { $('nav').innerHTML = TABS.map(([k, l]) => `<button role="tab" id="tab-${k}" aria-controls="app" aria-selected="${tab === k}" data-tab="${k}">${l}</button>`).join(''); $('app').setAttribute('aria-labelledby', 'tab-' + tab); }
function side() {
  const base = S.proy;
  const grp = (key, label, vals, get) => {
    const set = F[key];
    return `<section><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px"><span class="h2" style="margin:0">${label}</span>${set.size ? `<button class="fi" style="width:auto;padding:0;color:var(--acc)" data-clr="${key}">Quitar</button>` : ''}</div>` +
      vals.map(v => `<button class="fi" aria-pressed="${set.has(v.k)}" data-f="${key}" data-v="${esc(v.k)}"><span>${esc(v.l)}</span><span>${base.filter(p => get(p) === v.k).length}</span></button>`).join('') + '</section>';
  };
  return `<aside aria-label="Filtros"><section><label class="lbl" for="q">Búsqueda</label><input class="input" id="q" type="search" maxlength="${LIM.corto}" placeholder="Folio, investigador/a, título" value="${esc(F.q)}" style="margin-top:6px"></section>` +
    grp('conv', 'Convocatoria', S.conv.map(c => ({ k: c.id, l: c.nombre })), p => p.conv) + grp('estado', 'Estado', ESTADOS.map(e => ({ k: e, l: e })), p => p.estado) + grp('rol', 'Rol UNAB', ROLES.map(e => ({ k: e, l: e })), p => p.rol) + '</aside>';
}
const fila = (p, cells) => `<tr class="ck" tabindex="0" data-p="${esc(p.id)}" aria-label="Abrir ficha de ${esc(p.ir)}">${cells}</tr>`;

/* ---------- Vistas ---------- */
function kpis(L) {
  const ids = new Set(L.map(p => p.id)); const acc = S.acc.filter(a => ids.has(a.proy)); const c = e => L.filter(p => p.estado === e).length;
  const E = R.enviadas(L); const tasa = R.tasaAdjudicacion(L); const mejor = R.mejorPosicionLE(L);
  const m = L.filter(p => p.estado === 'Adjudicado').reduce((s, p) => s + (+p.monto || 0), 0);
  const abiertas = acc.filter(a => a.estado !== 'Completada');
  const K = [
    ['Postulaciones enviadas', E.length, (L.length - E.length) + ' registradas que no se enviaron'],
    ['Adjudicados', c('Adjudicado'), tasa === null ? 'sin postulaciones enviadas' : Math.round(tasa * 100) + '% sobre enviadas'],
    ['Lista de espera', c('Lista de espera'), 'mejor posición: ' + (mejor ?? '—')],
    ['No adjudicados', c('No adjudicado'), c('En evaluación') + ' en evaluación'],
    ['Monto adjudicado', mm(m), 'subsidio adjudicado por la agencia'],
    ['Acciones abiertas', abiertas.length, abiertas.filter(a => !a.resp).length + ' sin responsable']
  ];
  return '<div class="kpis">' + K.map(k => `<div class="kpi"><span class="lbl">${esc(k[0])}</span><b>${esc(k[1])}</b><small>${esc(k[2])}</small></div>`).join('') + '</div>';
}
function calidad(L) {
  const ids = new Set(L.map(p => p.id));
  const { avisos } = R.validarEstado(S);
  const A = avisos.filter(a => a.proy === null || ids.has(a.proy));
  if (!A.length) return '<div class="sec"><h2 class="h2">Calidad de datos</h2><div class="sub">Sin inconsistencias detectadas en la selección.</div></div>';
  return `<div class="sec"><h2 class="h2">Calidad de datos · ${A.length} avisos</h2><ul class="dq">${A.map(a => { const p = a.proy && proy(a.proy); return `<li><span>${p ? `<button data-p="${esc(p.id)}">${esc(p.ir || p.id)}</button><div class="sub">${esc(p.folio || 'sin folio')}</div>` : '<span class="sub">General</span>'}</span><span>${esc(a.msg)}</span></li>`; }).join('')}</ul><p class="sub" style="margin:10px 0 0">Reglas en src/reglas.js. Los avisos no bloquean la edición.</p></div>`;
}
function resumen() {
  const L = filtered(); let h = kpis(L);
  h += '<div class="sec"><h2 class="h2">Resultado por convocatoria</h2>' + (S.conv.filter(c => !F.conv.size || F.conv.has(c.id)).map(c => {
    const P = L.filter(p => p.conv === c.id); const n = P.length || 1;
    return `<div style="margin-bottom:18px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px"><strong>${esc(c.nombre)}</strong><span class="sub">${P.length} postulaciones · ${esc(c.resolucion || 'sin resolución')}</span></div><div class="sbar" role="img" aria-label="${esc(ESTADOS.map(e => e + ': ' + P.filter(p => p.estado === e).length).join(', '))}">${ESTADOS.map(e => { const k = P.filter(p => p.estado === e).length; return k ? `<div title="${esc(e)}: ${k}" style="width:${k / n * 100}%;background:${ECOL[e]}"></div>` : ''; }).join('')}</div><div class="leg">${ESTADOS.map(e => { const k = P.filter(p => p.estado === e).length; return k ? `<span><i style="background:${ECOL[e]}"></i>${esc(e)} <strong>${k}</strong></span>` : ''; }).join('')}</div></div>`;
  }).join('') || '<div class="empty">Sin convocatorias.</div>') + '</div>';
  const le = L.filter(p => p.estado === 'Lista de espera').sort((a, b) => pos(a) - pos(b));
  h += '<div class="grid2"><div class="sec"><h2 class="h2">Lista de espera · posición y nota</h2>' + (le.length ? `<table class="stack"><thead><tr><th>Pos.</th><th>Investigador/a</th><th>Convocatoria</th><th class="num">Nota</th><th class="num">Dif. corte</th></tr></thead><tbody>${le.map(p => {
    const c = conv(p.conv); const d = c.corte !== '' && c.corte != null && p.nota !== '' ? (+p.nota - +c.corte) : null;
    return fila(p, `<td data-l="Pos." style="font-weight:800">${esc(p.posLE || '—')}</td><td data-l="Investigador/a">${esc(p.ir)}<div class="sub">${esc(p.folio)}</div></td><td data-l="Convocatoria">${esc(c.nombre)}</td><td data-l="Nota" class="num">${nota(p.nota)}</td><td data-l="Dif. corte" class="num" style="color:${d !== null && d >= -0.001 ? 'var(--acc)' : 'var(--n7)'}">${d === null ? '—' : (d >= 0 ? '+' : '') + d.toFixed(2)}</td>`);
  }).join('')}</tbody></table><p class="sub" style="margin:10px 0 0">Diferencia respecto de la nota de corte registrada en la convocatoria.</p>` : '<div class="empty">Sin proyectos en lista de espera.</div>') + '</div>';
  const ids = new Set(L.map(p => p.id)); const A = S.acc.filter(a => ids.has(a.proy)); const max = Math.max(1, ...ALLT.map(t => A.filter(a => a.tipo === t).length));
  h += '<div class="sec"><h2 class="h2">Acciones de seguimiento por tipo</h2>' + ALLT.map(t => { const all = A.filter(a => a.tipo === t); if (!all.length) return ''; const pd = all.filter(a => a.estado !== 'Completada').length; return `<div class="row"><span>${esc(t)}</span><div class="t"><div style="width:${all.length / max * 100}%;background:${pd ? 'var(--acc)' : 'var(--na)'}"></div></div><span class="v">${pd}/${all.length}</span></div>`; }).join('') + '<p class="sub" style="margin:10px 0 0">Pendientes o en curso / total registradas.</p></div></div>';
  const adj = L.filter(p => p.estado === 'Adjudicado');
  h += '<div class="sec"><h2 class="h2">Proyectos adjudicados</h2>' + (adj.length ? `<table class="stack"><thead><tr><th>Folio</th><th>Investigador/a</th><th>Título</th><th>Ranking</th><th class="num">Nota</th><th class="num">Monto</th></tr></thead><tbody>${adj.map(p => fila(p, `<td data-l="Folio" style="white-space:nowrap">${esc(p.folio)}</td><td data-l="Investigador/a">${esc(p.ir)}</td><td data-l="Título" class="tit">${esc(p.titulo)}</td><td data-l="Ranking">${esc(p.ranking || '—')}</td><td data-l="Nota" class="num">${nota(p.nota)}</td><td data-l="Monto" class="num" style="font-weight:700">${clp(p.monto)}</td>`)).join('')}</tbody></table>` : '<div class="empty">Sin proyectos adjudicados en la selección.</div>') + '</div>';
  return h + calidad(L);
}
function postulaciones() {
  const L = filtered(); const ord = { 'Adjudicado': 0, 'Lista de espera': 1, 'En evaluación': 2, 'No adjudicado': 3, 'No enviada': 4 };
  L.sort((a, b) => ord[a.estado] - ord[b.estado] || pos(a) - pos(b) || a.ir.localeCompare(b.ir, 'es'));
  return `<div class="sec"><div class="bar"><span class="h2" style="margin:0">${L.length} postulaciones</span><button class="btn s" data-new="p">Agregar postulación</button></div>` + (L.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Folio</th><th>Investigador/a</th><th>Título</th><th>Convocatoria</th><th>Rol UNAB</th><th>Revisora DGI</th><th>Estado</th><th class="num">Pos. LE</th><th class="num">Nota</th><th class="num">Monto</th><th>Acciones</th></tr></thead><tbody>${L.map(p => {
    const A = S.acc.filter(a => a.proy === p.id); const pd = A.filter(a => a.estado !== 'Completada').length;
    return fila(p, `<td data-l="Folio" style="white-space:nowrap">${esc(p.folio || '—')}</td><td data-l="Investigador/a">${esc(p.ir)}</td><td data-l="Título" class="tit">${esc(p.titulo)}</td><td data-l="Convocatoria" style="white-space:nowrap">${esc(conv(p.conv).nombre)}</td><td data-l="Rol UNAB">${esc(p.rol)}</td><td data-l="Revisora DGI">${esc(p.revisora || '')}</td><td data-l="Estado">${etag(p.estado)}</td><td data-l="Pos. LE" class="num">${esc(p.posLE || '')}</td><td data-l="Nota" class="num">${p.nota === '' ? '' : nota(p.nota)}</td><td data-l="Monto" class="num">${p.monto ? clp(p.monto) : ''}</td><td data-l="Acciones" style="white-space:nowrap">${A.length ? `<strong style="color:${pd ? 'var(--acc)' : 'var(--n7)'}">${pd}</strong> <span class="sub">de ${A.length} abiertas</span>` : '<span class="sub">—</span>'}</td>`);
  }).join('')}</tbody></table></div>` : '<div class="empty">Ninguna postulación coincide con los filtros.</div>') + '</div>';
}
function acciones() {
  const ids = new Set(filtered().map(p => p.id)); const q = AF.q.toLowerCase();
  const A = S.acc.filter(a => ids.has(a.proy) && (!AF.tipo || a.tipo === AF.tipo) && (!AF.estado || a.estado === AF.estado) && (!q || [a.desc, a.resp, proy(a.proy)?.ir].join(' ').toLowerCase().includes(q)));
  const o = { 'Pendiente': 0, 'En curso': 1, 'Completada': 2 }; A.sort((a, b) => o[a.estado] - o[b.estado] || (a.fecha || '9').localeCompare(b.fecha || '9'));
  const sel = (id, opts, v, ph, lab) => `<select class="input" id="${id}" aria-label="${lab}" style="width:auto"><option value="">${ph}</option>${opts.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  return `<div class="sec"><div class="bar"><div style="display:flex;gap:8px;flex-wrap:wrap">${sel('afT', ALLT, AF.tipo, 'Todos los tipos', 'Filtrar por tipo')}${sel('afE', AEST, AF.estado, 'Todos los estados', 'Filtrar por estado')}<input class="input" id="afQ" type="search" aria-label="Buscar en acciones" maxlength="${LIM.corto}" placeholder="Buscar en acciones" value="${esc(AF.q)}" style="width:220px"></div><span class="sub">${A.length} acciones · los filtros laterales también aplican</span></div>` + (A.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Estado</th><th>Tipo</th><th>Acción</th><th>Proyecto</th><th>Responsable</th><th>Fecha compromiso</th><th><span class="sr">Editar</span></th></tr></thead><tbody>${A.map(a => {
    const p = proy(a.proy) || {}; const venc = a.fecha && a.estado !== 'Completada' && a.fecha < today();
    return `<tr><td data-l="Estado"><select class="input" aria-label="Estado de la acción" data-ae="${esc(a.id)}" style="min-height:30px;padding:3px 6px;font-size:12px;width:auto;border-left:4px solid ${ACOL[a.estado]}">${AEST.map(x => `<option${x === a.estado ? ' selected' : ''}>${x}</option>`).join('')}</select></td><td data-l="Tipo">${esc(a.tipo)}</td><td data-l="Acción" class="tit">${esc(a.desc)}</td><td data-l="Proyecto"><button class="fi" style="padding:0;text-decoration:underline;display:inline" data-p="${esc(p.id)}">${esc(p.ir || '—')}</button><div class="sub">${esc(p.folio || '')} · ${esc(p.estado || '')}</div></td><td data-l="Responsable">${a.resp ? esc(a.resp) : '<span class="warn">Sin asignar</span>'}</td><td data-l="Fecha" style="white-space:nowrap;${venc ? 'color:var(--acc);font-weight:700' : ''}">${fd(a.fecha)}${venc ? ' · vencida' : ''}</td><td><button class="btn s" data-ea="${esc(a.id)}">Editar</button></td></tr>`;
  }).join('')}</tbody></table></div>` : '<div class="empty">No hay acciones con estos filtros.</div>') + '</div>';
}
function convocatorias() {
  return `<main><div class="sec"><div class="bar"><span class="h2" style="margin:0">${S.conv.length} convocatorias registradas</span><button class="btn s" data-new="c">Agregar convocatoria</button></div><div class="ccs">${S.conv.map(c => {
    const P = S.proy.filter(p => p.conv === c.id);
    return `<div class="cc"><div class="lbl" style="color:var(--acc)">${esc(c.agencia || '')}</div><div style="font-size:20px;font-weight:800;margin:4px 0 10px">${esc(c.nombre)}</div><table><tbody>${[['Instrumento', c.instrumento], ['Período', c.periodo], ['Cierre postulación', fd(c.cierre)], ['Resolución de fallo', c.resolucion || 'Pendiente'], ['Adjudicados (total concurso)', c.adjTotal], ['Lista de espera (total concurso)', c.leTotal], ['Nota de corte', c.corte ? nota(c.corte) : '—'], ['Postulaciones UNAB', P.length]].map(r => `<tr><td class="sub">${r[0]}</td><td class="num" style="font-weight:600">${esc(r[1] === '' ? '—' : r[1] ?? '—')}</td></tr>`).join('')}</tbody></table>${c.nota ? `<p class="sub" style="margin:10px 0 12px">${esc(c.nota)}</p>` : ''}<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn s" data-ec="${esc(c.id)}">Editar</button><button class="btn s" data-vc="${esc(c.id)}">Ver postulaciones</button></div></div>`;
  }).join('')}</div></div></main>`;
}
function render() {
  nav();
  if (tab === 'convocatorias') $('app').innerHTML = convocatorias();
  else $('app').innerHTML = '<div class="wrap">' + side() + '<main>' + (tab === 'acciones' ? acciones() : tab === 'postulaciones' ? postulaciones() : resumen()) + '</main></div>';
  status();
}

/* ---------- Panel lateral (diálogo) ---------- */
const fld = (k, l, v, type, opts, w) => `<label class="${w ? 'w' : ''}"><span class="lbl">${l}</span>${opts ? `<select class="input" name="${k}">${opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}"${String(val) === String(v ?? '') ? ' selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`
  : type === 'area' ? `<textarea class="input" name="${k}" maxlength="${LIM.largo}">${esc(v)}</textarea>`
  : `<input class="input" name="${k}" type="${type || 'text'}" value="${esc(v)}"${type === 'number' ? ' step="any" min="0"' : ` maxlength="${LIM.corto}"`}>`}</label>`;
function drawer(html, titulo) {
  if (!$('ov')) lastFocus = document.activeElement;
  $('ovl').innerHTML = `<div class="ov" id="ov"><div class="dr" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" tabindex="-1">${html}</div></div>`;
  $('ovl').querySelector('.dr').focus();
}
function close() {
  if (!$('ov')) return;
  $('ovl').innerHTML = '';
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  else { const t = document.querySelector('[role=tab][aria-selected=true]'); t && t.focus(); }
  lastFocus = null;
}
function read(form) { const o = {}; for (const e of form.elements) if (e.name) o[e.name] = e.type === 'number' ? (e.value === '' ? '' : +e.value) : e.value.trim(); return o; }
function openP(id) {
  const isNew = !id;
  const p = isNew ? { id: uid('p'), conv: S.conv[0]?.id || '', folio: '', ir: '', titulo: '', rol: 'Beneficiaria principal', revisora: '', envio: '', estado: 'En evaluación', posLE: '', nota: '', monto: '', ranking: '', entidades: '', obs: '' } : proy(id);
  if (!p) return;
  const A = S.acc.filter(a => a.proy === p.id);
  drawer(`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:16px"><div><div class="lbl" style="color:var(--acc)">${isNew ? 'Nueva postulación' : esc(conv(p.conv).nombre) + ' · ' + esc(p.folio || 'sin folio')}</div><div style="font-size:19px;font-weight:800;line-height:1.2;margin-top:4px">${esc(p.ir || 'Postulación')}</div></div><button class="btn s" data-x>Cerrar</button></div>
<form id="fp" class="fg" novalidate>${fld('conv', 'Convocatoria', p.conv, 0, S.conv.map(c => [c.id, c.nombre]))}${fld('folio', 'Folio', p.folio)}${fld('ir', 'Investigador/a responsable', p.ir)}${fld('rol', 'Rol UNAB', p.rol, 0, ROLES)}${fld('titulo', 'Título', p.titulo, 'area', 0, 1)}${fld('entidades', 'Entidades beneficiarias', p.entidades, 0, 0, 1)}${fld('estado', 'Estado', p.estado, 0, ESTADOS)}${fld('revisora', 'Revisora DGI', p.revisora)}${fld('posLE', 'Posición lista de espera', p.posLE, 'number')}${fld('nota', 'Nota final', p.nota, 'number')}${fld('ranking', 'Ranking', p.ranking)}${fld('monto', 'Monto adjudicado ($)', p.monto, 'number')}${fld('envio', 'Fecha de envío a la agencia', p.envio, 'date')}<span></span>${fld('obs', 'Observaciones', p.obs, 'area', 0, 1)}
<div class="w" style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap"><div style="display:flex;gap:8px"><button class="btn p" type="submit">${isNew ? 'Agregar' : 'Aplicar cambios'}</button><button class="btn" type="button" data-x>Cancelar</button></div>${isNew ? '' : `<button class="btn" type="button" data-delp="${esc(p.id)}" style="color:var(--acc)">Eliminar postulación</button>`}</div></form>
${isNew ? '' : `<div style="margin-top:28px;border-top:2px solid var(--div);padding-top:16px"><div class="bar"><span class="h2" style="margin:0">Acciones de seguimiento</span><button class="btn s" data-na="${esc(p.id)}">Agregar acción</button></div><p class="sub" style="margin:-6px 0 12px">Sugeridas para este estado: ${esc((TIPOS[p.estado] || []).join(' · '))}</p>${A.length ? A.map(a => `<div class="ac"><div><strong>${esc(a.tipo)}</strong> ${tag(a.estado, ACOL[a.estado])}<div style="margin-top:3px">${esc(a.desc)}</div><div class="sub">${esc(a.resp || 'Sin responsable')} · ${fd(a.fecha)}</div></div><button class="btn s" data-ea="${esc(a.id)}">Editar</button></div>`).join('') : '<div class="sub">Sin acciones registradas.</div>'}</div>`}`, isNew ? 'Nueva postulación' : 'Ficha de ' + (p.ir || 'postulación'));
  $('fp').onsubmit = e => {
    e.preventDefault(); const o = read(e.target);
    const er = R.erroresProyecto(o); if (er.length) { toast(er[0]); return; }
    Object.assign(p, o); if (isNew) S.proy.push(p); mark(); render(); openP(p.id); toast(isNew ? 'Postulación agregada' : 'Cambios aplicados');
  };
}
function openA(id, proyId) {
  const isNew = !id;
  const a = isNew ? (() => { const p = proy(proyId); return { id: uid('a'), proy: proyId, tipo: (TIPOS[p?.estado] || ALLT)[0], desc: '', resp: '', fecha: '', estado: 'Pendiente' }; })() : S.acc.find(x => x.id === id);
  if (!a) return; const p = proy(a.proy) || {};
  drawer(`<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:16px"><div><div class="lbl" style="color:var(--acc)">${isNew ? 'Nueva acción' : 'Acción de seguimiento'}</div><div style="font-size:19px;font-weight:800;margin-top:4px">${esc(p.ir || '')}</div><div class="sub">${esc(p.folio || '')} · ${esc(p.estado || '')}</div></div><button class="btn s" data-x>Cerrar</button></div>
<form id="fa" class="fg" novalidate>${fld('tipo', 'Tipo', a.tipo, 0, ALLT)}${fld('estado', 'Estado', a.estado, 0, AEST)}${fld('desc', 'Descripción', a.desc, 'area', 0, 1)}${fld('resp', 'Responsable', a.resp)}${fld('fecha', 'Fecha compromiso', a.fecha, 'date')}
<div class="w" style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap"><div style="display:flex;gap:8px"><button class="btn p" type="submit">${isNew ? 'Agregar' : 'Aplicar cambios'}</button><button class="btn" type="button" data-back="${esc(p.id || '')}">Volver al proyecto</button></div>${isNew ? '' : `<button class="btn" type="button" data-dela="${esc(a.id)}" style="color:var(--acc)">Eliminar acción</button>`}</div></form>`, isNew ? 'Nueva acción' : 'Acción de seguimiento');
  $('fa').onsubmit = e => {
    e.preventDefault(); const o = read(e.target);
    if (!o.desc) { toast('Describe la acción'); return; }
    Object.assign(a, o); if (isNew) S.acc.push(a); mark(); render(); openP(a.proy); toast(isNew ? 'Acción agregada' : 'Acción actualizada');
  };
}
function openC(id) {
  const isNew = !id;
  const c = isNew ? { id: uid('c'), nombre: '', agencia: 'ANID', instrumento: '', periodo: '2026-2027', resolucion: '', cierre: '', adjTotal: '', leTotal: '', corte: '', nota: '' } : S.conv.find(x => x.id === id);
  if (!c) return;
  drawer(`<div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:16px"><div><div class="lbl" style="color:var(--acc)">${isNew ? 'Nueva convocatoria' : 'Convocatoria'}</div><div style="font-size:19px;font-weight:800;margin-top:4px">${esc(c.nombre || 'Sin nombre')}</div></div><button class="btn s" data-x>Cerrar</button></div>
<form id="fc" class="fg" novalidate>${fld('nombre', 'Nombre', c.nombre)}${fld('instrumento', 'Instrumento', c.instrumento)}${fld('agencia', 'Agencia / subdirección', c.agencia, 0, 0, 1)}${fld('periodo', 'Período de seguimiento', c.periodo)}${fld('cierre', 'Cierre de postulación', c.cierre, 'date')}${fld('resolucion', 'Resolución de fallo', c.resolucion, 0, 0, 1)}${fld('adjTotal', 'Adjudicados (total concurso)', c.adjTotal, 'number')}${fld('leTotal', 'Lista de espera (total)', c.leTotal, 'number')}${fld('corte', 'Nota de corte', c.corte, 'number')}<span></span>${fld('nota', 'Notas', c.nota, 'area', 0, 1)}
<div class="w" style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap"><div style="display:flex;gap:8px"><button class="btn p" type="submit">${isNew ? 'Agregar' : 'Aplicar cambios'}</button><button class="btn" type="button" data-x>Cancelar</button></div>${isNew || S.proy.some(p => p.conv === c.id) ? '' : `<button class="btn" type="button" data-delc="${esc(c.id)}" style="color:var(--acc)">Eliminar convocatoria</button>`}</div></form>`, isNew ? 'Nueva convocatoria' : 'Convocatoria');
  $('fc').onsubmit = e => {
    e.preventDefault(); const o = read(e.target);
    if (!o.nombre) { toast('Indica el nombre'); return; }
    if (['adjTotal', 'leTotal', 'corte'].some(k => o[k] !== '' && !(o[k] >= 0))) { toast('Los valores numéricos no pueden ser negativos'); return; }
    Object.assign(c, o); if (isNew) S.conv.push(c); mark(); close(); render(); toast(isNew ? 'Convocatoria agregada' : 'Cambios aplicados');
  };
}

/* ---------- Exportación e importación ---------- */
function csv() {
  const H = ['Convocatoria', 'Folio', 'Investigador/a', 'Título', 'Rol UNAB', 'Revisora DGI', 'Estado', 'Posición LE', 'Nota', 'Ranking', 'Monto', 'Envío', 'Entidades', 'Acciones abiertas', 'Observaciones'];
  const n = v => v === '' || v == null ? '' : String(v).replace('.', ',');
  return '﻿' + [H.map(R.celdaCSV).join(';')].concat(filtered().map(p => [conv(p.conv).nombre, p.folio, p.ir, p.titulo, p.rol, p.revisora, p.estado, p.posLE, n(p.nota), p.ranking, p.monto, p.envio, p.entidades,
    S.acc.filter(a => a.proy === p.id && a.estado !== 'Completada').map(a => a.tipo + ': ' + a.desc).join(' | '), p.obs].map(R.celdaCSV).join(';'))).join('\r\n');
}
async function descargar(name, data, type) {
  if (dl) { try { await dl.save({ filename: name, data: new Blob([data], { type }) }); return; } catch (e) { /* se intenta otra vía */ } }
  if (window.top === window) {
    const u = URL.createObjectURL(new Blob([data], { type })); const a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); return;
  }
  try { await navigator.clipboard.writeText(data); toast('Copiado al portapapeles'); } catch (e) { toast('No fue posible exportar'); }
}
$('bCsv').onclick = () => descargar('seguimiento_postulaciones_' + today() + '.csv', csv(), 'text/csv');
$('bJson').onclick = () => descargar('seguimiento_postulaciones_' + today() + '.json', JSON.stringify(S, null, 1), 'application/json');
$('bDraft').onclick = () => { const d = ls.get(KEY + ':obsoleto'); if (d) descargar('borrador_anterior_' + today() + '.json', JSON.stringify(d.estado, null, 1), 'application/json'); };
$('bImp').onclick = () => $('fImp').click();
$('fImp').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 2e6) { toast('El archivo supera 2 MB'); return; }
  let o; try { o = JSON.parse(await f.text()); } catch (err) { toast('El archivo no es JSON válido'); return; }
  const { errores } = R.validarEstado(o);
  if (errores.length) { toast(`No se importó: ${errores.length} errores. Primero: ${errores[0]}`, 6000); return; }
  S = o; mark(); close(); render(); toast(`Importadas ${S.proy.length} postulaciones. Revisa y guarda para publicar.`);
};
$('bDesc').onclick = e => {
  const b = e.currentTarget;
  if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Confirmar descarte'; setTimeout(() => { delete b.dataset.ok; b.textContent = 'Descartar cambios'; }, 4000); return; }
  delete b.dataset.ok; b.textContent = 'Descartar cambios';
  ls.del(KEY); S = leerPublicado(); dirty = false; close(); render(); toast('Se restauró la versión publicada');
};
$('bSave').onclick = async () => {
  if (!art || conflict) return;
  const { errores } = R.validarEstado(S);
  if (errores.length) { toast(`No se guardó: ${errores[0]}`, 6000); return; }
  $('bSave').disabled = true; $('bSave').textContent = 'Guardando…';
  const json = JSON.stringify(S).replace(/</g, '\\u003c');
  const html = SRC.replace(/(<script type="application\/json" id="state">)[\s\S]*?(<\/script>)/, (m, a, b) => a + '\n' + json + '\n' + b);
  try { await art.publish(html); BASE = R.huella(S); ls.del(KEY); dirty = false; toast('Cambios guardados'); }
  catch (err) {
    if (err && err.code === 'conflict') { conflict = true; toast('Otra persona guardó una versión más reciente. Exporta tus cambios en JSON y recarga la página.', 8000); }
    else toast('No fue posible guardar: ' + (err && err.code || 'error'));
  }
  $('bSave').textContent = 'Guardar cambios'; status();
};

/* ---------- Eventos ---------- */
function eliminar(t, fn) { if (t.dataset.ok) fn(); else { t.dataset.ok = 1; t.textContent = 'Confirmar eliminación'; } }
document.addEventListener('click', e => {
  const t = e.target.closest('button,tr.ck,#ov'); if (!t || t.closest('header')) return; const d = t.dataset;
  if (t.id === 'ov') { if (e.target === t) close(); return; }
  if (d.tab) return setTab(d.tab);
  if (d.f) { const s = F[d.f]; s.has(d.v) ? s.delete(d.v) : s.add(d.v); render(); const n = document.querySelector(`[data-f="${d.f}"][data-v="${CSS.escape(d.v)}"]`); n && n.focus(); return; }
  if (d.clr) { F[d.clr].clear(); return render(); }
  if (d.p) return openP(d.p);
  if (d.new === 'p') return openP(); if (d.new === 'c') return openC();
  if (d.ea) return openA(d.ea); if (d.na) return openA(null, d.na); if (d.ec) return openC(d.ec);
  if (d.vc) { F.conv = new Set([d.vc]); return setTab('postulaciones'); }
  if ('x' in d) return close(); if ('back' in d) return d.back ? openP(d.back) : close();
  if (d.delp) return eliminar(t, () => { S.proy = S.proy.filter(p => p.id !== d.delp); S.acc = S.acc.filter(a => a.proy !== d.delp); mark(); close(); render(); toast('Postulación eliminada'); });
  if (d.dela) return eliminar(t, () => { const a = S.acc.find(x => x.id === d.dela); S.acc = S.acc.filter(x => x.id !== d.dela); mark(); render(); openP(a.proy); toast('Acción eliminada'); });
  if (d.delc) return eliminar(t, () => { S.conv = S.conv.filter(c => c.id !== d.delc); mark(); close(); render(); toast('Convocatoria eliminada'); });
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q' || t.id === 'afQ') { if (t.id === 'q') F.q = t.value; else AF.q = t.value; const p = t.selectionStart; render(); const n = $(t.id); n.focus(); n.setSelectionRange(p, p); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'afT') { AF.tipo = t.value; render(); $('afT').focus(); }
  else if (t.id === 'afE') { AF.estado = t.value; render(); $('afE').focus(); }
  else if (t.dataset.ae) { const a = S.acc.find(x => x.id === t.dataset.ae); if (a && AEST.includes(t.value)) { a.estado = t.value; mark(); render(); } }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') return close();
  const tr = e.target.closest && e.target.closest('tr.ck');
  if (tr && e.target === tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openP(tr.dataset.p); return; }
  if (e.key === 'Tab' && $('ov')) {
    const f = [...$('ov').querySelectorAll('button,input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && !x.hidden);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement.classList.contains('dr'))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (validTab(h) && h !== tab) { tab = h; render(); } });

/* ---------- Arranque ---------- */
{
  const h = (location.hash || '').slice(1); if (validTab(h)) tab = h;
  const b = ls.get(KEY); const dec = R.decidirBorrador(S, b);
  if (dec === 'aplicar' && R.validarEstado(b.estado).errores.length === 0) { S = b.estado; dirty = true; }
  else if (dec === 'obsoleto') { ls.set(KEY + ':obsoleto', b); ls.del(KEY); setTimeout(() => toast('Se encontró un borrador local hecho sobre una versión anterior; no se aplicó. Puedes descargarlo desde la cabecera.', 7000), 300); }
  else if (b) ls.del(KEY);
}
render();
if (window.claude && window.claude.use) {
  window.claude.use('artifact').then(a => { art = a; status(); }).catch(() => { /* fuera del entorno de artefactos */ });
  window.claude.use('downloads').then(x => { dl = x; }).catch(() => { /* sin servicio de descargas */ });
}
})();
