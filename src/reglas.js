/* Esquema y reglas de negocio puras, sin DOM.
   Una sola fuente para: formularios de la página, validación al importar y guardar,
   script de validación (scripts/validate.mjs), migración y pruebas. */
(function (g) {
  'use strict';

  const INSTRUMENTOS = {
    'IDeA I+D': { nombre: 'FONDEF IDeA I+D', color: 'var(--c-id)' },
    'IT': { nombre: 'FONDEF IDeA Investigación Tecnológica', color: 'var(--c-it)' },
    'TA': { nombre: 'IDeA Tecnologías Avanzadas', color: 'var(--c-ta)' },
    'FONIS': { nombre: 'FONIS – Investigación y Desarrollo en Salud', color: 'var(--c-fonis)' },
    'Otros': { nombre: 'Otros instrumentos', color: 'var(--c-otro)' }
  };
  const ESTADOS = ['En preparación', 'En evaluación', 'No enviada', 'No adjudicado', 'Lista de espera', 'Adjudicado'];
  const ROLES = ['Beneficiaria principal', 'Beneficiaria asociada', 'Colaboradora', 'Sin información'];
  const FASES = ['Por iniciar', 'Vigente', 'En cierre', 'Cerrado', 'Término anticipado', 'Situación especial', 'Sin información'];
  const SC = ['Normal', 'En alerta', 'Término anticipado', 'Sin registro en S&C UNAB'];
  const REPOST = ['Por confirmar', 'Sí postuló', 'No postuló', 'No aplica'];
  const TAREA_TIPOS = ['Formalización', 'Apoyo a la adjudicación', 'Acompañamiento lista de espera', 'Apoyo a reformulación',
    'Acompañamiento', 'Seguimiento de evaluación', 'Análisis de causa de no envío', 'Compromiso de sesión', 'Otra'];
  const TAREA_EST = ['Pendiente', 'En curso', 'Completada'];
  const UNIDADES = ['DGI', 'DITT', 'DGI y DITT', 'Director/a de proyecto', 'Otra'];
  const OBL_EST = ['Pendiente', 'En curso', 'Realizado', 'Vencido'];
  const BIT_TIPOS = ['Solicitud de prórroga', 'Transferencia de cuota', 'Modificación presupuestaria', 'Cambio de equipo o director/a',
    'Informe técnico', 'Rendición de cuentas', 'Garantía', 'Comité de ética o bioseguridad', 'Reformulación', 'Término o cierre',
    'Continuidad del trabajo con el equipo', 'Comunicación o activación ANID', 'Búsqueda de financiamiento alternativo', 'Otro'];
  const BIT_EST = ['Abierto', 'En trámite ANID', 'Resuelto'];
  const NIVEL = ['Alta', 'Media', 'Baja'];
  const IMPACTO = ['Alto', 'Medio', 'Bajo'];
  const SUGERIDAS = {
    'En preparación': ['Apoyo a la adjudicación'],
    'En evaluación': ['Seguimiento de evaluación'],
    'No enviada': ['Análisis de causa de no envío', 'Apoyo a reformulación'],
    'No adjudicado': ['Apoyo a reformulación', 'Acompañamiento'],
    'Lista de espera': ['Acompañamiento lista de espera', 'Apoyo a reformulación'],
    'Adjudicado': ['Formalización', 'Apoyo a la adjudicación']
  };
  const LIM = { corto: 300, largo: 4000 };
  const RE_ID = /^[A-Za-z0-9_-]{1,60}$/;
  const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
  const RE_MES = /^\d{4}-\d{2}$/;
  const CARTERA = 'CARTERA';

  /* Tipos: corto, largo, num, entero, fecha, mes, enum, bool, ref.
     sec agrupa los campos del formulario; ref admite CARTERA cuando cartera:true. */
  const f = (k, l, t, o = {}) => ({ k, l, t, ...o });
  const SCHEMA = {
    convocatorias: { titulo: 'convocatoria', campos: [
      f('nombre', 'Nombre', 'corto', { req: true }), f('instrumento', 'Instrumento', 'enum', { opts: Object.keys(INSTRUMENTOS), req: true }),
      f('agencia', 'Agencia / subdirección', 'corto'), f('periodo', 'Período de seguimiento', 'corto'),
      f('cierre', 'Cierre de postulación', 'fecha'), f('resolucion', 'Resolución de fallo', 'corto'),
      f('adjTotal', 'Adjudicados (total concurso)', 'entero'), f('leTotal', 'Lista de espera (total concurso)', 'entero'),
      f('activadosLE', 'Posiciones de lista de espera ya activadas', 'entero'), f('corte', 'Nota de corte', 'num'),
      f('bases', 'Bases y actos administrativos', 'largo'), f('requisitos', 'Requisitos (una línea por requisito: «Tema: descripción»)', 'largo'),
      f('notaLE', 'Notas sobre la lista de espera', 'largo'), f('nota', 'Notas', 'largo')] },
    proyectos: { titulo: 'proyecto o postulación', campos: [
      f('codigo', 'Código o folio de la agencia', 'corto', { sec: 'Postulación' }), f('conv', 'Convocatoria', 'ref', { ref: 'convocatorias', req: true, sec: 'Postulación' }),
      f('titulo', 'Título', 'largo', { req: true, sec: 'Postulación' }), f('responsable', 'Investigador/a responsable o director/a', 'corto', { sec: 'Postulación' }),
      f('rol', 'Rol UNAB', 'enum', { opts: ROLES, req: true, sec: 'Postulación' }), f('entidades', 'Entidades beneficiarias', 'largo', { sec: 'Postulación' }),
      f('region', 'Región sede', 'corto', { sec: 'Postulación' }), f('revisora', 'Revisora DGI', 'corto', { sec: 'Postulación' }),
      f('envio', 'Fecha de envío a la agencia', 'fecha', { sec: 'Postulación' }), f('antecedente', 'Postulación anterior (repostulación de)', 'ref', { ref: 'proyectos', sec: 'Postulación' }),
      f('estado', 'Resultado', 'enum', { opts: ESTADOS, req: true, sec: 'Resultado' }), f('nota', 'Nota final', 'num', { sec: 'Resultado' }),
      f('ranking', 'Ranking', 'corto', { sec: 'Resultado' }), f('posLE', 'Posición en lista de espera (original)', 'entero', { sec: 'Resultado' }),
      f('origenLE', 'Adjudicado por activación de lista de espera', 'bool', { sec: 'Resultado' }),
      f('repostulacion', 'Postulación a la convocatoria siguiente', 'enum', { opts: REPOST, sec: 'Resultado' }),
      f('rexAdj', 'Resolución de adjudicación', 'corto', { sec: 'Ejecución' }), f('monto', 'Monto adjudicado ($)', 'num', { sec: 'Ejecución' }),
      f('dur', 'Duración (meses)', 'entero', { sec: 'Ejecución' }), f('cuotas', 'Cuotas', 'corto', { sec: 'Ejecución' }),
      f('fuente', 'Fuente de financiamiento', 'corto', { sec: 'Ejecución' }), f('area', 'Área S&C', 'corto', { sec: 'Ejecución' }),
      f('fase', 'Fase de ejecución', 'enum', { opts: FASES, sec: 'Ejecución' }), f('sc', 'Situación en S&C', 'enum', { opts: SC, sec: 'Ejecución' }),
      f('termino', 'Fecha oficial de término', 'fecha', { sec: 'Ejecución' }), f('nuevaTermino', 'Nueva fecha de término aprobada', 'fecha', { sec: 'Ejecución' }),
      f('actoTermino', 'Acto que aprueba la nueva fecha', 'corto', { sec: 'Ejecución' }), f('informeFinal', 'Informe final registrado', 'enum', { opts: ['Sin dato', 'Sí', 'No'], sec: 'Ejecución' }),
      f('ejecutivo', 'Ejecutivo/a de la agencia', 'corto', { sec: 'Ejecución' }), f('estadoDGI', 'Estado de gestión DGI', 'corto', { sec: 'Ejecución' }),
      f('obs', 'Observaciones', 'largo', { sec: 'Observaciones' })] },
    tareas: { titulo: 'tarea o compromiso', campos: [
      f('proyecto', 'Proyecto', 'ref', { ref: 'proyectos', cartera: true, req: true }), f('tipo', 'Tipo', 'enum', { opts: TAREA_TIPOS, req: true }),
      f('desc', 'Descripción', 'largo', { req: true }), f('unidad', 'Unidad', 'enum', { opts: UNIDADES }),
      f('resp', 'Responsable', 'corto'), f('fecha', 'Fecha compromiso', 'fecha'), f('estado', 'Estado', 'enum', { opts: TAREA_EST, req: true }),
      f('sesion', 'Sesión de origen', 'ref', { ref: 'sesiones', oculto: true })] },
    obligaciones: { titulo: 'obligación', campos: [
      f('proyecto', 'Proyecto', 'ref', { ref: 'proyectos', cartera: true, req: true }), f('obligacion', 'Obligación', 'largo', { req: true }),
      f('fecha', 'Fecha límite', 'fecha', { req: true }), f('responsable', 'Responsable', 'corto'),
      f('fuente', 'Fuente normativa', 'corto'), f('estado', 'Estado', 'enum', { opts: OBL_EST, req: true })] },
    alertas: { titulo: 'alerta', campos: [
      f('proyecto', 'Proyecto', 'ref', { ref: 'proyectos', cartera: true, req: true }), f('alerta', 'Alerta', 'largo', { req: true }),
      f('nivel', 'Prioridad', 'enum', { opts: NIVEL, req: true }), f('responsable', 'Responsable', 'corto'),
      f('fecha', 'Fecha de revisión', 'fecha'), f('estado', 'Estado', 'enum', { opts: ['Abierta', 'En gestión', 'Cerrada'], req: true })] },
    riesgos: { titulo: 'riesgo', campos: [
      f('proyecto', 'Alcance', 'ref', { ref: 'proyectos', cartera: true, req: true }), f('riesgo', 'Riesgo', 'largo', { req: true }),
      f('probabilidad', 'Probabilidad', 'enum', { opts: NIVEL, req: true }), f('impacto', 'Impacto', 'enum', { opts: IMPACTO, req: true }),
      f('mitigacion', 'Medida de mitigación', 'largo'), f('responsable', 'Responsable', 'corto'),
      f('fecha', 'Fecha de revisión', 'fecha'), f('estado', 'Estado', 'enum', { opts: ['Activo', 'Mitigado', 'Cerrado'], req: true })] },
    bitacora: { titulo: 'registro de bitácora', campos: [
      f('proyecto', 'Proyecto', 'ref', { ref: 'proyectos', req: true }), f('tipo', 'Tipo de gestión', 'enum', { opts: BIT_TIPOS, req: true }),
      f('fecha', 'Fecha', 'fecha', { req: true }), f('descripcion', 'Comentario', 'largo', { req: true }),
      f('estado', 'Estado', 'enum', { opts: BIT_EST, req: true }), f('responsable', 'Responsable', 'corto')] },
    sesiones: { titulo: 'sesión mensual', campos: [
      f('mes', 'Mes', 'mes', { req: true }), f('fecha', 'Fecha de la reunión', 'fecha'), f('participantes', 'Participantes', 'corto'),
      f('temas', 'Temas revisados', 'largo'), f('comentarios', 'Comentarios', 'largo')] }
  };
  const COLS = Object.keys(SCHEMA);
  const META = ['actualizado', 'autorId'];

  /* ---------- Fechas ---------- */
  const parseD = s => { if (!s || !RE_FECHA.test(s)) return null; const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const isoD = d => d.toISOString().slice(0, 10);
  const diasEntre = (desde, hasta) => { const a = parseD(desde), b = parseD(hasta); return a && b ? Math.round((b - a) / 864e5) : null; };
  function sumarMeses(s, m) {
    const d = parseD(s); if (!d) return null;
    const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + m);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last)); return isoD(d);
  }

  /* ---------- Cálculos de ciclo de vida ---------- */
  const terminoEfectivo = p => p.nuevaTermino || p.termino || '';
  const inicioEstimado = p => (p.termino && p.dur ? sumarMeses(p.termino, -p.dur) : null);
  const enCartera = p => p.estado === 'Adjudicado';
  const enviadas = L => L.filter(p => !['No enviada', 'En preparación'].includes(p.estado));
  const conResultado = L => L.filter(p => ['No adjudicado', 'Lista de espera', 'Adjudicado'].includes(p.estado));
  function tasaAdjudicacion(L) { const E = conResultado(L); return E.length ? E.filter(p => p.estado === 'Adjudicado').length / E.length : null; }
  // Repostulación (M6): no adjudicadas o en lista de espera que se repostularon, sobre todas ellas. Cuenta la
  // confirmación en la ficha («Sí postuló») o el vínculo «Postulación anterior» de una postulación posterior.
  function repostulacion(L) {
    const ants = new Set(L.map(p => p.antecedente).filter(Boolean));
    const base = L.filter(p => ['No adjudicado', 'Lista de espera'].includes(p.estado));
    return { total: base.length, repostularon: base.filter(p => p.repostulacion === 'Sí postuló' || ants.has(p.id)).length };
  }
  const posVigente = (p, c) => (Number.isInteger(p.posLE) ? Math.max(1, p.posLE - (Number.isInteger(c && c.activadosLE) ? c.activadosLE : 0)) : null);
  function mejorPosicionLE(L, convs) {
    const v = L.filter(p => p.estado === 'Lista de espera').map(p => posVigente(p, (convs || []).find(c => c.id === p.conv))).filter(n => n !== null);
    return v.length ? Math.min(...v) : null;
  }
  /* Situación de ejecución: clave y texto, a partir de fase, S&C y plazos. */
  function situacion(p, hoy) {
    if (!enCartera(p)) return null;
    if (p.rol !== 'Beneficiaria principal') return { k: 'asociada', t: 'UNAB ' + (p.rol === 'Colaboradora' ? 'colaboradora' : 'asociada') };
    if (p.sc === 'Término anticipado' || p.fase === 'Término anticipado') return { k: 'danger', t: 'Término anticipado' };
    if (p.sc === 'En alerta') return { k: 'danger', t: 'En alerta S&C' };
    if (p.fase === 'Cerrado') return { k: 'neutral', t: 'Cerrado' };
    if (p.fase === 'Por iniciar') return { k: 'info', t: 'Por iniciar' };
    const d = diasEntre(hoy, terminoEfectivo(p));
    if (p.fase === 'En cierre' || (d !== null && d < 0)) return { k: 'warn', t: 'En cierre' + (p.informeFinal === 'No' ? ', sin informe final' : '') };
    if (d !== null && d <= 120) return { k: 'warn', t: 'Término próximo' };
    return { k: 'ok', t: 'Normal' };
  }
  /* Tareas sugeridas según la etapa: el resultado manda antes de la adjudicación; la fase, después. */
  function tareasSugeridas(p) {
    if (enCartera(p) && p.fase && p.fase !== 'Por iniciar') return p.fase === 'Cerrado' ? ['Otra'] : ['Acompañamiento'];
    return SUGERIDAS[p.estado] || ['Otra'];
  }
  function obligacionVencida(o, hoy) { if (o.estado === 'Realizado') return false; if (o.estado === 'Vencido') return true; const d = diasEntre(hoy, o.fecha); return d !== null && d < 0; }

  function celdaCSV(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  const normTitulo = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

  /* ---------- Validación ---------- */
  const vacio = v => v === '' || v == null;
  function validarCampo(c, v, existe) {
    if (vacio(v)) return c.req ? 'es obligatorio' : null;
    switch (c.t) {
      case 'corto': case 'largo': {
        if (typeof v !== 'string') return 'debe ser texto';
        const lim = c.t === 'corto' ? LIM.corto : LIM.largo;
        return v.length > lim ? `supera ${lim} caracteres` : null;
      }
      case 'num': return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? null : 'debe ser un número no negativo';
      case 'entero': return Number.isInteger(v) && v >= 0 ? null : 'debe ser un entero no negativo';
      case 'fecha': return typeof v === 'string' && RE_FECHA.test(v) && parseD(v) ? null : 'debe tener formato AAAA-MM-DD';
      case 'mes': return typeof v === 'string' && RE_MES.test(v) ? null : 'debe tener formato AAAA-MM';
      case 'bool': return typeof v === 'boolean' ? null : 'debe ser verdadero o falso';
      case 'enum': return c.opts.includes(v) ? null : 'tiene un valor no reconocido';
      case 'ref': return (c.cartera && v === CARTERA) || existe(c.ref, v) ? null : 'apunta a un registro inexistente';
      default: return null;
    }
  }
  /* Errores de un registro aislado (formulario). existe(col,id) resuelve referencias. */
  function erroresRegistro(col, r, existe) {
    const s = SCHEMA[col]; if (!s) return ['Colección desconocida'];
    const E = [];
    for (const c of s.campos) { const e = validarCampo(c, r[c.k], existe); if (e) E.push(`${c.l}: ${e}`); }
    if (col === 'proyectos' && r.antecedente && r.antecedente === r.id) E.push('Postulación anterior: no puede apuntar a sí misma');
    if (col === 'proyectos' && r.nuevaTermino && r.termino && r.nuevaTermino < r.termino) E.push('Nueva fecha de término: es anterior a la fecha oficial');
    return E;
  }

  /* Valida un conjunto completo {convocatorias:[...], proyectos:[...], ...}.
     errores: impiden importar.  avisos: calidad de datos, no bloquean. */
  function validarConjunto(D, hoy) {
    const errores = [], avisos = [];
    if (!D || typeof D !== 'object' || Array.isArray(D)) return { errores: ['El archivo no contiene un objeto de datos'], avisos };
    const ids = {};
    for (const col of COLS) {
      if (D[col] === undefined) { D = { ...D, [col]: [] }; ids[col] = new Set(); continue; }
      if (!Array.isArray(D[col])) { errores.push(`«${col}» debe ser una lista`); continue; }
      ids[col] = new Set();
      for (const r of D[col]) {
        if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !RE_ID.test(r.id)) { errores.push(`${col}: registro con id inválido`); continue; }
        if (ids[col].has(r.id)) errores.push(`${col}: id duplicado ${r.id}`);
        ids[col].add(r.id);
      }
    }
    if (errores.length) return { errores, avisos };
    const existe = (col, id) => ids[col] && ids[col].has(id);
    for (const col of COLS) for (const r of D[col]) for (const e of erroresRegistro(col, r, existe)) errores.push(`${col} ${r.id}: ${e}`);
    if (errores.length) return { errores, avisos };

    const conv = id => D.convocatorias.find(c => c.id === id);
    const codigos = new Map();
    const conObl = new Set(D.obligaciones.map(o => o.proyecto));
    for (const p of D.proyectos) {
      const av = m => avisos.push({ proy: p.id, msg: m });
      const res = ['Adjudicado', 'Lista de espera', 'No adjudicado'].includes(p.estado);
      const principal = p.rol === 'Beneficiaria principal';
      if (p.estado === 'Lista de espera' && vacio(p.posLE)) av('Lista de espera sin posición registrada');
      if (p.estado !== 'Lista de espera' && !vacio(p.posLE) && !p.origenLE && p.estado !== 'No adjudicado') av('Tiene posición en lista de espera pero su resultado es otro');
      if (res && principal && !p.envio && !p.origenLE && conv(p.conv) && conv(p.conv).cierre) av('Tiene resultado de concurso pero no fecha de envío');
      if (res && principal && !p.codigo) av('Beneficiaria principal con resultado pero sin código de la agencia');
      if (/se cae|no firm|desist|no se envi/i.test(p.obs || '') && p.estado !== 'No enviada') av('Observación indica que no se envió; revisar resultado');
      const c = conv(p.conv);
      if (c && Number.isInteger(c.leTotal) && Number.isInteger(p.posLE) && p.posLE > c.leTotal) av('Posición mayor que el total de la lista de espera');
      if (p.codigo) { const k = p.codigo.trim().toUpperCase(); if (codigos.has(k)) av(`Código repetido (también en ${codigos.get(k)})`); else codigos.set(k, p.id); }
      if (p.estado !== 'Adjudicado' && !vacio(p.monto) && p.estado !== 'Lista de espera') av('Tiene monto pero no está adjudicado');
      if (enCartera(p)) {
        if (principal && vacio(p.monto)) av('Adjudicado sin monto registrado');
        if (vacio(p.fase)) av('Adjudicado sin fase de ejecución');
        if (principal && ['Vigente', 'En cierre'].includes(p.fase) && !p.termino) av('En ejecución sin fecha oficial de término');
        if (principal && p.fase === 'Vigente' && hoy && terminoEfectivo(p) && terminoEfectivo(p) < hoy) av('El plazo de ejecución terminó y la fase sigue «Vigente»');
        if (p.nuevaTermino && !p.actoTermino) av('Nueva fecha de término sin acto que la apruebe');
        if (principal && ['Vigente', 'Por iniciar'].includes(p.fase) && !conObl.has(p.id)) av('En ejecución sin obligaciones registradas');
      }
    }
    const abiertas = D.tareas.filter(t => t.estado !== 'Completada');
    const sinResp = abiertas.filter(t => !t.resp).length, sinFecha = abiertas.filter(t => !t.fecha).length;
    if (sinResp) avisos.push({ proy: null, msg: `${sinResp} tareas abiertas sin responsable` });
    if (sinFecha) avisos.push({ proy: null, msg: `${sinFecha} tareas abiertas sin fecha de compromiso` });
    const oblSin = D.obligaciones.filter(o => o.estado !== 'Realizado' && !o.responsable).length;
    if (oblSin) avisos.push({ proy: null, msg: `${oblSin} obligaciones pendientes sin responsable` });
    return { errores, avisos };
  }
  /* Motivo que impide eliminar un registro, o null. D: {coleccion: [registros]}. Lo usan la página y el servidor. */
  function bloqueoEliminacion(col, id, D) {
    const L = c => (D && D[c]) || [];
    if (col === 'proyectos') {
      const n = ['tareas', 'obligaciones', 'alertas', 'riesgos', 'bitacora'].reduce((s, c) => s + L(c).filter(x => x.proyecto === id).length, 0) + L('proyectos').filter(p => p.antecedente === id).length;
      if (n) return `Tiene ${n} registros asociados (tareas, obligaciones, bitácora o repostulaciones). Elimínalos o reasígnalos primero.`;
    }
    if (col === 'convocatorias' && L('proyectos').some(p => p.conv === id)) return 'La convocatoria tiene postulaciones asociadas.';
    if (col === 'sesiones' && L('tareas').some(t => t.sesion === id)) return 'La sesión tiene compromisos asociados.';
    return null;
  }
  /* Resumen de un cambio para el historial: campos de contenido que difieren. */
  function resumenCambio(antes, despues) {
    if (!antes) return 'Registro creado';
    const ks = [...new Set([...Object.keys(antes), ...Object.keys(despues)])].filter(k => k !== 'id' && !META.includes(k) && JSON.stringify(antes[k] ?? '') !== JSON.stringify(despues[k] ?? ''));
    return ks.length ? 'Campos: ' + ks.join(', ') : 'Sin cambios de contenido';
  }
  const conjuntoVacio = () => Object.fromEntries(COLS.map(c => [c, []]));

  g.Reglas = Object.freeze({ INSTRUMENTOS, ESTADOS, ROLES, FASES, SC, REPOST, TAREA_TIPOS, TAREA_EST, UNIDADES, OBL_EST, BIT_TIPOS,
    BIT_EST, NIVEL, IMPACTO, SUGERIDAS, LIM, CARTERA, SCHEMA, COLS, META, RE_ID, parseD, diasEntre, sumarMeses, terminoEfectivo,
    inicioEstimado, enCartera, enviadas, conResultado, tasaAdjudicacion, repostulacion, posVigente, mejorPosicionLE, situacion, tareasSugeridas, obligacionVencida,
    celdaCSV, normTitulo, erroresRegistro, validarConjunto, conjuntoVacio, bloqueoEliminacion, resumenCambio });
})(globalThis);
