// Pruebas de reglas de negocio y de la migración (sin navegador).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cargarReglas } from '../scripts/reglas-node.mjs';
import { leerPostulaciones, convertirPostulaciones, leerCartera, convertirCartera, unir } from '../scripts/migracion.mjs';

const R = cargarReglas();
// Los objetos creados dentro del contexto aislado (vm) tienen otros prototipos: se comparan como JSON.
const J = v => JSON.parse(JSON.stringify(v));
const ejemplo = () => JSON.parse(readFileSync('data/ejemplo.json', 'utf8'));
const HOY = '2026-12-11';

test('los datos de ejemplo son válidos y solo generan avisos', () => {
  const { errores, avisos } = R.validarConjunto(ejemplo(), HOY);
  assert.deepEqual(J(errores), []);
  assert.ok(avisos.length >= 1);
});

test('referencias rotas, ids inválidos y duplicados son errores', () => {
  const D = ejemplo();
  D.tareas.push({ id: 'tx', proyecto: 'NO-EXISTE', tipo: 'Otra', desc: 'x', estado: 'Pendiente' });
  assert.match(R.validarConjunto(D, HOY).errores.join('\n'), /tareas tx: Proyecto: apunta a un registro inexistente/);
  const D2 = ejemplo(); D2.proyectos.push({ ...D2.proyectos[0] });
  assert.match(R.validarConjunto(D2, HOY).errores.join('\n'), /id duplicado/);
  const D3 = ejemplo(); D3.sesiones.push({ id: 'con espacio', mes: '2026-12' });
  assert.match(R.validarConjunto(D3, HOY).errores.join('\n'), /id inválido/);
});

test('una tarea u obligación puede referirse a toda la cartera; la bitácora no', () => {
  const D = ejemplo();
  D.bitacora.push({ id: 'bx', proyecto: 'CARTERA', tipo: 'Otro', fecha: HOY, descripcion: 'x', estado: 'Abierto' });
  const e = R.validarConjunto(D, HOY).errores;
  assert.equal(e.length, 1); assert.match(e[0], /bitacora bx/);
});

test('tipos, límites y coherencia de fechas', () => {
  const ex = () => true;
  const base = { conv: 'c', titulo: 't', rol: 'Beneficiaria principal', estado: 'Adjudicado' };
  assert.deepEqual(J(R.erroresRegistro('proyectos', base, ex)), []);
  assert.match(R.erroresRegistro('proyectos', { ...base, monto: '100' }, ex)[0], /número/);
  assert.match(R.erroresRegistro('proyectos', { ...base, dur: 2.5 }, ex)[0], /entero/);
  assert.match(R.erroresRegistro('proyectos', { ...base, termino: '31-12-2027' }, ex)[0], /AAAA-MM-DD/);
  assert.match(R.erroresRegistro('proyectos', { ...base, titulo: 'x'.repeat(R.LIM.largo + 1) }, ex)[0], /supera/);
  assert.match(R.erroresRegistro('proyectos', { ...base, termino: '2027-06-30', nuevaTermino: '2027-01-01' }, ex)[0], /anterior/);
  assert.match(R.erroresRegistro('proyectos', { ...base, id: 'A', antecedente: 'A' }, ex)[0], /sí misma/);
});

test('avisos de ciclo de vida: plazo vencido con fase Vigente y nueva fecha sin acto', () => {
  const D = ejemplo();
  const p = D.proyectos.find(x => x.id === 'DEMO25I01');
  p.termino = '2026-01-31'; p.nuevaTermino = '2026-06-30';
  const msgs = R.validarConjunto(D, HOY).avisos.filter(a => a.proy === 'DEMO25I01').map(a => a.msg);
  assert.ok(msgs.includes('El plazo de ejecución terminó y la fase sigue «Vigente»'));
  assert.ok(msgs.includes('Nueva fecha de término sin acto que la apruebe'));
});

test('situación de ejecución según fase, S&C y plazo', () => {
  const p = { estado: 'Adjudicado', rol: 'Beneficiaria principal', fase: 'Vigente', termino: '2027-06-30' };
  assert.equal(R.situacion(p, HOY).k, 'ok');
  assert.equal(R.situacion({ ...p, termino: '2027-02-28' }, HOY).t, 'Término próximo');
  assert.equal(R.situacion({ ...p, termino: '2026-10-31', informeFinal: 'No' }, HOY).t, 'En cierre, sin informe final');
  assert.equal(R.situacion({ ...p, sc: 'En alerta' }, HOY).k, 'danger');
  assert.equal(R.situacion({ ...p, rol: 'Beneficiaria asociada' }, HOY).k, 'asociada');
  assert.equal(R.situacion({ ...p, estado: 'Lista de espera' }, HOY), null);
  assert.equal(R.situacion({ ...p, termino: '2026-10-31', nuevaTermino: '2027-09-30' }, HOY).k, 'ok');
});

test('indicadores de postulación: tasa, posición vigente y repostulación', () => {
  const D = ejemplo();
  assert.equal(R.conResultado(D.proyectos).length, 9);
  assert.equal(Math.round(R.tasaAdjudicacion(D.proyectos) * 100), 67);
  assert.equal(R.posVigente({ posLE: 12 }, { activadosLE: 5 }), 7);
  assert.equal(R.posVigente({ posLE: 3 }, { activadosLE: 9 }), 1);
  assert.equal(R.mejorPosicionLE(D.proyectos, D.convocatorias), 3);
  assert.equal(R.tasaAdjudicacion([]), null);
  assert.equal(JSON.stringify(R.repostulacion(D.proyectos)), JSON.stringify({ total: 3, repostularon: 1 }));
  // Una postulación posterior que la declara como anterior cuenta aunque la ficha no lo confirme.
  assert.equal(JSON.stringify(R.repostulacion([{ id: 'a', estado: 'No adjudicado' }, { id: 'b', estado: 'Lista de espera' }, { id: 'c', estado: 'En evaluación', antecedente: 'a' }])),
    JSON.stringify({ total: 2, repostularon: 1 }));
});

test('carga masiva por planilla CSV: actualiza por ID o código, agrega nuevas y rechaza errores', () => {
  const D = ejemplo(); const id = (c, u) => (c && !u.has(c) ? c : 'p-nuevo');
  const csv = '\uFEFFID;Código;Resultado;Posición LE;Nota;Gestora DITT;Tareas abiertas\r\n' +
    'DEMO26F03;;Lista de espera;7;4,35;Gestora ficticia;3\r\n' +
    ';DEMO26F01;;;;;\r\n' +
    ';DEMO25F09;;;(borrar);;\r\n';
  const r = R.cargaCSV(csv, D, id);
  assert.equal(r.errores.length, 0, r.errores.join('; '));
  assert.equal(r.sinCambio, 1); assert.equal(JSON.stringify(r.ignoradas), JSON.stringify(['Tareas abiertas']));
  const a = r.cambios.find(c => c.id === 'DEMO26F03').rec;
  assert.equal(a.estado, 'Lista de espera'); assert.equal(a.posLE, 7); assert.equal(a.nota, 4.35); assert.equal(a.gestora, 'Gestora ficticia');
  assert.equal(r.cambios.find(c => c.id === 'DEMO25F09').rec.nota, undefined);
  // Postulación nueva: convocatoria por nombre, fecha en formato chileno y monto con separador de miles.
  const n = R.cargaCSV('Código,Título,Convocatoria,Rol UNAB,Resultado,Envío,Monto\nNUEVO01,Proyecto ficticio nuevo,FONIS 2026,Beneficiaria principal,adjudicado,05-03-2026,"1.250.000"\n', D, id);
  assert.equal(n.errores.length, 0, n.errores.join('; '));
  const p = n.cambios[0];
  assert.ok(p.nuevo); assert.equal(p.id, 'NUEVO01'); assert.equal(p.rec.conv, 'fonis-2026'); assert.equal(p.rec.estado, 'Adjudicado');
  assert.equal(p.rec.envio, '2026-03-05'); assert.equal(p.rec.monto, 1250000);
  const e = R.cargaCSV('ID;Resultado;Nota\nNO-EXISTE;Adjudicado;\nDEMO26F03;Ganado;\nDEMO26F01;;cinco\n', D, id);
  assert.equal(e.errores.length, 3); assert.equal(e.cambios.length, 0);
  assert.match(R.cargaCSV('Título\nX\n', D, id).errores[0], /Falta la columna ID o Código/);
  assert.match(R.cargaCSV('Código;Título\nNUEVO02;Sin convocatoria\n', D, id).errores[0], /postulación nueva sin Convocatoria, Rol UNAB, Resultado/);
});

test('carga masiva por planilla CSV: datos de la convocatoria de cada fila', () => {
  const D = ejemplo(); const id = (c, u) => (c && !u.has(c) ? c : 'p-nuevo');
  // Activación de lista de espera: el proyecto pasa a adjudicado y la convocatoria registra las posiciones activadas.
  // Basta el valor nuevo en una fila; la otra fila trae el vigente o nada.
  const csv = 'ID;Resultado;Adjudicado por activación de lista de espera;Posiciones de lista de espera ya activadas;Nota de corte;Resolución de fallo\n' +
    'DEMO26F01;Adjudicado;Sí;3;;\n' +
    'DEMO26F03;;;;4,8;\n' +
    'DEMO25F07;;;;;(borrar)\n';
  const r = R.cargaCSV(csv, D, id);
  assert.equal(r.errores.length, 0, r.errores.join('; '));
  assert.equal(r.cambios.length, 1); assert.equal(r.cambios[0].rec.origenLE, true);
  assert.equal(r.sinCambio, 1, 'la fila con la nota de corte vigente no cambia nada');
  const f26 = r.convs.find(c => c.id === 'fonis-2026'), f25 = r.convs.find(c => c.id === 'fonis-2025');
  assert.equal(f26.rec.activadosLE, 3); assert.equal(f26.rec.corte, 4.8); assert.equal(f26.dif.length, 1);
  assert.equal(f25.rec.resolucion, undefined, '«(borrar)» vacía el campo de la convocatoria');
  // Una fila sin ID ni código, solo con la convocatoria, la actualiza sin tocar postulaciones.
  const s = R.cargaCSV('Convocatoria;Nota de corte;Lista de espera (total concurso)\nIDeA I+D 2025;5,1;12\n', D, id);
  assert.equal(s.errores.length, 0, s.errores.join('; ')); assert.equal(s.cambios.length, 0);
  assert.equal(s.convs[0].rec.corte, 5.1); assert.equal(s.convs[0].rec.leTotal, 12);
  // Dos valores nuevos distintos para la misma convocatoria, o un valor inválido, impiden la carga.
  const e = R.cargaCSV('ID;Nota de corte\nDEMO26F01;4,9\nDEMO26F03;5\n', D, id);
  assert.equal(e.errores.length, 1); assert.match(e.errores[0], /Fila 3: Nota de corte de «FONIS 2026» difiere del valor de la fila 2/);
  assert.match(R.cargaCSV('ID;Total lista de espera\nDEMO26F01;muchos\n', D, id).errores[0], /no es un entero/);
  // El apóstrofo con que la exportación neutraliza fórmulas no entra a la base.
  assert.equal(R.cargaCSV("ID;Observaciones\nDEMO26F01;'=1+1\n", D, id).cambios[0].rec.obs, '=1+1');
  assert.match(R.cargaCSV('Convocatoria;Título\nFONIS 2026;X\n', D, id).errores[0], /Falta la columna ID o Código/);
  assert.match(R.cargaCSV('Convocatoria;Título;Nota de corte\nFONIS 2026;X;5\n', D, id).errores[0], /Fila 2: sin ID ni código/);
});

test('plazos de tareas: campos automáticos, atraso, tiempo de cumplimiento e indicadores', () => {
  // Al crear: ingreso hoy y plazo original igual al vencimiento.
  const t = R.sellarTarea(null, { estado: 'Pendiente', fecha: '2026-12-20' }, '2026-12-01');
  assert.equal(t.ingreso, '2026-12-01'); assert.equal(t.plazoOriginal, '2026-12-20');
  // Reprogramar no cambia el plazo original; completar registra la fecha de cumplimiento; reabrir la borra.
  const r = R.sellarTarea(t, { ...t, fecha: '2027-01-04' }, '2026-12-15');
  assert.equal(r.plazoOriginal, '2026-12-20'); assert.equal(r.ingreso, '2026-12-01');
  const h = R.sellarTarea(r, { ...r, estado: 'Completada' }, '2027-01-08');
  assert.equal(h.cumplida, '2027-01-08');
  assert.equal(R.sellarTarea(h, { ...h, estado: 'En curso' }, '2027-01-09').cumplida, undefined);
  // Un registro anterior sin plazo original toma el vencimiento que tenía antes del cambio.
  assert.equal(R.sellarTarea({ estado: 'Pendiente', fecha: '2026-12-11' }, { estado: 'Pendiente', fecha: '2027-01-04' }, '2026-12-17').plazoOriginal, '2026-12-11');
  // Una tarea ya completada sin fecha de cumplimiento no recibe la de hoy al editarse.
  assert.equal(R.sellarTarea({ estado: 'Completada' }, { estado: 'Completada', desc: 'x' }, '2026-12-17').cumplida, undefined);
  const p = R.plazoTarea(h, '2027-02-01');
  assert.equal(p.dias, 38); assert.equal(p.atraso, 4); assert.equal(p.atrasoOriginal, 19); assert.ok(p.reprogramada); assert.equal(p.atrasada, false);
  const a = R.plazoTarea({ estado: 'Pendiente', ingreso: '2026-12-01', fecha: '2026-12-11' }, '2026-12-17');
  assert.ok(a.atrasada); assert.equal(a.atraso, 6); assert.equal(a.dias, 16);
  assert.equal(R.plazoTarea({ estado: 'Pendiente', fecha: '2026-12-20' }, '2026-12-17').atrasada, false);
  const I = R.indicadoresTareas([h, { estado: 'Pendiente', ingreso: '2026-12-01', fecha: '2026-12-11' }, { estado: 'Pendiente', fecha: '2027-03-01' },
    { estado: 'Completada', ingreso: '2026-11-01', fecha: '2026-11-30', cumplida: '2026-11-11' }, { estado: 'Completada' }], '2026-12-17');
  assert.equal(JSON.stringify([I.abiertas, I.atrasadas, I.atrasoAbiertas, I.completadas, I.medibles, I.aTiempo, I.aTiempoOriginal, I.atrasoCompletadas, I.diasCumplimiento, I.reprogramadas]),
    JSON.stringify([2, 1, 6, 3, 2, 1, 1, 4, 24, 1]));
  // Validación: fecha de cumplimiento solo en completadas y no antes del ingreso.
  const E = c => R.erroresRegistro('tareas', { id: 't', proyecto: 'CARTERA', tipo: 'Otra', desc: 'x', ...c }, () => true);
  assert.match(E({ estado: 'Pendiente', cumplida: '2026-12-01' })[0], /solo corresponde a tareas completadas/);
  assert.match(E({ estado: 'Completada', ingreso: '2026-12-05', cumplida: '2026-12-01' })[0], /anterior a la fecha de ingreso/);
  assert.equal(E({ estado: 'Completada', ingreso: '2026-12-01', cumplida: '2026-12-05' }).length, 0);
});

test('fechas: suma de meses con fin de mes e inicio estimado', () => {
  assert.equal(R.sumarMeses('2027-03-31', -1), '2027-02-28');
  assert.equal(R.inicioEstimado({ termino: '2027-06-30', dur: 24 }), '2025-06-30');
  assert.equal(R.diasEntre('2026-12-31', '2027-01-01'), 1);
  assert.equal(R.obligacionVencida({ fecha: '2026-11-30', estado: 'Pendiente' }, HOY), true);
  assert.equal(R.obligacionVencida({ fecha: '2026-11-30', estado: 'Realizado' }, HOY), false);
});

test('CSV neutraliza fórmulas y comillas', () => {
  assert.equal(R.celdaCSV('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(R.celdaCSV('+56 9'), '"\'+56 9"');
  assert.equal(R.celdaCSV('-3'), '"\'-3"');
  assert.equal(R.celdaCSV('texto'), '"texto"');
});

test('tareas sugeridas dependen de la etapa', () => {
  assert.deepEqual(J(R.tareasSugeridas({ estado: 'Lista de espera' })), ['Acompañamiento lista de espera', 'Apoyo a reformulación']);
  assert.equal(R.tareasSugeridas({ estado: 'Adjudicado', fase: 'Por iniciar' })[0], 'Formalización');
  assert.equal(R.tareasSugeridas({ estado: 'Adjudicado', fase: 'Vigente' })[0], 'Acompañamiento');
});

/* ---------- Migración ---------- */
const migrar = () => {
  const P = convertirPostulaciones(leerPostulaciones(readFileSync('tests/fixtures/legado-postulaciones.html', 'utf8')));
  const C = convertirCartera(leerCartera(readFileSync('tests/fixtures/legado-cartera.html', 'utf8')), null);
  return { P, C, ...unir(P, C) };
};

test('migración de postulaciones: roles, ids por folio y tareas sin huérfanas', () => {
  const { P } = migrar();
  assert.deepEqual(J(P.proyectos.map(p => p.id)), ['FX26F01', 'pos-p2', 'FX26F03']);
  assert.equal(P.proyectos[1].rol, 'Beneficiaria asociada');
  assert.equal(P.proyectos[2].fase, 'Por iniciar');
  assert.equal(P.tareas.length, 1);
  assert.equal(P.tareas[0].proyecto, 'FX26F01');
});

test('migración de cartera: notas con coma, fases, lista de espera, requisitos y activaciones', () => {
  const { C } = migrar();
  const p = id => C.proyectos.find(x => x.id === id);
  assert.equal(p('FX25I01').nota, 4.9);
  assert.equal(p('FX25I01').fase, 'Vigente');
  assert.equal(p('FX24I02').rol, 'Beneficiaria asociada');
  assert.equal(p('FX24I02').fase, 'Sin información');
  assert.equal(p('FX24I02').rexAdj, undefined);
  assert.equal(p('FX24I02').informeFinal, 'No');
  assert.equal(p('FX25F09').origenLE, true);
  assert.equal(p('FX25F07').estado, 'Lista de espera');
  assert.equal(p('FX25F07').posLE, 12);
  const c = C.convocatorias.find(x => x.nombre === 'FONIS 2025');
  assert.equal(c.activadosLE, 5);
  assert.equal(c.notaLE, 'Nota ficticia sobre la lista de espera.');
  assert.equal(C.convocatorias.find(x => x.nombre === 'IDeA I+D 2025').requisitos, 'Garantía: Fiel cumplimiento\nInforme: Semestral');
  assert.equal(C.proyectos.some(x => 'sexo' in x), false, 'el dato de sexo no se migra');
});

test('migración de cartera con su base: compromisos pasan a tareas y comentarios de lista de espera a bitácora', () => {
  const db = {
    obligaciones: [{ id: '1', proyecto: 'FX25I01', obligacion: 'Informe', fecha: '2027-01-15', estado: 'Pendiente' }, { id: '2', proyecto: 'BORRADO', obligacion: 'x', fecha: '2027-01-15', estado: 'Pendiente' }],
    seguimiento: [{ id: 's1', mes: '2026-11', compromisos: [{ descripcion: 'Actualizar matriz', proyecto: 'CARTERA', unidad: 'DITT', estado: 'Cumplido' }] }],
    listaespera: [{ id: 'l1', proyecto: 'FX25F07', tipo: 'Postulación a la convocatoria siguiente', fecha: '2026-05-01', comentario: 'Se repostuló', autor: 'Persona ficticia', postulacion: 'Sí postuló' }],
    cartera: [{ id: 'FX24I02', eliminado: true }]
  };
  const C = convertirCartera(leerCartera(readFileSync('tests/fixtures/legado-cartera.html', 'utf8')), db);
  assert.equal(C.obligaciones.length, 1);
  assert.equal(C.tareas[0].sesion, 's-s1'); assert.equal(C.tareas[0].estado, 'Completada');
  assert.equal(C.bitacora[0].tipo, 'Reformulación'); assert.match(C.bitacora[0].descripcion, /Registrado por: Persona ficticia/);
  assert.equal(C.proyectos.find(p => p.id === 'FX25F07').repostulacion, 'Sí postuló');
  assert.equal(C.proyectos.some(p => p.id === 'FX24I02'), false);
  assert.deepEqual(J(R.validarConjunto(C, HOY).errores), []);
});

test('unión de ambas herramientas: válida y con repostulación vinculada por título', () => {
  const { datos, notas } = migrar();
  assert.deepEqual(J(R.validarConjunto(datos, HOY).errores), []);
  const nuevo = datos.proyectos.find(p => p.id === 'FX26F01');
  assert.equal(nuevo.antecedente, 'FX25F07');
  assert.equal(datos.proyectos.find(p => p.id === 'FX25F07').repostulacion, 'Sí postuló');
  assert.ok(notas.some(n => /Repostulación detectada/.test(n)));
});
