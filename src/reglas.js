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
      f('gestora', 'Gestora DITT responsable', 'corto', { sec: 'Postulación' }),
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
      f('resp', 'Responsable', 'corto'), f('ingreso', 'Fecha de ingreso', 'fecha'), f('fecha', 'Vencimiento del compromiso', 'fecha'),
      f('estado', 'Estado', 'enum', { opts: TAREA_EST, req: true }), f('cumplida', 'Fecha de cumplimiento (se registra al completar)', 'fecha'),
      f('plazoOriginal', 'Vencimiento original', 'fecha', { oculto: true }), f('sesion', 'Sesión de origen', 'ref', { ref: 'sesiones', oculto: true })] },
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
  /* ---------- Plazos de tareas ----------
     ingreso: cuándo se registró el compromiso; fecha: vencimiento vigente; plazoOriginal: primer vencimiento
     registrado (no se edita en el formulario); cumplida: cuándo se completó. */
  // Campos automáticos al guardar una tarea. antes: registro vigente o null.
  function sellarTarea(antes, t, hoy) {
    const r = { ...t };
    if (!antes && !r.ingreso) r.ingreso = hoy;
    if (r.fecha && !r.plazoOriginal) r.plazoOriginal = (antes && antes.fecha) || r.fecha;
    const eraCompletada = !!antes && antes.estado === 'Completada';
    if (r.estado === 'Completada' && !eraCompletada && !r.cumplida) r.cumplida = hoy;
    if (r.estado !== 'Completada' && eraCompletada) delete r.cumplida;
    return r;
  }
  /* Situación de plazo de una tarea. Abierta: el atraso corre hasta hoy. Completada: hasta la fecha de cumplimiento
     (sin ella, no se calcula). dias: de ingreso a cumplimiento, o a hoy si sigue abierta. */
  function plazoTarea(t, hoy) {
    const hecha = t.estado === 'Completada', fin = hecha ? t.cumplida : hoy;
    const atr = v => (v && fin ? Math.max(0, diasEntre(v, fin)) : null);
    const atraso = atr(t.fecha), original = t.plazoOriginal || t.fecha || null;
    return { hecha, dias: t.ingreso && fin ? diasEntre(t.ingreso, fin) : null, atraso, atrasoOriginal: atr(original),
      atrasada: !hecha && atraso > 0, reprogramada: !!(original && t.fecha && original !== t.fecha), original };
  }
  const mediana = v => { if (!v.length) return null; const a = v.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  // M8: cumplimiento de tareas. Solo cuentan las completadas con fecha de cumplimiento y vencimiento.
  function indicadoresTareas(T, hoy) {
    const X = T.map(t => ({ t, p: plazoTarea(t, hoy) }));
    const abiertas = X.filter(x => !x.p.hecha), atrasadas = abiertas.filter(x => x.p.atrasada);
    const medibles = X.filter(x => x.p.hecha && x.p.atraso !== null);
    const conDias = X.filter(x => x.p.hecha && x.p.dias !== null);
    return {
      abiertas: abiertas.length, atrasadas: atrasadas.length, atrasoAbiertas: mediana(atrasadas.map(x => x.p.atraso)),
      completadas: X.length - abiertas.length, medibles: medibles.length,
      aTiempo: medibles.filter(x => x.p.atraso === 0).length, aTiempoOriginal: medibles.filter(x => x.p.atrasoOriginal === 0).length,
      atrasoCompletadas: mediana(medibles.filter(x => x.p.atraso > 0).map(x => x.p.atraso)),
      diasCumplimiento: mediana(conDias.map(x => x.p.dias)), conDias: conDias.length,
      reprogramadas: X.filter(x => x.p.reprogramada).length
    };
  }
  function obligacionVencida(o, hoy) { if (o.estado === 'Realizado') return false; if (o.estado === 'Vencido') return true; const d = diasEntre(hoy, o.fecha); return d !== null && d < 0; }

  function celdaCSV(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  const normTitulo = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

  /* ---------- Carga masiva desde una planilla (CSV) ----------
     Actualiza o agrega postulaciones. Cada fila se identifica por la columna ID o, si no la trae, por el código
     de la agencia; sin coincidencia se crea una postulación nueva (requiere título, convocatoria, rol y resultado).
     Una celda vacía no cambia nada; «(borrar)» vacía el campo. Las columnas que no corresponden a un campo se ignoran.
     Las columnas de convocatoria (fallo y lista de espera) se aplican a la convocatoria de la fila: basta escribir el
     valor nuevo en una fila; si dos filas traen valores nuevos distintos para la misma convocatoria, es un error.
     Una fila sin ID ni código, solo con la convocatoria, actualiza únicamente la convocatoria. */
  const nh = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
  function parseCSV(texto) {
    const t = String(texto || '').replace(/^\uFEFF/, '');
    const l1 = t.split(/\r?\n/, 1)[0];
    const sep = [';', '\t', ','].map(s => [s, l1.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const filas = []; let fila = [], celda = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { celda += '"'; i++; } else q = false; } else celda += ch; continue; }
      if (ch === '"' && celda === '') q = true;
      else if (ch === sep) { fila.push(celda); celda = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; fila.push(celda); filas.push(fila); fila = []; celda = ''; }
      else celda += ch;
    }
    if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila); }
    return filas.filter(f => f.some(c => c.trim() !== ''));
  }
  const ALIAS_CSV = { id: 'id', codigo: 'codigo', folio: 'codigo', resultado: 'estado', estado: 'estado', posicionle: 'posLE', nota: 'nota',
    monto: 'monto', envio: 'envio', repostulacion: 'repostulacion', responsable: 'responsable', directora: 'responsable', director: 'responsable',
    convocatoria: 'conv', titulo: 'titulo', revdgi: 'revisora', revisora: 'revisora', revisoradgi: 'revisora', gestoraditt: 'gestora', gestora: 'gestora',
    duracion: 'dur', terminooficial: 'termino', nuevafechadetermino: 'nuevaTermino', informefinal: 'informeFinal', situacionsc: 'sc',
    observaciones: 'obs', resolucion: 'rexAdj', ranking: 'ranking', rol: 'rol', rolunab: 'rol', region: 'region', entidades: 'entidades' };
  // Campos de la convocatoria que admite la planilla; en la cabecera interna van con el prefijo «c:».
  const CONV_CSV = ['cierre', 'resolucion', 'adjTotal', 'leTotal', 'activadosLE', 'corte', 'notaLE'];
  const ALIAS_CONV_CSV = { resoluciondefallo: 'resolucion', resolucionfallo: 'resolucion', notadecorte: 'corte', corte: 'corte',
    totaladjudicados: 'adjTotal', adjudicadostotal: 'adjTotal', totallistadeespera: 'leTotal', listadeesperatotal: 'leTotal',
    posicionesactivadas: 'activadosLE', posicionesleactivadas: 'activadosLE', activadosle: 'activadosLE', cierre: 'cierre',
    cierredepostulacion: 'cierre', notaslistadeespera: 'notaLE', notassobrelalistadeespera: 'notaLE' };
  function columnaCSV(h) {
    const k = nh(h); if (!k) return null;
    if (ALIAS_CSV[k]) return ALIAS_CSV[k];
    const c = SCHEMA.proyectos.campos.find(c => nh(c.k) === k || nh(c.l) === k);
    if (c) return c.k;
    if (ALIAS_CONV_CSV[k]) return 'c:' + ALIAS_CONV_CSV[k];
    const cc = SCHEMA.convocatorias.campos.find(c => CONV_CSV.includes(c.k) && nh(c.l) === k);
    return cc ? 'c:' + cc.k : null;
  }
  const BORRAR = '(borrar)';
  function valorCSV(c, s, D) {
    const t = s.trim().replace(/^'(?=[=+\-@])/, ''); // revierte la neutralización de fórmulas de celdaCSV
    switch (c.t) {
      case 'num': case 'entero': {
        let x = t.replace(/[$\s]/g, '');
        x = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replace(/\./g, '').replace(',', '.') : x.replace(',', '.');
        const n = Number(x);
        if (x === '' || !Number.isFinite(n) || (c.t === 'entero' && !Number.isInteger(n))) return { e: `«${t}» no es ${c.t === 'entero' ? 'un entero' : 'un número'}` };
        return { v: n };
      }
      case 'fecha': {
        if (RE_FECHA.test(t)) return { v: t };
        const m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
        return m ? { v: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` } : { e: `«${t}» no es una fecha (AAAA-MM-DD o DD-MM-AAAA)` };
      }
      case 'mes': return /^\d{4}-\d{2}$/.test(t) ? { v: t } : { e: `«${t}» no es un mes (AAAA-MM)` };
      case 'enum': { const o = c.opts.find(o => nh(o) === nh(t)); return o ? { v: o } : { e: `«${t}» no es una opción (${c.opts.join(', ')})` }; }
      case 'bool': return /^(si|s|true|1|x)$/.test(nh(t)) ? { v: true } : /^(no|n|false|0)$/.test(nh(t)) ? { v: false } : { e: `«${t}» no es Sí o No` };
      case 'ref': {
        const L = D[c.ref] || [];
        let r = L.find(x => x.id === t);
        if (!r && c.ref === 'convocatorias') { const m = L.filter(x => nh(x.nombre) === nh(t)); if (m.length === 1) r = m[0]; }
        if (!r && c.ref === 'proyectos') { const m = L.filter(x => x.codigo && nh(x.codigo) === nh(t)); if (m.length === 1) r = m[0]; }
        return r ? { v: r.id } : { e: `«${t}» no corresponde a ${c.ref === 'convocatorias' ? 'una convocatoria' : 'una postulación'} existente` };
      }
      default: return { v: t };
    }
  }
  /* D: datos actuales {convocatorias, proyectos}. nuevoId(codigo, usados): identificador para una postulación nueva.
     Devuelve cambios (postulaciones) y convs (convocatorias), cada uno con su registro completo y las diferencias. */
  function cargaCSV(texto, D, nuevoId) {
    const filas = parseCSV(texto), errores = [], cambios = [], convs = [];
    if (filas.length < 2) return { errores: ['La planilla no tiene filas de datos'], cambios, convs, ignoradas: [], sinCambio: 0 };
    const cab = filas[0].map(columnaCSV), ignoradas = filas[0].filter((h, i) => h.trim() && !cab[i]);
    const conCampoConv = cab.some(k => k && k.startsWith('c:'));
    if (!cab.includes('id') && !cab.includes('codigo') && !(conCampoConv && cab.includes('conv')))
      return { errores: ['Falta la columna ID o Código (o Convocatoria, si solo cambian datos de la convocatoria)'], cambios, convs, ignoradas, sinCambio: 0 };
    const campos = Object.fromEntries(SCHEMA.proyectos.campos.map(c => [c.k, c]));
    const camposConv = Object.fromEntries(SCHEMA.convocatorias.campos.map(c => [c.k, c]));
    const P = D.proyectos || [], porId = new Map(P.map(p => [p.id, p])), usados = new Set(P.map(p => p.id)), vistos = new Set();
    const C = D.convocatorias || [], convPorId = new Map(C.map(c => [c.id, c]));
    const pendConv = new Map(); // id de convocatoria → { campo: { v, fila } }
    let sinCambio = 0;
    filas.slice(1).forEach((f, i) => {
      const n = i + 2, val = k => { const j = cab.indexOf(k); return j < 0 ? '' : String(f[j] ?? '').trim(); };
      let base = null, soloConv = false;
      if (val('id')) { base = porId.get(val('id')); if (!base) { errores.push(`Fila ${n}: no existe una postulación con ID «${val('id')}»`); return; } }
      else if (val('codigo')) {
        const m = P.filter(p => p.codigo && nh(p.codigo) === nh(val('codigo')));
        if (m.length > 1) { errores.push(`Fila ${n}: el código «${val('codigo')}» está en ${m.length} postulaciones; use la columna ID`); return; }
        base = m[0] || null;
      } else if (val('conv') && cab.every((k, j) => !k || k === 'conv' || k.startsWith('c:') || !String(f[j] ?? '').trim())) soloConv = true;
      else { errores.push(`Fila ${n}: sin ID ni código`); return; }
      const rec = base ? { ...base } : {}, dif = [], errFila = [];
      cab.forEach((k, j) => {
        if (!k || k === 'id' || k.startsWith('c:')) return;
        const s = String(f[j] ?? '').trim(); if (!s) return;
        const c = campos[k]; if (!c) return;
        if (s.toLowerCase() === BORRAR) { if (c.req) errFila.push(`${c.l}: es obligatorio`); else if (!vacio(rec[k])) { dif.push({ k, l: c.l, antes: rec[k], despues: '' }); delete rec[k]; } return; }
        const r = valorCSV(c, s, D);
        if (r.e) { errFila.push(`${c.l}: ${r.e}`); return; }
        if (rec[k] !== r.v) { dif.push({ k, l: c.l, antes: rec[k] ?? '', despues: r.v }); rec[k] = r.v; }
      });
      if (!base && !soloConv) {
        const falta = ['titulo', 'conv', 'rol', 'estado'].filter(k => vacio(rec[k])).map(k => campos[k].l);
        if (falta.length) errFila.push(`postulación nueva sin ${falta.join(', ')}`);
        if (!errFila.length) { rec.id = nuevoId(rec.codigo, usados); usados.add(rec.id); }
      }
      if (!errFila.length && rec.id) {
        if (vistos.has(rec.id)) errFila.push('la postulación ya viene en otra fila');
        else errFila.push(...erroresRegistro('proyectos', rec, (col, id) => (D[col] || []).some(x => x.id === id)));
      }
      // Datos de la convocatoria de la fila: solo cuentan los valores distintos de los vigentes.
      let cambiaConv = false;
      const cv = convPorId.get(rec.conv);
      if (cv) cab.forEach((k, j) => {
        if (!k || !k.startsWith('c:')) return;
        const s = String(f[j] ?? '').trim(); if (!s) return;
        const c = camposConv[k.slice(2)];
        let v;
        if (s.toLowerCase() === BORRAR) v = '';
        else { const r = valorCSV(c, s, D); if (r.e) { errFila.push(`${c.l}: ${r.e}`); return; } v = r.v; }
        if ((cv[c.k] ?? '') === v) return;
        const pend = pendConv.get(cv.id) || {}, previo = pend[c.k];
        if (previo && previo.v !== v) { errFila.push(`${c.l} de «${cv.nombre}» difiere del valor de la fila ${previo.fila}`); return; }
        if (!previo) { pend[c.k] = { v, fila: n }; pendConv.set(cv.id, pend); }
        cambiaConv = true;
      });
      if (errFila.length) { errores.push(...errFila.map(e => `Fila ${n}: ${e}`)); return; }
      if (soloConv) { if (!cambiaConv) sinCambio++; return; }
      vistos.add(rec.id);
      if (base && !dif.length) { if (!cambiaConv) sinCambio++; return; }
      cambios.push({ fila: n, id: rec.id, nuevo: !base, rec, dif });
    });
    for (const [id, pend] of pendConv) {
      const rec = { ...convPorId.get(id) }, dif = [];
      for (const [k, { v }] of Object.entries(pend)) {
        dif.push({ k, l: camposConv[k].l, antes: rec[k] ?? '', despues: v });
        if (v === '') delete rec[k]; else rec[k] = v;
      }
      const E = erroresRegistro('convocatorias', rec, () => true);
      if (E.length) errores.push(...E.map(e => `Convocatoria «${rec.nombre}»: ${e}`));
      else convs.push({ id, rec, dif });
    }
    return { errores, cambios, convs, ignoradas, sinCambio };
  }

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
    if (col === 'tareas' && r.cumplida && r.estado !== 'Completada') E.push('Fecha de cumplimiento: solo corresponde a tareas completadas');
    if (col === 'tareas' && r.cumplida && r.ingreso && r.cumplida < r.ingreso) E.push('Fecha de cumplimiento: es anterior a la fecha de ingreso');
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
    if (sinFecha) avisos.push({ proy: null, msg: `${sinFecha} tareas abiertas sin fecha de vencimiento` });
    const venceAntes = D.tareas.filter(t => t.fecha && t.ingreso && t.fecha < t.ingreso).length;
    if (venceAntes) avisos.push({ proy: null, msg: `${venceAntes} tareas con vencimiento anterior a su fecha de ingreso` });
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
    sellarTarea, plazoTarea, indicadoresTareas,
    celdaCSV, normTitulo, parseCSV, cargaCSV, erroresRegistro, validarConjunto, conjuntoVacio, bloqueoEliminacion, resumenCambio });
})(globalThis);
