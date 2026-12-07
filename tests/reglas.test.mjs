import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cargarReglas } from '../scripts/reglas-node.mjs';

const R = cargarReglas();
const base = () => JSON.parse(readFileSync(new URL('../data/ejemplo.json', import.meta.url), 'utf8'));

test('el conjunto de ejemplo no tiene errores estructurales', () => {
  assert.deepEqual([...R.validarEstado(base()).errores], []);
});

test('mejor posición en lista de espera es null cuando no hay lista de espera (antes mostraba Infinity)', () => {
  assert.equal(R.mejorPosicionLE([]), null);
  assert.equal(R.mejorPosicionLE([{ estado: 'Adjudicado', posLE: '' }]), null);
  assert.equal(R.mejorPosicionLE([{ estado: 'Lista de espera', posLE: '' }]), null);
  assert.equal(R.mejorPosicionLE([{ estado: 'Lista de espera', posLE: 7 }, { estado: 'Lista de espera', posLE: 2 }]), 2);
});

test('la tasa de adjudicación excluye postulaciones no enviadas', () => {
  const L = [{ estado: 'Adjudicado' }, { estado: 'No adjudicado' }, { estado: 'No enviada' }, { estado: 'No enviada' }];
  assert.equal(R.tasaAdjudicacion(L), 0.5);
  assert.equal(R.tasaAdjudicacion([{ estado: 'No enviada' }]), null);
});

test('las celdas CSV neutralizan fórmulas y escapan comillas', () => {
  assert.equal(R.celdaCSV('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  for (const c of ['+1', '-1', '@SUM(A1)', '\tx']) assert.ok(R.celdaCSV(c).startsWith('"\''), c);
  assert.equal(R.celdaCSV('Texto normal'), '"Texto normal"');
  assert.equal(R.celdaCSV(null), '""');
});

test('un borrador local solo se aplica si se hizo sobre la versión publicada vigente', () => {
  const pub = base();
  const editado = structuredClone(pub); editado.proy[0].obs = 'cambio local';
  assert.equal(R.decidirBorrador(pub, { base: R.huella(pub), estado: editado }), 'aplicar');
  const nuevaPublicada = structuredClone(pub); nuevaPublicada.proy[1].obs = 'cambio de otra persona';
  assert.equal(R.decidirBorrador(nuevaPublicada, { base: R.huella(pub), estado: editado }), 'obsoleto');
  assert.equal(R.decidirBorrador(pub, { base: R.huella(pub), estado: structuredClone(pub) }), 'ignorar');
  assert.equal(R.decidirBorrador(pub, null), 'ignorar');
  assert.equal(R.decidirBorrador(pub, { base: 'x', estado: { proy: 'no-array' } }), 'ignorar');
});

test('validarEstado detecta integridad referencial, enums, ids y tipos', () => {
  const S = base();
  S.proy[0].conv = 'inexistente';
  S.proy[1].estado = 'Ganado';
  S.proy[2].id = 'p1" onmouseover="x';
  S.proy[3].monto = -10;
  S.acc[0].proy = 'nadie';
  S.conv[0].cierre = '28/04/2026';
  const { errores } = R.validarEstado(S);
  const txt = errores.join('\n');
  for (const frag of ['convocatoria inexistente', 'estado no reconocido', 'id inválido', '«monto»', 'postulación inexistente', '«cierre»'])
    assert.match(txt, new RegExp(frag.replace(/[«»]/g, '.')), frag);
});

test('validarEstado rechaza estructuras que no son estado', () => {
  assert.ok(R.validarEstado(null).errores.length);
  assert.ok(R.validarEstado({ conv: [] }).errores.length);
});

test('ids duplicados y textos excesivos son errores', () => {
  const S = base();
  S.proy[1].id = S.proy[0].id;
  S.proy[2].titulo = 'x'.repeat(R.LIM.largo + 1);
  const t = R.validarEstado(S).errores.join('\n');
  assert.match(t, /duplicado/); assert.match(t, /supera/);
});

test('avisos de calidad de datos', () => {
  const av = R.validarEstado(base()).avisos.map(a => `${a.proy}:${a.msg}`).join('\n');
  assert.match(av, /p8:Lista de espera sin posición/);
  assert.match(av, /p8:Tiene resultado de concurso pero no fecha de envío/);
});

test('errores de formulario de postulación', () => {
  assert.deepEqual([...R.erroresProyecto({ ir: 'X', posLE: '', nota: '', monto: '', envio: '' })], []);
  assert.ok(R.erroresProyecto({ ir: '' }).length);
  assert.ok(R.erroresProyecto({ ir: 'X', posLE: 1.5 }).length);
  assert.ok(R.erroresProyecto({ ir: 'X', monto: -1 }).length);
  assert.ok(R.erroresProyecto({ ir: 'X', nota: -0.1 }).length);
});
