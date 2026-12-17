"""Libro de revisión de la carga masiva. Lo invoca convertir.py; uso directo: python3 scripts/planilla/informe.py carpeta_salida"""
import json, re, sys, collections
from openpyxl import Workbook
from openpyxl.styles import PatternFill, Font, Alignment
from openpyxl.utils import get_column_letter
d = sys.argv[1]; val_txt = f'{d}/validacion.txt'; out = f'{d}/carga-masiva-conciliacion.xlsx'
D = json.load(open(f'{d}/conjunto-completo.json')); K = json.load(open(f'{d}/conciliacion.json'))
AZUL = PatternFill('solid', fgColor='1B2A41'); CARM = PatternFill('solid', fgColor='9B1B30'); BLANCO = Font(color='FFFFFF')
def hoja(wb, titulo, filas, cols, color=AZUL):
    ws = wb.create_sheet(titulo); ws.append([c[1] for c in cols])
    for c in ws[1]: c.fill = color; c.font = BLANCO; c.alignment = Alignment(vertical='center', wrap_text=True)
    for f in filas: ws.append([f.get(c[0], '') if not isinstance(f.get(c[0]), (list, dict)) else json.dumps(f.get(c[0]), ensure_ascii=False) for c in cols])
    for i, c in enumerate(cols, 1): ws.column_dimensions[get_column_letter(i)].width = c[2]
    for row in ws.iter_rows(min_row=2):
        for c in row: c.alignment = Alignment(vertical='top', wrap_text=True)
    ws.freeze_panes = 'B2'; ws.auto_filter.ref = ws.dimensions
    return ws

n = K['n']; P = D['proyectos']; B = K['base']
convs = {c['id']: c for c in D['convocatorias']}
cons_ids = {c['id'] for c in K['coinc']}
nuevos_ids = {x['id'] for x in K['nuevos']}
est_tot = collections.Counter(p['estado'] for p in P)
tipo = collections.Counter(x['tipo'] for x in K['nuevos'])
avisos = [l.strip()[2:] for l in open(val_txt) if l.strip().startswith('·')]
av_c = collections.Counter(re.sub(r'^[^:]+: ', '', a) if ':' in a else a for a in avisos)

adj_mal = [x['id'] for x in K['nuevos'] if (x['adjudicados'] or x['adj_x'] == 'SI') and x['estado'] != 'Adjudicado']
dobles = [k for k, v in collections.Counter(c['id'] for c in K['coinc']).items() if v > 1]
consist = ('ninguna fila de Adjudicados ni adjudicación «Sí» quedó con otro estado' if not adj_mal else f"{len(adj_mal)} proyectos con adjudicación «Sí» quedaron con otro estado (ver Decisiones)") + \
          (' y ningún registro del conjunto validado se duplicó' if not dobles else f"; {len(dobles)} registros validados con más de una fila")
por_verificar = []
for x in K['nuevos']:
    if x['estado'] == 'En preparación':
        por_verificar.append(dict(id=x['id'], motivo='Estado «Pendiente» en la planilla; se cargó como «En preparación».', filas=x['filas'], titulo=x['titulo']))
    if x['estado'] == 'Adjudicado' and x['fase'] == 'Sin información':
        por_verificar.append(dict(id=x['id'], motivo='Adjudicado sin fechas ni vigencia: fase «Sin información».', filas=x['filas'], titulo=x['titulo']))
for c in K['conflictos']:
    if c['tipo'] in ('Estado contradictorio', 'Resultado inferido', 'Sin resultado', 'Estado no reconocido', 'Eliminar a mano'):
        por_verificar.append(dict(id=c['codigo'], motivo=f"{c['tipo']}: {c['detalle']} Decisión: {c['decision']}", filas='', titulo=c['titulo']))
for c in K['coinc']:
    if c['via'] not in ('código', 'título', 'identificador'):
        por_verificar.append(dict(id=c['id'], motivo=f"Emparejado con el consolidado por {c['via']}.", filas=c['filas'], titulo=next(p['titulo'] for p in P if p['id'] == c['id'])[:150]))
for f in K['fusiones']:
    if f['motivo'].startswith(('Código asignado', 'Código del listado sin fila')):
        por_verificar.append(dict(id=f['codigo'], motivo=f"{f['motivo']} ({f['diferencias']}).", filas=f['filas'], titulo=f['titulo']))
    if f['motivo'].startswith('Código repetido'):
        por_verificar.append(dict(id=f['codigo'], motivo=f"Código repetido en dos proyectos distintos (filas {f['filas']}).", filas=f['filas'], titulo=f['titulo']))

wb = Workbook(); lee = wb.active; lee.title = 'Léame'
T = [
 'Carga masiva de proyectos SPR y PDC: conciliación con el conjunto validado',
 '',
 'Archivo a importar: carga-masiva-importar.json (en la herramienta: «Datos e historial» → «Importar JSON»). Este libro es solo para revisión; la herramienta no importa Excel.',
 f"El archivo contiene {K['archivo']['cambios']} registros nuevos o con cambios ({K['archivo']['nuevos_registros']} nuevos) y {K['archivo']['referencias']} registros sin cambios que se incluyen porque los anteriores los referencian. Los demás registros de la base no se tocan.",
 'La importación agrega o reemplaza registros por su identificador: no borra nada. Si después de la primera importación editaste en la herramienta algún registro del consolidado, al reimportar ese registro vuelve al valor del archivo.',
 '',
 'Fuentes',
 f"· Conjunto validado: {B['proyectos']} proyectos, {B['convocatorias']} convocatorias y {B['tareas']} tareas (se incluye completo).",
 f"· Planilla de proyectos, hoja Postulados: {n['filas_post']} filas con SINE/SPR = «SPR» o «No aplica» (PDC).",
 f"· Planilla de proyectos, hoja Adjudicados: {n['filas_adj']} filas SPR o PDC; todas se encontraron en Postulados.",
 f"· Quedan fuera: {', '.join(f'{v} filas {k}' for k, v in K['excluidas'].items())} (servicios, contratos y licitaciones, o sin clasificación). La hoja oculta Postulados_antiguo no se usa.",
 '· No se importan RUT, dígito verificador ni género de las personas.',
 *([f"· Siglas de gestora DITT sin nombre en el listado (la gestora queda vacía): {', '.join(f'{k} ({v} filas)' for k, v in K['gestoras_sin_nombre'].items())}."] if K.get('gestoras_sin_nombre') else []),
 '',
 'Reglas de prioridad',
 '1. Consolidado validado. Si un proyecto está en el consolidado, se conservan todos sus valores. La planilla solo completa campos vacíos (responsable, región, fuente, título provisorio y, si está adjudicado, monto, fase, término y duración), y cada diferencia queda en la hoja Decisiones.',
 '2. Hoja Adjudicados. Si un proyecto figura en esa hoja, queda «Adjudicado» aunque Postulados diga otra cosa. La vigencia de Adjudicados decide la fase (Sí = Vigente, No = Cerrado).',
 '3. Hoja Postulados, para lo demás.',
 *([f"4. Ajustes explícitos ({len(K.get('ajustes', []))}): excluyen o incluyen filas, fijan estados y fechas de cierre; cada uno queda en la hoja Decisiones con su motivo. Un registro validado solo toma el estado del ajuste si conserva el que venía de la planilla."] if K.get('ajustes') else []),
 '',
 'Cruce y deduplicación',
 '· Con el consolidado: por código (tolerando confusiones I/1 y O/0), luego por título (también el título abreviado del consolidado) y, dentro de la misma convocatoria, por responsable. Cada registro del consolidado se empareja una sola vez.',
 '· Dentro de la planilla: el mismo código con el mismo año y un título equivalente se fusiona. Si el código se repite en proyectos distintos, lo conserva la fila que calza con el concurso y el año, y la otra queda sin código.',
 '· Un mismo título en años distintos se registra como repostulación: el campo «Postulación anterior» enlaza ambas.',
 '· Si se entrega un listado de códigos de la agencia (por ejemplo, las carpetas de postulación), se asigna el código a la única fila sin código del mismo concurso, año y apellido; si quien figura en el listado no coincide con el responsable UNAB, solo se informa (suele dirigir el proyecto desde otra institución). Las columnas opcionales responsable_unab y titulo del listado permiten unir una fila sin código con su registro.',
 '· Al completar desde la planilla, «Sin información» y «Sin dato» cuentan como campos vacíos.',
 '',
 'Equivalencias',
 '· Estado: Registro/Postulado con adjudicación «Sí», Adjudicado, En ejecución, En formalización y Aprobada con observaciones → Adjudicado. No adjudicado, Suspendido o adjudicación «No» → No adjudicado. No postulado → No enviada. Postulado con adjudicación pendiente → En evaluación. Pendiente → En preparación.',
 '· Fase: En ejecución o vigente → Vigente; Adjudicado, En formalización o Aprobada con observaciones → Por iniciar; vigencia «No» o término vencido → Cerrado.',
 '· Convocatoria: concurso + año. En FONDEF y FONIS el año sigue al código de la agencia (por ejemplo, ID25 = IDeA I+D 2025, postulado en 2024); sin código, se aplica el mismo desfase habitual del concurso. En los demás concursos el año es el de postulación. FIC-R y FRPD se separan por gobierno regional.',
 '· Monto adjudicado: subsidio que llega a UNAB más el aporte público pecuniario a terceros (equivale al subsidio total de la agencia). El costo total del proyecto y el subsidio que llega a UNAB quedan en Observaciones.',
 '· Rol: Beneficiaria principal o Principal → Beneficiaria principal; Secundaria, Coejecutor o Asociada → Beneficiaria asociada; Colaboradora o Tutor → Colaboradora.',
 '· Observaciones de cada proyecto nuevo: filas de origen, estado original de la planilla, agencia, gestor/a DITT, facultad, centro, sede, área, ODS, carpeta y códigos RESOL y SGL.',
 '',
 'Resultado',
 f"· {len(P)} proyectos: {B['proyectos']} del conjunto validado ({len(cons_ids)} encontrados en la planilla) y {len(nuevos_ids)} nuevos ({tipo['SPR']} SPR y {tipo['PDC']} PDC).",
 f"· {len(D['convocatorias'])} convocatorias: {B['convocatorias']} del conjunto validado y {len(K['convs'])} nuevas.",
 '· Estados: ' + ', '.join(f'{k} {v}' for k, v in est_tot.most_common()) + '.',
 f"· Validación con las reglas de la herramienta al {K['hoy']}: 0 errores; los avisos de calidad están en la hoja Avisos.",
 f"· Consistencia: {consist}.",
 '',
 'Hojas: Por verificar, Decisiones, Consolidado, Nuevos, Códigos y duplicados, Convocatorias, Avisos.',
 '',
 'Documento de uso interno. Contiene información de proyectos y personas: no compartir fuera del equipo DGI–DITT.']
for t in T: lee.append([t])
lee.column_dimensions['A'].width = 160
for row in lee.iter_rows():
    for c in row: c.alignment = Alignment(wrap_text=True, vertical='top')
for r, t in enumerate(T, 1):
    if r == 1 or t in ('Fuentes', 'Reglas de prioridad', 'Cruce y deduplicación', 'Equivalencias', 'Resultado'):
        lee.cell(r, 1).font = Font(color='1B2A41', size=14 if r == 1 else 12)

hoja(wb, 'Por verificar', por_verificar, [('id', 'Registro', 16), ('motivo', 'Motivo', 90), ('filas', 'Filas planilla', 14), ('titulo', 'Título', 70)], CARM)
hoja(wb, 'Decisiones', K['conflictos'], [('tipo', 'Tipo', 22), ('codigo', 'Registro', 16), ('titulo', 'Título', 55), ('detalle', 'Diferencia', 70), ('decision', 'Decisión', 34)])
hoja(wb, 'Consolidado', K['coinc'] + [dict(id=x['id'], via='sin fila en la planilla', filas='', estado=x['estado'], completado='—', diferencias='—') for x in K['sin_par']],
     [('id', 'Registro', 14), ('via', 'Emparejado por', 26), ('filas', 'Filas Postulados', 12), ('estado', 'Estado (consolidado)', 16), ('completado', 'Campos completados desde la planilla', 50), ('diferencias', 'Diferencias (prevalece el consolidado)', 80)])
hoja(wb, 'Nuevos', [dict(x, conv=convs[x['conv']]['nombre']) for x in K['nuevos']],
     [('id', 'Registro', 16), ('filas', 'Filas Postulados', 10), ('adjudicados', 'Fila Adjudicados', 10), ('codigo', 'Código', 14), ('conv', 'Convocatoria', 34),
      ('titulo', 'Título', 60), ('rol', 'Rol UNAB', 20), ('estado_x', 'Estado planilla', 16), ('adj_x', 'Adjudicación planilla', 14), ('estado', 'Estado cargado', 15), ('fase', 'Fase', 13), ('monto', 'Monto ($)', 14)])
hoja(wb, 'Códigos y duplicados', K['fusiones'], [('motivo', 'Caso', 34), ('codigo', 'Código', 14), ('titulo', 'Título', 60), ('filas', 'Filas', 30), ('diferencias', 'Diferencias', 30), ('conserva', 'Se conserva', 22)])
cnt = collections.Counter(p['conv'] for p in P)
hoja(wb, 'Convocatorias', [dict(c, n=cnt[c['id']], origen='consolidado' if c['id'] not in {x['id'] for x in K['convs']} else 'nueva') for c in D['convocatorias']],
     [('id', 'Id', 40), ('nombre', 'Nombre', 50), ('instrumento', 'Instrumento', 12), ('agencia', 'Agencia', 22), ('n', 'Proyectos', 10), ('origen', 'Origen', 12), ('nota', 'Nota', 60)])
hoja(wb, 'Avisos', [dict(msg=k, n=v) for k, v in av_c.most_common()] + [dict(msg='', n='')] + [dict(msg=a, n='') for a in avisos],
     [('msg', 'Aviso de calidad (resumen y detalle)', 110), ('n', 'Casos', 10)])
wb.save(out)
print('por verificar', len(por_verificar), collections.Counter(x['motivo'].split(':')[0][:40] for x in por_verificar))
