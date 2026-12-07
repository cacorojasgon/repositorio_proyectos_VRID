/* Reglas de negocio puras, sin DOM.
   Se insertan en la página al compilar (scripts/build.mjs) y se ejecutan en Node
   para validar datos (scripts/validate.mjs) y para las pruebas (tests/). */
(function (g) {
  'use strict';

  const ESTADOS = ['Adjudicado', 'Lista de espera', 'No adjudicado', 'En evaluación', 'No enviada'];
  const ROLES = ['Beneficiaria principal', 'Beneficiaria secundaria', 'Colaboradora', 'Sin información'];
  const TIPOS = {
    'Adjudicado': ['Formalización', 'Apoyo a la adjudicación'],
    'Lista de espera': ['Acompañamiento lista de espera', 'Apoyo a reformulación'],
    'No adjudicado': ['Apoyo a reformulación', 'Acompañamiento'],
    'En evaluación': ['Seguimiento de evaluación'],
    'No enviada': ['Análisis de causa de no envío', 'Apoyo a reformulación']
  };
  const ALLT = ['Formalización', 'Apoyo a la adjudicación', 'Acompañamiento lista de espera', 'Apoyo a reformulación',
    'Acompañamiento', 'Seguimiento de evaluación', 'Análisis de causa de no envío'];
  const AEST = ['Pendiente', 'En curso', 'Completada'];
  const LIM = { corto: 200, largo: 2000 };
  const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;
  const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

  /* Huella estable del estado publicado: sirve para saber si un borrador local
     se hizo sobre la versión que hoy está publicada. */
  function huella(S) {
    const s = JSON.stringify(S);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  /* 'aplicar' | 'obsoleto' | 'ignorar' */
  function decidirBorrador(publicado, borrador) {
    if (!borrador || typeof borrador !== 'object' || !borrador.estado || !Array.isArray(borrador.estado.proy)) return 'ignorar';
    if (borrador.base !== huella(publicado)) return 'obsoleto';
    if (JSON.stringify(borrador.estado) === JSON.stringify(publicado)) return 'ignorar';
    return 'aplicar';
  }

  const enviadas = L => L.filter(p => p.estado !== 'No enviada');
  function tasaAdjudicacion(L) {
    const E = enviadas(L);
    return E.length ? E.filter(p => p.estado === 'Adjudicado').length / E.length : null;
  }
  function mejorPosicionLE(L) {
    const v = L.filter(p => p.estado === 'Lista de espera').map(p => Number(p.posLE)).filter(n => Number.isInteger(n) && n > 0);
    return v.length ? Math.min(...v) : null;
  }

  /* Celda CSV entre comillas y neutralizada contra inyección de fórmulas
     (=, +, -, @, tabulador o retorno al inicio). */
  function celdaCSV(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  const vacio = v => v === '' || v == null;
  const esNum = v => typeof v === 'number' && Number.isFinite(v);

  /* Errores que impiden aceptar una postulación editada en el formulario. */
  function erroresProyecto(p) {
    const E = [];
    if (!String(p.ir || '').trim()) E.push('Indica el/la investigador/a responsable');
    if (!vacio(p.posLE) && !(Number.isInteger(+p.posLE) && +p.posLE >= 1)) E.push('La posición en lista de espera debe ser un entero mayor o igual a 1');
    if (!vacio(p.nota) && !(esNum(+p.nota) && +p.nota >= 0)) E.push('La nota no puede ser negativa');
    if (!vacio(p.monto) && !(esNum(+p.monto) && +p.monto >= 0)) E.push('El monto no puede ser negativo');
    if (!vacio(p.envio) && !RE_FECHA.test(p.envio)) E.push('La fecha de envío no tiene formato válido');
    if (p.estado && !ESTADOS.includes(p.estado)) E.push('Estado no reconocido');
    if (p.rol && !ROLES.includes(p.rol)) E.push('Rol no reconocido');
    return E;
  }

  /* Validación del estado completo.
     errores: impiden publicar o importar.  avisos: calidad de datos, se muestran en el panel. */
  function validarEstado(S) {
    const errores = [], avisos = [];
    const err = m => errores.push(m);
    if (!S || typeof S !== 'object') return { errores: ['El estado no es un objeto'], avisos };
    for (const k of ['conv', 'proy', 'acc']) if (!Array.isArray(S[k])) err(`Falta la colección «${k}»`);
    if (errores.length) return { errores, avisos };

    const ids = new Set();
    const chkId = (x, col) => {
      if (typeof x.id !== 'string' || !RE_ID.test(x.id)) err(`${col}: id inválido (${String(x.id).slice(0, 40)})`);
      else if (ids.has(x.id)) err(`${col}: id duplicado ${x.id}`);
      else ids.add(x.id);
    };
    const chkTxt = (x, col, campos) => {
      for (const c of campos) {
        const v = x[c];
        if (v == null) continue;
        if (typeof v !== 'string') { err(`${col} ${x.id}: «${c}» debe ser texto`); continue; }
        const lim = ['titulo', 'obs', 'desc', 'nota', 'entidades'].includes(c) ? LIM.largo : LIM.corto;
        if (v.length > lim) err(`${col} ${x.id}: «${c}» supera ${lim} caracteres`);
      }
    };
    const chkNum = (x, col, campos) => {
      for (const c of campos) if (!vacio(x[c]) && !(esNum(x[c]) && x[c] >= 0)) err(`${col} ${x.id}: «${c}» debe ser un número no negativo o vacío`);
    };
    const chkFecha = (x, col, campos) => {
      for (const c of campos) if (!vacio(x[c]) && !(typeof x[c] === 'string' && RE_FECHA.test(x[c]))) err(`${col} ${x.id}: «${c}» debe tener formato AAAA-MM-DD`);
    };

    const convIds = new Set();
    for (const c of S.conv) {
      chkId(c, 'Convocatoria'); convIds.add(c.id);
      chkTxt(c, 'Convocatoria', ['nombre', 'agencia', 'instrumento', 'periodo', 'resolucion', 'nota']);
      chkNum(c, 'Convocatoria', ['adjTotal', 'leTotal', 'corte']);
      chkFecha(c, 'Convocatoria', ['cierre']);
    }
    const proyIds = new Set(), folios = new Map();
    for (const p of S.proy) {
      chkId(p, 'Postulación'); proyIds.add(p.id);
      chkTxt(p, 'Postulación', ['folio', 'ir', 'titulo', 'revisora', 'ranking', 'entidades', 'obs']);
      chkNum(p, 'Postulación', ['posLE', 'nota', 'monto']);
      chkFecha(p, 'Postulación', ['envio']);
      if (!convIds.has(p.conv)) err(`Postulación ${p.id}: convocatoria inexistente`);
      if (!ESTADOS.includes(p.estado)) err(`Postulación ${p.id}: estado no reconocido`);
      if (!ROLES.includes(p.rol)) err(`Postulación ${p.id}: rol no reconocido`);
      if (!vacio(p.posLE) && !Number.isInteger(p.posLE)) err(`Postulación ${p.id}: posición en lista de espera no entera`);

      const av = m => avisos.push({ proy: p.id, msg: m });
      const conResultado = ['Adjudicado', 'Lista de espera', 'No adjudicado'].includes(p.estado);
      if (p.estado === 'Lista de espera' && vacio(p.posLE)) av('Lista de espera sin posición registrada');
      if (p.estado !== 'Lista de espera' && !vacio(p.posLE)) av('Tiene posición en lista de espera pero su estado es otro');
      if (p.estado === 'Adjudicado' && vacio(p.monto)) av('Adjudicado sin monto registrado');
      if (p.estado !== 'Adjudicado' && !vacio(p.monto)) av('Tiene monto pero no está adjudicado');
      if ((p.estado === 'Adjudicado' || p.estado === 'Lista de espera') && vacio(p.nota)) av('Sin nota final registrada');
      if (conResultado && !p.envio) av('Tiene resultado de concurso pero no fecha de envío');
      if (conResultado && !p.folio && p.rol === 'Beneficiaria principal') av('Beneficiaria principal con resultado de concurso pero sin folio');
      if (/se cae|no firm|desist|no se envi/i.test(p.obs || '') && p.estado !== 'No enviada') av('Observación indica que no se envió; revisar estado');
      const c = S.conv.find(x => x.id === p.conv);
      if (c && esNum(c.leTotal) && esNum(p.posLE) && p.posLE > c.leTotal) av('Posición mayor que el total de la lista de espera');
      if (p.folio) {
        const f = p.folio.trim().toUpperCase();
        if (folios.has(f)) av(`Folio repetido (también en ${folios.get(f)})`); else folios.set(f, p.id);
      }
    }
    let sinResp = 0, sinFecha = 0;
    for (const a of S.acc) {
      chkId(a, 'Acción');
      chkTxt(a, 'Acción', ['desc', 'resp']);
      chkFecha(a, 'Acción', ['fecha']);
      if (!proyIds.has(a.proy)) err(`Acción ${a.id}: postulación inexistente`);
      if (!ALLT.includes(a.tipo)) err(`Acción ${a.id}: tipo no reconocido`);
      if (!AEST.includes(a.estado)) err(`Acción ${a.id}: estado no reconocido`);
      if (a.estado !== 'Completada') { if (!a.resp) sinResp++; if (!a.fecha) sinFecha++; }
    }
    if (sinResp) avisos.push({ proy: null, msg: `${sinResp} acciones abiertas sin responsable` });
    if (sinFecha) avisos.push({ proy: null, msg: `${sinFecha} acciones abiertas sin fecha de compromiso` });
    if (!vacio(S.upd) && !RE_FECHA.test(S.upd)) err('Fecha de actualización inválida');
    return { errores, avisos };
  }

  const api = { ESTADOS, ROLES, TIPOS, ALLT, AEST, LIM, huella, decidirBorrador, enviadas, tasaAdjudicacion,
    mejorPosicionLE, celdaCSV, erroresProyecto, validarEstado };
  g.Reglas = Object.freeze(api);
})(globalThis);
