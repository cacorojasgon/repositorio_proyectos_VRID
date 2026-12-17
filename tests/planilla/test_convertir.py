"""Pruebas del conversor de la planilla de proyectos, con datos ficticios.
Requiere Python 3 con pandas y openpyxl (scripts/planilla/requirements.txt) y Node 22.
Uso: npm run test:planilla"""
import json, os, shutil, subprocess, sys, tempfile, unittest
from openpyxl import Workbook

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CONVERSOR = os.path.join(RAIZ, 'scripts', 'planilla', 'convertir.py')

def leer(ruta):
    with open(ruta, encoding='utf-8') as f: return f.read()

COL_P = ['ESTADO', 'CARPETA', 'PROCESO', 'SINE / SPR', 'Código RESOL', 'Gestor Tecnológico', 'Año postulación',
         'Fundamental / Aplicada / Fomento', 'Nacional / Internacional', 'Público / Privado', 'Institución_Tipo', 'Institución_Subtipo',
         'Nombre Institución', 'Alcance DITT', 'Nombre de concurso', 'Adjudicación (Si / No)', 'Año adjudicación', 'Tecnología del portafolio',
         'OC / SGL', 'Código SGL', 'Fecha de suscripción del convenio', 'Fecha inicio', 'Fecha término', 'Nombre ejecutivo UNAB',
         'Fechas entrega informes / productos', 'Título del Proyecto', 'Folio / Código Proyecto', 'Investigador encargado', 'RUT', 'DV',
         'Rol en el proyecto', 'Género (m/f)', 'Facultad', 'Centro/Instituto', 'Sede', 'Otras instituciones participantes',
         'Área del Conocimiento', 'ODS', 'Total aporte institución (Subsidio que llega a UNAB) $', 'Aporte pecuniario UNAB al proyecto $',
         'Aporte No pecuniario UNAB al proyecto $', 'Aporte contraparte publica pecuniario al proyecto (incluido subsidio ANID a terceros) $',
         'Aporte contraparte publica no pecuniaria al proyecto $', 'Aporte contraparte privada pecuniario al proyecto $',
         'Aporte contraparte privada no pecuniaria al proyecto $', 'Aporte contraparte tercer sector pecuniario al proyecto $',
         'Aporte contraparte tercer sector no pecuniaria al proyecto $', 'TOTAL Proyecto']
COL_A = ['', 'Título del Proyecto', 'Folio/Código Proyecto', 'N° CARPETA', 'SINE / SPR', 'Código RESOL', 'Código SGL', 'Nacional / Internacional',
         'Público / Privado', 'Fundamental / Aplicada', 'Institución', 'Institución_Tipo', 'Institución_Subtipo', 'Programa ', 'Concurso',
         'Investigador encargado', 'RUT', 'DV', 'Rol en el proyecto', 'Género (m/f)', 'Facultad', 'Centro/Instituto', 'Sede', 'Año postulación',
         'Año adjudicación', 'Vigente (SI/NO)', 'Fecha de suscripción del convenio', 'Fecha inicio', 'Fecha término',
         'Otras instituciones participantes', 'Área del Conocimiento', 'ODS', 'Total aporte institución $', 'Aporte pecuniario UNAB  $',
         'Aporte No pecuniario UNAB  $', 'Aporte contraparte publica pecuniario $', 'Aporte contraparte publica no pecuniaria $',
         'Aporte contraparte privada pecuniario $', 'Aporte contraparte privada no pecuniaria $', 'Aporte contraparte tercer sector pecuniario $',
         'Aporte contraparte tercer sector no pecuniaria $', 'MONTO Adjudicado Reporte', 'Observaciones', 'Fecha Reporte']

def fila_p(**k):
    base = {'ESTADO': 'REGISTRO', 'PROCESO': 'PUSH', 'SINE / SPR': 'SPR', 'Código RESOL': 'S/I', 'Gestor Tecnológico': 'XX',
            'Nombre Institución': 'AGENCIA NACIONAL INVESTIGACION Y DESARROLLO', 'Rol en el proyecto': 'BENEFICIARIA PRINCIPAL',
            'Sede': 'REPUBLICA', 'RUT': '11111111', 'DV': '1', 'Género (m/f)': 'f', 'TOTAL Proyecto': 0,
            'Fundamental / Aplicada / Fomento': 'APLICADA'}
    base.update(k); return [base.get(c) for c in COL_P]

def fila_a(**k):
    base = {'SINE / SPR': 'SPR', 'Rol en el proyecto': 'BENEFICIARIA PRINCIPAL', 'RUT': '11111111', 'DV': '1', 'Género (m/f)': 'f'}
    base.update(k); return [base.get(c) for c in COL_A]

POSTULADOS = [
    # 1) En Adjudicados, pero Postulados dice «No adjudicado» → debe quedar Adjudicado.
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2024, 'Nombre de concurso': 'FONDEF IDEA',
              'Título del Proyecto': 'Prototipo ficticio de sensor para pruebas', 'Folio / Código Proyecto': 'ID99I10001',
              'Investigador encargado': 'Pérez, Ana', 'Total aporte institución (Subsidio que llega a UNAB) $': 100000000}),
    # 2) Registro del conjunto validado (por código): el estado validado prevalece; la planilla completa el responsable.
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2025, 'Nombre de concurso': 'FONIS',
              'Título del Proyecto': 'Estudio ficticio de adherencia', 'Folio / Código Proyecto': 'SA99I0002', 'Investigador encargado': 'Soto, Luis'}),
    # 3) Mismo código, mismo año y mismo título → se fusiona.
    fila_p(**{'ESTADO': 'EN EJECUCION', 'Adjudicación (Si / No)': 'SI', 'Año postulación': 2024, 'Nombre de concurso': 'FONDEF IDEA',
              'Título del Proyecto': 'Plataforma ficticia de monitoreo', 'Folio / Código Proyecto': 'ID99I10003', 'Investigador encargado': 'Rojas, Eva',
              'Fecha inicio': 45400, 'Fecha término': 46130}),
    fila_p(**{'ESTADO': 'EN EJECUCION', 'Adjudicación (Si / No)': 'SI', 'Año postulación': 2024, 'Nombre de concurso': 'FONDEF IDEA',
              'Título del Proyecto': 'Plataforma ficticia de monitoreo ', 'Folio / Código Proyecto': 'ID99I10003', 'Investigador encargado': 'Rojas, Eva'}),
    # 4) Mismo código en proyectos distintos → se separan y uno queda sin código.
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2024, 'Nombre de concurso': 'FONDEF IDEA',
              'Título del Proyecto': 'Compuesto ficticio para acuicultura', 'Folio / Código Proyecto': 'ID99I10004', 'Investigador encargado': 'Díaz, Pía'}),
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2024, 'Nombre de concurso': 'FONDEF IDEA',
              'Título del Proyecto': 'Formulación ficticia dermatológica', 'Folio / Código Proyecto': 'ID99I10004', 'Investigador encargado': 'Mora, Iván'}),
    # 5) PDC (SINE/SPR = «No aplica») se incluye.
    fila_p(**{'ESTADO': 'EN EJECUCION', 'SINE / SPR': 'NO APLICA', 'Adjudicación (Si / No)': 'SI', 'Año postulación': 2025,
              'Nombre de concurso': 'PDC', 'Nombre Institución': 'UNAB', 'Título del Proyecto': 'Desarrollo ficticio interno',
              'Folio / Código Proyecto': 'PDC-PRUEBA-001', 'Investigador encargado': 'Vera, Tomás', 'Aporte pecuniario UNAB al proyecto $': 10000000}),
    # 6) SINE se excluye.
    fila_p(**{'ESTADO': 'REGISTRO', 'SINE / SPR': 'SINE', 'Adjudicación (Si / No)': 'SI', 'Año postulación': 2023, 'Nombre de concurso': 'NO APLICA',
              'Título del Proyecto': 'Servicio ficticio de laboratorio', 'Investigador encargado': 'Lagos, Rut'}),
    # 7) Repostulación: mismo título en dos años.
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2024, 'Nombre de concurso': 'FONIS',
              'Título del Proyecto': 'Intervención ficticia en atención primaria de salud', 'Investigador encargado': 'Núñez, Sara'}),
    fila_p(**{'ESTADO': 'POSTULADO', 'Adjudicación (Si / No)': 'PENDIENTE', 'Año postulación': 2026, 'Nombre de concurso': 'FONIS',
              'Título del Proyecto': 'Intervención ficticia en atención primaria de salud', 'Investigador encargado': 'Núñez, Sara'}),
    # 8) Sin código en la planilla; el listado de la agencia lo resuelve.
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2024, 'Nombre de concurso': 'FONDEF IDEA',
              'Título del Proyecto': 'Proyecto ficticio sin código en la planilla', 'Investigador encargado': 'Bravo, Inés'}),
    # 9) El mismo proyecto que ID99I10003, registrado con otro título y sin código; dirige otra institución.
    fila_p(**{'ESTADO': 'EN EJECUCION', 'Adjudicación (Si / No)': 'SI', 'Año postulación': 2024, 'Nombre de concurso': 'FONDEF IDEA',
              'Título del Proyecto': 'Monitoreo ficticio versión 2', 'Investigador encargado': 'Rojas, Eva'}),
]
LISTADO = ('codigo,responsable,responsable_unab,titulo\nID99I10010,ines rivas,,\nID99I10009,ines bravo,,\nID99I10001,otra persona,,\n'
           'ID99I10003,director externo,eva rojas,\n')
ADJUDICADOS = [
    fila_a(**{'Título del Proyecto': 'Prototipo ficticio de sensor para pruebas', 'Folio/Código Proyecto': 'ID99I10001', 'Vigente (SI/NO)': 'Si',
              'Año postulación': 2024, 'Total aporte institución $': 100000000, 'Aporte contraparte publica pecuniario $': 20000000,
              'MONTO Adjudicado Reporte': 150000000}),
]
VALIDADO = {
    'convocatorias': [{'id': 'fonis-2099', 'nombre': 'FONIS 2099', 'instrumento': 'FONIS'}],
    'proyectos': [{'id': 'SA99I0002', 'codigo': 'SA99I0002', 'conv': 'fonis-2099', 'titulo': 'Estudio ficticio de adherencia',
                   'rol': 'Beneficiaria principal', 'estado': 'Lista de espera', 'posLE': 2}],
    'tareas': [], 'obligaciones': [], 'alertas': [], 'riesgos': [], 'bitacora': [], 'sesiones': []
}

class Conversor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(prefix='planilla-')
        wb = Workbook(); wb.remove(wb.active)
        ws = wb.create_sheet('Postulados'); ws.append(COL_P)
        for f in POSTULADOS: ws.append(f)
        ws = wb.create_sheet('Adjudicados'); ws.append(COL_A); ws.append(['', 'titulo_proyecto', 'folio'] + [''] * (len(COL_A) - 3))
        for f in ADJUDICADOS: ws.append(f)
        cls.xlsx = os.path.join(cls.dir, 'planilla.xlsx'); wb.save(cls.xlsx)
        cls.val = os.path.join(cls.dir, 'validado.json')
        with open(cls.val, 'w', encoding='utf-8') as f: json.dump(VALIDADO, f)
        cls.sal = os.path.join(cls.dir, 'salida')
        cls.cod = os.path.join(cls.dir, 'codigos.csv')
        with open(cls.cod, 'w', encoding='utf-8') as f: f.write(LISTADO)
        cls.res = subprocess.run([sys.executable, CONVERSOR, '--planilla', cls.xlsx, '--validado', cls.val, '--codigos', cls.cod,
                                  '--salida', cls.sal, '--hoy', '2026-12-17'],
                                 capture_output=True, text=True)
        cls.D = json.loads(leer(os.path.join(cls.sal, 'conjunto-completo.json'))) if cls.res.returncode == 0 else None
        cls.I = json.loads(leer(os.path.join(cls.sal, 'carga-masiva-importar.json'))) if cls.res.returncode == 0 else None
        # Segunda corrida: la base ya cargada (conjunto completo) hace de conjunto validado.
        cls.sal2 = os.path.join(cls.dir, 'salida2')
        # El listado de códigos se vuelve a entregar en cada corrida: guarda las equivalencias.
        cls.res2 = subprocess.run([sys.executable, CONVERSOR, '--planilla', cls.xlsx, '--validado', os.path.join(cls.sal, 'conjunto-completo.json'),
                                   '--codigos', cls.cod, '--salida', cls.sal2, '--hoy', '2026-12-17', '--sin-informe'], capture_output=True, text=True)
        cls.P = {p['id']: p for p in (cls.D or {}).get('proyectos', [])}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir, ignore_errors=True)

    def test_valida_sin_errores_y_genera_libro(self):
        self.assertEqual(self.res.returncode, 0, self.res.stdout + self.res.stderr)
        self.assertIn('0 errores', leer(os.path.join(self.sal, 'validacion.txt')))
        self.assertTrue(os.path.exists(os.path.join(self.sal, 'carga-masiva-conciliacion.xlsx')))

    def test_adjudicados_prevalece_sobre_postulados(self):
        p = self.P['ID99I10001']
        self.assertEqual(p['estado'], 'Adjudicado'); self.assertEqual(p['fase'], 'Vigente')
        self.assertEqual(p['monto'], 120000000)  # subsidio a UNAB + aporte público pecuniario
        self.assertEqual(p['conv'], 'idea-i-d-2099')  # año de la convocatoria según el código

    def test_conjunto_validado_prevalece(self):
        p = self.P['SA99I0002']
        self.assertEqual(p['estado'], 'Lista de espera'); self.assertEqual(p['responsable'], 'Luis Soto')
        self.assertEqual(sum(1 for q in self.D['proyectos'] if 'ficticio de adherencia' in q['titulo']), 1)

    def test_duplicados_y_codigos_repetidos(self):
        self.assertEqual(sum(1 for q in self.D['proyectos'] if q.get('codigo') == 'ID99I10003'), 1)
        compuestos = [q for q in self.D['proyectos'] if q['titulo'] in ('Compuesto ficticio para acuicultura', 'Formulación ficticia dermatológica')]
        self.assertEqual(len(compuestos), 2)
        self.assertEqual(sorted(bool(q.get('codigo')) for q in compuestos), [False, True])

    def test_pdc_incluido_y_sine_excluido(self):
        self.assertEqual(self.P['PDC-PRUEBA-001']['estado'], 'Adjudicado')
        self.assertEqual(self.P['PDC-PRUEBA-001']['monto'], 10000000)
        self.assertFalse(any('Servicio ficticio' in q['titulo'] for q in self.D['proyectos']))

    def test_repostulacion_enlazada(self):
        L = sorted((q for q in self.D['proyectos'] if q['titulo'].startswith('Intervención ficticia')), key=lambda q: q['conv'])
        self.assertEqual(len(L), 2); self.assertEqual(L[1].get('antecedente'), L[0]['id'])
        self.assertEqual(L[0].get('repostulacion'), 'Sí postuló')
        self.assertEqual(L[1]['estado'], 'En evaluación')

    def test_no_copia_rut_ni_genero(self):
        for f in ('carga-masiva-importar.json', 'conjunto-completo.json'):
            txt = leer(os.path.join(self.sal, f))
            self.assertNotIn('11111111', txt); self.assertNotIn('Género', txt); self.assertNotIn('"rut"', txt.lower())

    def test_archivo_a_importar_solo_lleva_cambios(self):
        ids = {r['id'] for r in self.I['proyectos']}
        self.assertIn('SA99I0002', ids)  # se le completó el responsable
        self.assertIn('fonis-2099', {r['id'] for r in self.I['convocatorias']})  # referenciada por el anterior
        self.assertEqual(len(self.I['proyectos']), len(self.D['proyectos']))

    def test_segunda_corrida_reconoce_lo_importado(self):
        self.assertEqual(self.res2.returncode, 0, self.res2.stdout + self.res2.stderr)
        I2 = json.loads(leer(os.path.join(self.sal2, 'carga-masiva-importar.json')))
        self.assertEqual(sum(len(v) for v in I2.values()), 0)
        D2 = json.loads(leer(os.path.join(self.sal2, 'conjunto-completo.json')))
        self.assertEqual(len(D2['proyectos']), len(self.D['proyectos']))

    def test_lo_validado_no_se_sobrescribe_con_la_planilla(self):
        # Si la base dice otra cosa que la planilla, prevalece la base y la diferencia queda informada.
        base = json.loads(leer(os.path.join(self.sal, 'conjunto-completo.json')))
        for p in base['proyectos']:
            if p['id'] == 'PDC-PRUEBA-001': p['estado'] = 'No adjudicado'; p.pop('fase', None); p.pop('monto', None)
        ruta = os.path.join(self.dir, 'base-editada.json')
        with open(ruta, 'w', encoding='utf-8') as f: json.dump(base, f)
        sal3 = os.path.join(self.dir, 'salida3')
        r = subprocess.run([sys.executable, CONVERSOR, '--planilla', self.xlsx, '--validado', ruta, '--salida', sal3, '--hoy', '2026-12-17', '--sin-informe'],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        I3 = json.loads(leer(os.path.join(sal3, 'carga-masiva-importar.json')))
        self.assertFalse(any(p['id'] == 'PDC-PRUEBA-001' for p in I3['proyectos']))
        K = json.loads(leer(os.path.join(sal3, 'conciliacion.json')))
        self.assertTrue(any(c['codigo'] == 'PDC-PRUEBA-001' and 'estado' in c['detalle'] for c in K['conflictos']))

    def test_listado_asigna_codigo_sin_cambiar_identificador(self):
        p = next(q for q in self.D['proyectos'] if q['titulo'] == 'Proyecto ficticio sin código en la planilla')
        self.assertEqual(p['codigo'], 'ID99I10009'); self.assertTrue(p['id'].startswith('pl-'))
        K = json.loads(leer(os.path.join(self.sal, 'conciliacion.json')))
        self.assertTrue(any(f['codigo'] == 'ID99I10001' and f['motivo'].startswith('Director/a del listado') for f in K['fusiones']))
        self.assertEqual(self.P['ID99I10001']['responsable'], 'Ana Pérez')  # el listado no cambia al responsable
        # Coincidir solo en el nombre de pila (Inés Rivas / Inés Bravo) no basta para asignar un código.
        self.assertFalse(any(q.get('codigo') == 'ID99I10010' for q in self.D['proyectos']))

    def test_equivalencia_une_fila_sin_codigo(self):
        self.assertFalse(any(q['titulo'] == 'Monitoreo ficticio versión 2' for q in self.D['proyectos']))
        p = next(q for q in self.D['proyectos'] if q.get('codigo') == 'ID99I10003')
        self.assertEqual(len([q for q in self.D['proyectos'] if q.get('codigo') == 'ID99I10003']), 1)
        self.assertIn('Postulados filas', p['obs'])

# Ajustes explícitos por fila (--ajustes): filas 2 a 7 de esta planilla.
POST_AJ = [
    # 2) Validado con título provisorio: la planilla lo completa.
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2025, 'Nombre de concurso': 'FONIS',
              'Título del Proyecto': 'Estudio ficticio de adherencia en atención primaria', 'Folio / Código Proyecto': 'SA99I0002', 'Investigador encargado': 'Soto, Luis'}),
    # 3) Sin marca SINE/SPR: se incluye por ajuste.
    fila_p(**{'ESTADO': 'NO ADJUDICADO', 'SINE / SPR': None, 'Adjudicación (Si / No)': 'NO', 'Año postulación': 2026,
              'Nombre de concurso': 'FONDEF INVESTIGACIÓN TECNOLÓGICA', 'Título del Proyecto': 'Herramienta ficticia sin clasificación', 'Investigador encargado': 'Paz, Olga'}),
    # 4) y 5) La misma postulación registrada en dos concursos: la fila 4 se excluye.
    fila_p(**{'ESTADO': 'POSTULADO', 'Adjudicación (Si / No)': 'PENDIENTE', 'Año postulación': 2026, 'Nombre de concurso': 'CONCURSO REGIONAL FICTICIO',
              'Nombre Institución': 'ENTIDAD FICTICIA', 'Título del Proyecto': 'Estrategia ficticia regional', 'Investigador encargado': 'Ríos, Juan'}),
    fila_p(**{'ESTADO': 'POSTULADO', 'Adjudicación (Si / No)': 'PENDIENTE', 'Año postulación': 2026, 'Nombre de concurso': 'LÍNEA FICTICIA DEL CONCURSO',
              'Nombre Institución': 'ENTIDAD FICTICIA', 'Título del Proyecto': 'Estrategia ficticia regional', 'Investigador encargado': 'Ríos, Juan'}),
    # 6) y 7) «Pendiente» en la planilla, presentadas según otra fuente.
    fila_p(**{'ESTADO': 'PENDIENTE', 'Año postulación': 2026, 'Nombre de concurso': 'CONVOCATORIA FICTICIA', 'Nombre Institución': 'SERVICIO FICTICIO',
              'Título del Proyecto': 'Evaluación ficticia de riesgos laborales', 'Investigador encargado': 'Leal, Ema'}),
    fila_p(**{'ESTADO': 'PENDIENTE', 'Año postulación': 2026, 'Nombre de concurso': 'CONVOCATORIA FICTICIA', 'Nombre Institución': 'SERVICIO FICTICIO',
              'Título del Proyecto': 'Modelo ficticio de prevención', 'Investigador encargado': 'Cruz, Leo', 'Gestor Tecnológico': ' YY '}),
]
AJUSTES = ('fila,accion,valor,motivo\n3,incluir,SPR,fondo de I+D sin marca\n4,excluir,,duplicado de la fila 5\n'
           '6,estado,En evaluación,presentada según el informe\n7,estado,En evaluación,presentada según el informe\n6,cierre,2099-09-04,cierre publicado\n')
VALIDADO_AJ = {**VALIDADO, 'proyectos': [{**VALIDADO['proyectos'][0], 'titulo': '(Título no registrado en nómina)'}]}

class Ajustes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(prefix='planilla-aj-')
        wb = Workbook(); wb.remove(wb.active)
        ws = wb.create_sheet('Postulados'); ws.append(COL_P)
        for f in POST_AJ: ws.append(f)
        ws = wb.create_sheet('Adjudicados'); ws.append(COL_A); ws.append(['', 'titulo_proyecto', 'folio'] + [''] * (len(COL_A) - 3))
        cls.xlsx = os.path.join(cls.dir, 'planilla.xlsx'); wb.save(cls.xlsx)
        val = os.path.join(cls.dir, 'validado.json')
        with open(val, 'w', encoding='utf-8') as f: json.dump(VALIDADO_AJ, f)
        cls.aj = os.path.join(cls.dir, 'ajustes.csv')
        with open(cls.aj, 'w', encoding='utf-8') as f: f.write(AJUSTES)
        def correr(validado, salida, *extra):
            r = subprocess.run([sys.executable, CONVERSOR, '--planilla', cls.xlsx, '--validado', validado, '--salida', salida,
                                '--hoy', '2026-12-17', '--sin-informe', *extra], capture_output=True, text=True)
            return r
        # Primera carga sin ajustes; luego la base editada a mano en un registro, y una segunda carga con ajustes.
        cls.s1 = os.path.join(cls.dir, 's1'); cls.r1 = correr(val, cls.s1)
        base = json.loads(leer(os.path.join(cls.s1, 'conjunto-completo.json')))
        for p in base['proyectos']:
            if p['titulo'] == 'Modelo ficticio de prevención': p['estado'] = 'No adjudicado'
        cls.base = os.path.join(cls.dir, 'base.json')
        with open(cls.base, 'w', encoding='utf-8') as f: json.dump(base, f)
        cls.ges = os.path.join(cls.dir, 'gestoras.csv')
        with open(cls.ges, 'w', encoding='utf-8') as f: f.write('sigla,nombre\nXX,Gestora ficticia\n')
        cls.s2 = os.path.join(cls.dir, 's2'); cls.r2 = correr(cls.base, cls.s2, '--ajustes', cls.aj, '--gestoras', cls.ges)
        cls.correr = staticmethod(correr)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir, ignore_errors=True)

    def test_titulo_provisorio_se_completa(self):
        self.assertEqual(self.r1.returncode, 0, self.r1.stdout + self.r1.stderr)
        D = json.loads(leer(os.path.join(self.s1, 'conjunto-completo.json')))
        self.assertEqual(next(p for p in D['proyectos'] if p['id'] == 'SA99I0002')['titulo'], 'Estudio ficticio de adherencia en atención primaria')

    def test_ajustes_incluyen_excluyen_y_fijan_estado_y_cierre(self):
        self.assertEqual(self.r2.returncode, 0, self.r2.stdout + self.r2.stderr)
        I = json.loads(leer(os.path.join(self.s2, 'carga-masiva-importar.json')))
        D = json.loads(leer(os.path.join(self.s2, 'conjunto-completo.json')))
        K = json.loads(leer(os.path.join(self.s2, 'conciliacion.json')))
        tit = {p['titulo']: p for p in D['proyectos']}
        self.assertIn('Herramienta ficticia sin clasificación', {p['titulo'] for p in I['proyectos']})
        # La fila excluida ya estaba en la base: no se borra, se informa para eliminarla a mano.
        dup = [p for p in D['proyectos'] if p['titulo'] == 'Estrategia ficticia regional']
        self.assertEqual(len(dup), 2)
        self.assertEqual(len([c for c in K['conflictos'] if c['tipo'] == 'Eliminar a mano']), 1)
        # El ajuste de estado cambia lo que venía de la planilla, pero no lo editado en la herramienta.
        self.assertEqual(tit['Evaluación ficticia de riesgos laborales']['estado'], 'En evaluación')
        self.assertEqual(tit['Modelo ficticio de prevención']['estado'], 'No adjudicado')
        conv = next(c for c in D['convocatorias'] if c['id'] == tit['Evaluación ficticia de riesgos laborales']['conv'])
        self.assertEqual(conv['cierre'], '2099-09-04')

    def test_gestora_desde_la_sigla(self):
        D = json.loads(leer(os.path.join(self.s2, 'conjunto-completo.json')))
        K = json.loads(leer(os.path.join(self.s2, 'conciliacion.json')))
        tit = {p['titulo']: p for p in D['proyectos']}
        self.assertEqual(tit['Evaluación ficticia de riesgos laborales']['gestora'], 'Gestora ficticia')
        self.assertEqual(tit['Estudio ficticio de adherencia en atención primaria']['gestora'], 'Gestora ficticia')  # completa el validado
        self.assertNotIn('gestora', tit['Modelo ficticio de prevención'])
        self.assertEqual(K['gestoras_sin_nombre'], {'YY': 1})

    def test_ajuste_invalido_detiene_la_carga(self):
        malo = os.path.join(self.dir, 'malo.csv')
        with open(malo, 'w', encoding='utf-8') as f: f.write('fila,accion,valor,motivo\n3,estado,Aprobado,\n')
        r = self.correr(self.base, os.path.join(self.dir, 's3'), '--ajustes', malo)
        self.assertNotEqual(r.returncode, 0); self.assertIn('no es un estado', r.stderr)

if __name__ == '__main__':
    unittest.main()
