"""Carga masiva desde la planilla de proyectos (hojas Postulados y Adjudicados).

Convierte las filas SPR y PDC (SINE/SPR = «No aplica») al modelo de la herramienta, las cruza con un
conjunto validado (exportación o consolidado) y genera, en la carpeta de salida:
  carga-masiva-importar.json    lo que se importa: registros nuevos o con cambios (y los que estos referencian)
  conjunto-completo.json        conjunto validado más la planilla, para revisión
  conciliacion.json             decisiones, cruces y duplicados (insumo del informe)
  validacion.txt                avisos de calidad del conjunto completo (scripts/validate.mjs)
  carga-masiva-conciliacion.xlsx  libro de revisión

Prioridad: conjunto validado > hoja Adjudicados > hoja Postulados. Un registro del conjunto validado
no se sobrescribe: la planilla solo completa campos vacíos y las diferencias quedan en el informe.
Los proyectos nuevos reciben un identificador estable (código o resumen de sus datos), de modo que
una corrida posterior, con una exportación de la herramienta como --validado, los reconoce y no
los duplica. Use siempre una exportación reciente como --validado.
No lee ni copia RUT, dígito verificador ni género.

Uso:
  python3 scripts/planilla/convertir.py --planilla data/privado/planilla.xlsx \
      --validado data/privado/consolidado.json --salida data/privado/carga [--hoy AAAA-MM-DD]
      [--codigos data/privado/codigos.csv] [--ajustes data/privado/ajustes.csv] [--gestoras data/privado/gestoras.csv]

Ajustes (CSV fila,accion,valor,motivo; fila es la de la hoja Postulados):
  excluir   la fila no se carga (duplicado, declarada fuera de bases, etc.)
  incluir   valor SPR o PDC: carga una fila sin esa marca en la columna SINE / SPR
  estado    valor: un estado de la herramienta; reemplaza el que resulta de la planilla
  cierre    valor AAAA-MM-DD: fecha de cierre de la convocatoria de la fila, si no tiene
Un registro ya validado solo toma el estado del ajuste si conserva el que venía de la planilla.
"""
import argparse, os, subprocess, sys, re, json, hashlib, unicodedata, datetime as dt, collections, difflib
import pandas as pd

ap_ = argparse.ArgumentParser(description='Carga masiva desde la planilla de proyectos.')
ap_.add_argument('--planilla', required=True, help='Libro Excel con las hojas Postulados y Adjudicados')
ap_.add_argument('--validado', help='JSON validado que prevalece (consolidado o exportación de la herramienta)')
ap_.add_argument('--salida', required=True, help='Carpeta de salida (fuera del control de versiones)')
ap_.add_argument('--codigos', help='CSV codigo,responsable[,responsable_unab][,titulo]: listado de la agencia; responsable es quien figura en la carpeta (puede dirigir otra institución)')
ap_.add_argument('--ajustes', help='CSV fila,accion,valor,motivo: decisiones explícitas sobre filas de Postulados (excluir; incluir SPR o PDC; estado; cierre de la convocatoria)')
ap_.add_argument('--gestoras', help='CSV sigla,nombre: nombre de la gestora DITT para cada sigla de la columna «Gestor Tecnológico»')
ap_.add_argument('--hoy', default=dt.date.today().isoformat(), help='Fecha de referencia AAAA-MM-DD')
ap_.add_argument('--sin-informe', action='store_true', help='No generar el libro de revisión')
ARGS = ap_.parse_args()
FUENTE, CONSOL, SAL, HOY = ARGS.planilla, ARGS.validado, ARGS.salida, ARGS.hoy
HOYD = dt.date.fromisoformat(HOY)
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
os.makedirs(SAL, exist_ok=True)

def nz(v):
    return v is not None and not (isinstance(v, float) and pd.isna(v)) and not (v is pd.NaT)
def txt(v):
    return re.sub(r'\s+', ' ', str(v).replace('_x000D_', ' ')).strip() if nz(v) else ''
def up(v): return txt(v).upper()
def sinac(s):
    s = unicodedata.normalize('NFKD', s); return ''.join(c for c in s if not unicodedata.combining(c))
def clave(v): return re.sub(r' +', ' ', re.sub(r'[^A-Z0-9 ]', ' ', sinac(up(v)))).strip()
def slug(s): return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', sinac(s).lower())).strip('-')
VACIOS = {'', 'S/I', 'SIN INFORMACION', 'NO APLICA', 'N/A', 'NA', '-', 'NAN'}
def util(v): return txt(v) if clave(v) not in {clave(x) for x in VACIOS} else ''
def codkey(c):
    c = re.sub(r'[\s\-_/.]', '', up(c)); return c.replace('I', '1').replace('O', '0')

def fecha(v):
    """Devuelve (iso|None, dias|None). Números < 3000 se leen como plazo en días."""
    if not nz(v): return None, None
    if isinstance(v, (dt.datetime, pd.Timestamp)): return v.date().isoformat(), None
    if isinstance(v, dt.date): return v.isoformat(), None
    if isinstance(v, (int, float)):
        if v < 3000: return None, int(v)
        return (dt.date(1899, 12, 30) + dt.timedelta(days=int(v))).isoformat(), None
    s = txt(v)
    m = re.match(r'^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$', s)
    if m:
        try: return dt.date(int(m[3]), int(m[2]), int(m[1])).isoformat(), None
        except ValueError: return None, None
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', s)
    if m: return s[:10], None
    if re.fullmatch(r'\d+(\.0)?', s): return fecha(float(s))
    return None, None

def num(v):
    if not nz(v): return None
    if isinstance(v, (int, float)): return float(v)
    s = re.sub(r'[^\d,.-]', '', str(v)).replace('.', '').replace(',', '.')
    try: return float(s)
    except ValueError: return None

def anio(v):
    m = re.search(r'(19|20)\d\d', txt(v)); return int(m[0]) if m else None

def persona(v):
    s = util(v)
    if not s: return ''
    if ',' in s:
        a, b = [x.strip() for x in s.split(',', 1)]
        s = f'{b} {a}'.strip()
    return s if not s.isupper() else s.title()

# ---------- Catálogos ----------
def institucion(v):
    k = clave(v)
    if not k: return ''
    if 'AGENCIA NACIONAL' in k or k == 'ANID': return 'ANID'
    if k in ('CORFO', 'CORPORACION DE FOMENTO') or 'CORPORACION DE FOMENTO' in k: return 'CORFO'
    if k == 'UNAB': return 'UNAB'
    reg = {'VALPARAISO': 'Valparaíso', 'BIOBIO': 'Biobío', 'ATACAMA': 'Atacama', 'NUBLE': 'Ñuble', 'MAGALLANES': 'Magallanes',
           'OHIGGINS': "O'Higgins", 'TARAPACA': 'Tarapacá', 'AYSEN': 'Aysén', 'COQUIMBO': 'Coquimbo', 'METROPOLITANA': 'Metropolitana',
           'LOS LAGOS': 'Los Lagos', 'LOS RIOS': 'Los Ríos', 'ANTOFAGASTA': 'Antofagasta', 'ARAUCANIA': 'Araucanía', 'MAULE': 'Maule', 'ARICA': 'Arica y Parinacota'}
    if k.startswith('GORE') or k.startswith('GOBIERNO REGIONAL') or k in reg:
        for r, n in reg.items():
            if r in k: return f'GORE {n}'
    return txt(v).title() if txt(v).isupper() else txt(v)

ANID_INSTR = [  # (clave contiene, instrumento, prefijo id, nombre)
    ('FONDEF IDEA TEMATICO ADULTO MAYOR', 'IDeA I+D', 'idea-i-d-tematico-adulto-mayor', 'IDeA I+D Temático Adulto Mayor'),
    ('FONDEF IDEA', 'IDeA I+D', 'idea-i-d', 'IDeA I+D'),
    ('FONDEF INVESTIGACION TECNOLOGICA', 'IT', 'investigacion-tecnologica', 'Investigación Tecnológica'),
    ('FONDEF TECNOLOGIAS AVANZADA', 'TA', 'tecnologias-avanzadas', 'Tecnologías Avanzadas'),
]
def concurso(v):
    """Devuelve (clave_normalizada, nombre_legible, instrumento, prefijo_id)."""
    k = clave(v)
    if k in ('', 'SIN INFORMACION', 'NO APLICA'): return ('SIN INFORMACION', 'Concurso sin información', 'Otros', 'concurso-sin-informacion')
    if k == 'FONIS': return (k, 'FONIS', 'FONIS', 'fonis')
    for frag, ins, pre, nom in ANID_INSTR:
        if k.startswith(frag): return (frag, nom, ins, pre)
    if 'FICR' in k or 'COMPETITIVIDAD REGIONAL' in k: return ('FICR', 'FIC-R', 'Otros', 'fic-r')
    if k in ('DESAFIOS PUBLICOS',): return (k, 'Desafíos Públicos', 'Otros', 'desafios-publicos')
    if k == 'PDC': return ('PDC', 'PDC', 'Otros', 'pdc')
    nombre = txt(v)
    if nombre.isupper(): nombre = nombre.capitalize()
    nombre = re.sub(r'\s*-\s*', ' – ', nombre)
    return (k, nombre, 'Otros', slug(k)[:40])

ROL = lambda v: (lambda k: 'Beneficiaria principal' if k in ('BENEFICIARIA PRINCIPAL', 'PRINCIPAL')
                 else 'Colaboradora' if k in ('COLABORADORA', 'TUTOR')
                 else 'Beneficiaria asociada' if ('SECUNDARI' in k or k in ('COEJECUTOR', 'ASOCIADA'))
                 else 'Sin información')(clave(v))

def region(sede):
    k = clave(sede)
    if not k: return ''
    if 'VINA' in k or 'VALPARAISO' in k: return 'Valparaíso'
    if 'CONCEPCION' in k or 'TALCAHUANO' in k or 'BIOBIO' in k: return 'Biobío'
    if any(x in k for x in ('REPUBLICA', 'CASONA', 'ANTONIO VARAS', 'SANTIAGO', 'BELLAVISTA', 'LOS LEONES', 'FERNANDEZ CONCHA', 'MIRAFLORES')): return 'Metropolitana'
    return ''

# ---------- Lectura ----------
P = pd.read_excel(FUENTE, 'Postulados', dtype=object)
A = pd.read_excel(FUENTE, 'Adjudicados', dtype=object)
P['fila'] = P.index + 2
A['fila'] = A.index + 2
A = A.iloc[1:]  # fila de nombres técnicos
P['tipo'] = P['SINE / SPR'].map(up); A['tipo'] = A['SINE / SPR'].map(up)
# ---------- Ajustes explícitos por fila ----------
ESTADOS = ['En preparación', 'En evaluación', 'No enviada', 'No adjudicado', 'Lista de espera', 'Adjudicado']
AJ = collections.defaultdict(dict)
ajustes_log = []
if ARGS.ajustes:
    import csv
    filas_ok = set(P['fila'])
    with open(ARGS.ajustes, encoding='utf-8-sig') as f:
        for n_, r in enumerate(csv.DictReader(f), start=2):
            fila_, acc, val, mot = txt(r.get('fila')), txt(r.get('accion')).lower(), txt(r.get('valor')), txt(r.get('motivo'))
            error = None
            if not fila_.isdigit() or int(fila_) not in filas_ok: error = f"fila «{fila_}» no existe en Postulados"
            elif acc == 'incluir' and up(val) not in ('SPR', 'PDC'): error = 'incluir requiere valor SPR o PDC'
            elif acc == 'estado' and val not in ESTADOS: error = f"estado «{val}» no es un estado de la herramienta"
            elif acc == 'cierre' and not re.fullmatch(r'\d{4}-\d{2}-\d{2}', val): error = 'cierre requiere fecha AAAA-MM-DD'
            elif acc not in ('excluir', 'incluir', 'estado', 'cierre'): error = f"acción «{acc}» no reconocida"
            if error: sys.exit(f"Ajustes, línea {n_}: {error}.")
            AJ[int(fila_)][acc] = up(val) if acc == 'incluir' else val
            ajustes_log.append(dict(fila=int(fila_), accion=acc, valor=val, motivo=mot))
for fila_, a_ in AJ.items():
    if 'incluir' in a_: P.loc[P.fila == fila_, 'tipo'] = 'NO APLICA' if a_['incluir'] == 'PDC' else 'SPR'
excluidas = collections.Counter(P.loc[~P.tipo.isin(['SPR', 'NO APLICA']), 'tipo'].replace('', '(vacío)'))
P = P[P.tipo.isin(['SPR', 'NO APLICA'])].copy()
excl_ajuste = P[P.fila.map(lambda f: 'excluir' in AJ.get(f, {}))].copy()
if len(excl_ajuste): excluidas['excluida por ajuste'] = len(excl_ajuste)
P = P[~P.fila.isin(excl_ajuste.fila)].copy()
A = A[A.tipo.isin(['SPR', 'NO APLICA'])].copy()

PLACE = {'SIN INFORMACION', 'NO APLICA', 'S I', ''}
# Gestoras DITT: la planilla trae siglas; el listado da el nombre. Las siglas sin nombre se informan.
GESTORAS = {}
if ARGS.gestoras:
    import csv
    with open(ARGS.gestoras, encoding='utf-8-sig') as f:
        GESTORAS = {clave(r.get('sigla')): txt(r.get('nombre')) for r in csv.DictReader(f) if clave(r.get('sigla')) and txt(r.get('nombre'))}
gestoras_sin_nombre = collections.Counter()
def tkey(v): return clave(v)

# ---------- Registro base por fila de Postulados ----------
regs = []
for _, r in P.iterrows():
    cod = util(r['Folio / Código Proyecto'])
    if 'XXX' in cod.upper(): cod = ''
    ap = anio(r['Año postulación'])
    ck = concurso(r['Nombre de concurso'])
    inst = institucion(r['Nombre Institución'])
    if ck[0] == 'PDC' and not inst: inst = 'UNAB'
    ini, _ = fecha(r['Fecha inicio'])
    ter, dias = fecha(r['Fecha término'])
    sus, _ = fecha(r['Fecha de suscripción del convenio'])
    regs.append(dict(
        fila=int(r.fila), origen='Postulados', tipo='PDC' if r.tipo == 'NO APLICA' else 'SPR',
        codigo=cod, ck=codkey(cod) if cod else '', titulo=txt(r['Título del Proyecto']) if tkey(r['Título del Proyecto']) not in PLACE else '', tk=tkey(r['Título del Proyecto']),
        anioPost=ap, anioAdj=anio(r['Año adjudicación']), concurso=ck, conc_txt=txt(r['Nombre de concurso']), inst=inst,
        estado_x=up(r['ESTADO']), adj_x=up(r['Adjudicación (Si / No)']),
        responsable=persona(r['Investigador encargado']), rol=ROL(r['Rol en el proyecto']), rol_x=txt(r['Rol en el proyecto']),
        sede=util(r['Sede']), facultad=util(r['Facultad']), centro=util(r['Centro/Instituto']), area=util(r['Área del Conocimiento']),
        ods=util(r['ODS']), otras=util(r['Otras instituciones participantes']), gestor=util(r['Gestor Tecnológico']),
        carpeta=util(r['CARPETA']), resol=util(r['Código RESOL']), sgl=util(r['Código SGL']), proceso=up(r['PROCESO']),
        naturaleza=txt(r['Fundamental / Aplicada / Fomento']).capitalize(), ejecutivo=util(r['Nombre ejecutivo UNAB']) if clave(r['Nombre ejecutivo UNAB']) != 'PENDIENTE' else '',
        inicio=ini or sus, termino=ter, dias=dias,
        subsidio=num(r['Total aporte institución (Subsidio que llega a UNAB) $']), total=num(r['TOTAL Proyecto']),
        pecUNAB=num(r['Aporte pecuniario UNAB al proyecto $']),
        publico=num(r['Aporte contraparte publica pecuniario al proyecto (incluido subsidio ANID a terceros) $']),
        filas=[int(r.fila)], notas=[], aj_estado=AJ.get(int(r.fila), {}).get('estado'), aj_cierre=AJ.get(int(r.fila), {}).get('cierre')))

# ---------- Fusión de duplicados dentro de Postulados ----------
fusiones = []
def fusionar(grupo, motivo):
    base = max(grupo, key=lambda g: (g['adj_x'] == 'SI', len([v for v in g.values() if v]), -g['fila']))
    for g in grupo:
        if g is base: continue
        dif = [k for k in ('anioPost', 'estado_x', 'adj_x', 'responsable', 'concurso') if g[k] != base[k]]
        for k, v in g.items():
            if k in ('filas', 'notas'): continue
            if not base.get(k) and v: base[k] = v
        base['filas'] += g['filas']; g['_borrar'] = True
        fusiones.append(dict(motivo=motivo, codigo=base['codigo'], titulo=base['titulo'][:120], filas=', '.join(map(str, sorted(base['filas']))),
                             diferencias=', '.join(dif) or 'ninguna', conserva=f"fila {base['fila']}"))
por = collections.defaultdict(list)
for g in regs:
    if g['ck']: por[g['ck']].append(g)
def sim(a, b): return difflib.SequenceMatcher(None, a, b).ratio()
codigo_repetido = []
codigo_listado = []
PREF = {'ID': 'FONDEF IDEA', 'IT': 'FONDEF INVESTIGACION TECNOLOGICA', 'TA': 'FONDEF TECNOLOGIAS AVANZADA', 'SA': 'FONIS'}
def calza(g):
    m = re.match(r'^(ID|IT|SA|TA)(\d\d)', g['codigo'].upper())
    if not m: return 0
    return (PREF[m[1]] == g['concurso'][0]) * 2 + (g['anioPost'] in (2000 + int(m[2]), 2000 + int(m[2]) - 1))
for k, L in por.items():
    if len(L) < 2: continue
    if all(sim(L[0]['tk'], x['tk']) >= 0.8 and x['anioPost'] == L[0]['anioPost'] for x in L[1:]):
        fusionar(L, 'Mismo código o folio'); continue
    L.sort(key=lambda x: -calza(x))
    for x in L[1:]:
        codigo_repetido.append(dict(motivo='Código repetido en proyectos distintos', codigo=x['codigo'], titulo=x['titulo'][:120],
            filas=f"{L[0]['fila']} (conserva el código), {x['fila']} (queda sin código)", diferencias='título distinto', conserva='ambos registros'))
        x['codigo'] = ''; x['ck'] = ''
fusiones += codigo_repetido

# ---------- Listado de códigos de la agencia (opcional) ----------
# Asigna el código a una fila sin código cuando hay una sola candidata: mismo concurso, año compatible con el
# código y mismo apellido. El identificador de la fila no cambia (sigue siendo el de la planilla), para que una
# base ya cargada la reconozca. Si el postulante del listado no coincide con el responsable, solo se informa.
listado = []
def apell(nm):
    # Apellidos: todas las palabras salvo la primera (nombre de pila), sin partículas cortas.
    w = clave(nm).split()
    return {x for x in (w[1:] if len(w) > 1 else w) if len(x) > 2 and x not in ('DEL', 'LOS', 'LAS')}
if ARGS.codigos:
    import csv
    with open(ARGS.codigos, encoding='utf-8-sig') as f:
        listado = [dict(codigo=txt(r.get('codigo')).upper(), responsable=txt(r.get('responsable')),
                        unab=txt(r.get('responsable_unab')), titulo=txt(r.get('titulo')))
                   for r in csv.DictReader(f) if txt(r.get('codigo'))]
    presentes = {g['ck']: g for g in regs if g['ck']}
    validados_cod = set()
    if CONSOL:
        with open(CONSOL, encoding='utf-8') as f:
            validados_cod = {codkey(q['codigo']) for q in json.load(f).get('proyectos', []) if q.get('codigo')}
    # Desfase habitual entre el año del código y el año de postulación, por concurso.
    des = collections.defaultdict(collections.Counter)
    for g in regs:
        mm = re.match(r'^(ID|IT|SA|TA)(\d\d)', g['codigo'].upper())
        if mm and g['anioPost']: des[g['concurso'][0]][2000 + int(mm[2]) - g['anioPost']] += 1
    for L in {x['codigo']: x for x in listado}.values():
        k = codkey(L['codigo']); g = presentes.get(k)
        nombres = apell(L['responsable']) | apell(L['unab'])
        if g:
            if not (nombres & apell(g['responsable'])):
                codigo_listado.append(dict(motivo='Director/a del listado distinto del responsable UNAB', codigo=L['codigo'], titulo=g['titulo'][:120],
                    filas=str(g['fila']), diferencias=f"listado «{L['responsable']}» / planilla «{g['responsable'] or 'sin dato'}»", conserva='código y responsable de la planilla'))
            if not (L['unab'] or L['titulo']): continue
            # Equivalencia explícita: une a esta fila las filas sin código del mismo proyecto (duplicados con otro título).
            m = re.match(r'^(ID|IT|SA|TA)(\d\d)', L['codigo']); tl = clave(L['titulo'])
            if not m: continue
            yy = 2000 + int(m[2]); conc = PREF[m[1]]
            anios = {yy - des[conc].most_common(1)[0][0]} if des[conc] else {yy, yy - 1}
            for c in [x for x in regs if x is not g and not x['ck'] and not x.get('_borrar') and x['concurso'][0] == conc and x['anioPost'] in anios
                      and ((tl and x['tk'] and sim(tl, x['tk']) >= 0.8) or (not tl and apell(L['unab']) & apell(x['responsable'])))]:
                for kk, vv in c.items():
                    if kk not in ('filas', 'notas', '_borrar') and not g.get(kk) and vv: g[kk] = vv
                g['filas'] += c['filas']; c['_borrar'] = True
                codigo_listado.append(dict(motivo='Fila unida por equivalencia del listado', codigo=L['codigo'], titulo=c['titulo'][:120],
                    filas=f"{g['fila']}, {c['fila']}", diferencias=f"«{c['titulo'][:60]}» es el mismo proyecto que «{g['titulo'][:60]}»", conserva=f"fila {g['fila']}"))
            continue
        # Si el código ya está en el conjunto validado, solo se asigna con una equivalencia explícita
        # (responsable_unab o título): sirve para unir una fila sin código con ese registro.
        if k in validados_cod and not (L['unab'] or L['titulo']): continue
        m = re.match(r'^(ID|IT|SA|TA)(\d\d)', L['codigo'])
        if not m: continue
        yy = 2000 + int(m[2]); conc = PREF[m[1]]
        anios = {yy - des[conc].most_common(1)[0][0]} if des[conc] else {yy, yy - 1}
        tl = clave(L['titulo'])
        cand = [g for g in regs if not g['ck'] and g['concurso'][0] == conc and g['anioPost'] in anios
                and ((tl and g['tk'] and sim(tl, g['tk']) >= 0.8) or (not tl and nombres & apell(g['responsable'])))]
        if len(cand) == 1:
            g = cand[0]; g['codigo'] = L['codigo']; g['ck'] = k; g['codigo_listado'] = True
            codigo_listado.append(dict(motivo='Código asignado desde el listado de la agencia', codigo=L['codigo'], titulo=g['titulo'][:120], filas=str(g['fila']),
                diferencias=f"listado «{L['responsable']}{' / UNAB: ' + L['unab'] if L['unab'] else ''}» / planilla «{g['responsable']}»", conserva='fila de la planilla con el código del listado'))
        else:
            codigo_listado.append(dict(motivo='Código del listado sin fila asignable', codigo=L['codigo'], titulo='', filas=', '.join(str(g['fila']) for g in cand),
                diferencias=f"listado «{L['responsable']}»; {len(cand)} candidatas", conserva='sin cambios'))
fusiones += codigo_listado
regs = [g for g in regs if not g.get('_borrar')]
por = collections.defaultdict(list)
for g in regs:
    if g['tk'] not in PLACE and len(g['tk']) > 15 and not g['ck']:
        por[(g['tk'], g['anioPost'], g['concurso'][0], g['inst'])].append(g)
for k, L in por.items():
    if len(L) > 1: fusionar(L, 'Mismo título, año, concurso e institución, sin código')
regs = [g for g in regs if not g.get('_borrar')]

# ---------- Cruce con hoja Adjudicados ----------
conflictos = []
idx_cod = {g['ck']: g for g in regs if g['ck']}
idx_tit = collections.defaultdict(list)
for g in regs:
    if g['tk'] not in PLACE: idx_tit[g['tk']].append(g)
adj_sin_par = []
for _, a in A.iterrows():
    cod = util(a['Folio/Código Proyecto']); ck = codkey(cod) if cod else ''
    tk = tkey(a['Título del Proyecto']); ap = anio(a['Año postulación'])
    g = idx_cod.get(ck) if ck else None
    if g is None and tk not in PLACE:
        c = idx_tit.get(tk, [])
        c2 = [x for x in c if x['anioPost'] == ap] or c
        if len(c2) == 1: g = c2[0]
        elif len(c2) > 1:
            c3 = [x for x in c2 if x['adj_x'] == 'SI'] or c2
            g = c3[0]
    if g is None:
        adj_sin_par.append(dict(fila=int(a.fila), codigo=cod, titulo=txt(a['Título del Proyecto'])[:120])); continue
    g['filaAdj'] = int(a.fila)
    g['vigente_x'] = up(a['Vigente (SI/NO)'])
    g['montoRep'] = num(a['MONTO Adjudicado Reporte'])
    g['subsidioAdj'] = num(a['Total aporte institución $'])
    g['publicoAdj'] = num(a['Aporte contraparte publica pecuniario $'])
    g['obsAdj'] = txt(a['Observaciones'])
    if cod and not g['codigo']: g['codigo'] = cod; g['ck'] = ck
    for campo, col in (('inicio', 'Fecha inicio'), ('termino', 'Fecha término')):
        v, d = fecha(a[col])
        if v and not g.get(campo): g[campo] = v
        if d and not g.get('dias'): g['dias'] = d
    if g['adj_x'] != 'SI':
        conflictos.append(dict(tipo='Postulados vs Adjudicados', codigo=g['codigo'], titulo=g['titulo'][:120],
            detalle=f"Postulados (fila {g['fila']}): estado «{g['estado_x']}», adjudicación «{g['adj_x'] or 'vacía'}»; figura en Adjudicados (fila {a.fila}, vigente «{g['vigente_x']}»).",
            decision='Adjudicado: prevalece la hoja Adjudicados.'))

# ---------- Estado y fase ----------
PEND = re.compile(r'^(PENDIENTE|PENIDENTE)')
def resolver(g):
    e, a = g['estado_x'], g['adj_x']
    if g.get('filaAdj') or a == 'SI':
        if a == 'SI' and e in ('NO ADJUDICADO',) and not g.get('filaAdj'):
            conflictos.append(dict(tipo='Estado contradictorio', codigo=g['codigo'], titulo=g['titulo'][:120],
                detalle=f"Fila {g['fila']}: estado «{e}» con adjudicación «SI»; no figura en Adjudicados.", decision='No adjudicado: el estado es más específico y no hay respaldo en Adjudicados.'))
            return 'No adjudicado'
        if a == 'SI' and e == 'POSTULADO':
            conflictos.append(dict(tipo='Estado contradictorio', codigo=g['codigo'], titulo=g['titulo'][:120],
                detalle=f"Fila {g['fila']}: estado «POSTULADO» con adjudicación «SI».", decision='Adjudicado.'))
        return 'Adjudicado'
    if e == 'NO POSTULADO': return 'No enviada'
    if e in ('NO ADJUDICADO', 'SUSPENDIDO', 'FUERA DE BASES'): return 'No adjudicado'
    if a in ('NO', 'NO ADJUDICADO'): return 'No adjudicado'
    if e == 'PENDIENTE': return 'En preparación'
    if e == 'POSTULADO' and (PEND.match(a) or a == ''): return 'En evaluación'
    if e == 'REGISTRO':
        conflictos.append(dict(tipo='Sin resultado', codigo=g['codigo'], titulo=g['titulo'][:120],
            detalle=f"Fila {g['fila']}: registro histórico sin adjudicación informada.", decision='No adjudicado (supuesto).'))
        return 'No adjudicado'
    conflictos.append(dict(tipo='Estado no reconocido', codigo=g['codigo'], titulo=g['titulo'][:120],
        detalle=f"Fila {g['fila']}: estado «{e}», adjudicación «{a}».", decision='En evaluación (supuesto).'))
    return 'En evaluación'

def fase(g):
    e, v = g['estado_x'], g.get('vigente_x', '')
    ter = g.get('termino')
    if e in ('EN FORMALIZACION', 'ADJUDICADO', 'APROBADA CON OBSERVACIONES'):
        return 'Por iniciar' if not (g.get('inicio') and g['inicio'] <= HOY) else 'Vigente'
    if v == 'NO': return 'Cerrado'
    if v == 'SI' or e == 'EN EJECUCION': return 'Vigente'
    if e == 'SUSPENDIDO': return 'Situación especial'
    if ter: return 'Cerrado' if ter < HOY else 'Vigente'
    if g['anioPost'] and g['anioPost'] <= HOYD.year - 5: return 'Cerrado'
    return 'Sin información'

def meses(a, b):
    if not (a and b): return None
    da, db = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    m = round((db - da).days / 30.44)
    return m if 0 < m < 240 else None

# ---------- Convocatorias ----------
VACIO = {c: [] for c in ('convocatorias', 'proyectos', 'tareas', 'obligaciones', 'alertas', 'riesgos', 'bitacora', 'sesiones')}
D = json.load(open(CONSOL, encoding='utf-8')) if CONSOL else dict(VACIO)
for c in VACIO: D.setdefault(c, [])
ORIG = {c: {r['id']: json.dumps(r, sort_keys=True, ensure_ascii=False) for r in D[c]} for c in VACIO}
BASE = dict(proyectos=len(D['proyectos']), convocatorias=len(D['convocatorias']), tareas=len(D['tareas']))
convs = {c['id']: c for c in D['convocatorias']}
nuevas_conv = {}
# Desfase entre el año del código ANID y el año de postulación, por concurso (moda de las filas con código).
desfase = collections.defaultdict(collections.Counter)
for g in regs:
    m = re.match(r'^(ID|IT|SA|TA)(\d\d)', g['codigo'].upper())
    if m and g['anioPost']: desfase[g['concurso'][0]][2000 + int(m[2]) - g['anioPost']] += 1
def anio_conv(g):
    m = re.match(r'^(ID|IT|SA|TA)(\d\d)', g['codigo'].upper())
    if m and g['concurso'][2] != 'Otros': return 2000 + int(m[2]), 'código'
    if g['concurso'][2] != 'Otros' and desfase[g['concurso'][0]] and g['anioPost']:
        return g['anioPost'] + desfase[g['concurso'][0]].most_common(1)[0][0], 'desfase'
    return g['anioPost'], 'postulación'
def conv_de(g):
    k, nom, ins, pre = g['concurso']
    y, base = anio_conv(g)
    yy = y or 0
    regional = pre in ('fic-r',) or g['inst'].startswith('GORE')
    cid = f"{pre}-{slug(g['inst'])}-{yy}" if regional and g['inst'] else f"{pre}-{yy}" if yy else pre
    cid = re.sub(r'[^A-Za-z0-9_-]', '', cid)[:60]
    if cid not in convs and cid not in nuevas_conv:
        nombre = f"{nom} {yy}".strip() if yy else nom
        if regional and g['inst']: nombre += f" · {g['inst']}"
        agencia = g['inst'] or ('ANID' if ins != 'Otros' else '')
        nota = 'Creada en la carga masiva desde la planilla de proyectos.'
        if base == 'postulación' and ins == 'Otros' and yy: nota += ' El año corresponde al año de postulación.'
        if base == 'desfase': nota += ' Año inferido del desfase habitual entre el año de postulación y el código del concurso.'
        nuevas_conv[cid] = dict(id=cid, nombre=nombre[:300], instrumento=ins, agencia=agencia, nota=nota)
    return cid

# ---------- Proyectos ----------
cons = D['proyectos']
cons_cod = {codkey(p['codigo']): p for p in cons if p.get('codigo')}
# Postulante del listado frente al responsable de los registros validados que no están en la planilla con ese código.
en_planilla = {g['ck'] for g in regs if g['ck'] and not g.get('codigo_listado')}
for L in {x['codigo']: x for x in listado}.values():
    q = cons_cod.get(codkey(L['codigo']))
    if q and codkey(L['codigo']) not in en_planilla and q.get('responsable') and not ((apell(L['responsable']) | apell(L['unab'])) & apell(q['responsable'])):
        fusiones.append(dict(motivo='Director/a del listado distinto del responsable UNAB', codigo=L['codigo'], titulo=q['titulo'][:120], filas='',
            diferencias=f"listado «{L['responsable']}» / conjunto validado «{q['responsable']}»", conserva='código y responsable validados'))
cons_tit = collections.defaultdict(list)
for p in cons: cons_tit[tkey(p['titulo'])].append(p)
validados = {q['id']: q for q in cons}
usados = set()  # identificadores ya asignados a filas de esta planilla
nuevos, coinc = [], []
def nuevo_id(g):
    """Identificador estable: el código, o un resumen de título, año, concurso, institución y responsable.
    No depende del conjunto validado, para que una nueva corrida reconozca lo que ya se importó."""
    if g['codigo'] and not g.get('codigo_listado') and re.fullmatch(r'[A-Za-z0-9_-]{1,60}', g['codigo']) and g['codigo'] not in usados and g['codigo'] not in otros_codigos(g):
        usados.add(g['codigo']); return g['codigo']
    h = hashlib.sha1(f"{g['tk']}|{g['anioPost']}|{g['concurso'][0]}|{g['inst']}|{g['responsable']}".encode()).hexdigest()[:10]
    i = f"pl-{h}"; n = 2
    while i in usados: i = f"pl-{h}-{n}"; n += 1
    usados.add(i); return i
def otros_codigos(g):
    # Un id validado igual al código pero de otro proyecto (código reutilizado) no debe capturar la fila.
    q = validados.get(g['codigo'])
    return {g['codigo']} if q and q.get('codigo') and codkey(q['codigo']) != g['ck'] else set()

def obs_de(g):
    partes = [f"Origen: planilla de proyectos, hoja Postulados fila{'s' if len(g['filas'])>1 else ''} {', '.join(map(str, sorted(g['filas'])))}"
              + (f"; hoja Adjudicados fila {g['filaAdj']}" if g.get('filaAdj') else '') + '.']
    estado_o = f"Estado en planilla: {g['estado_x'].capitalize()}" + (f"; adjudicación: {g['adj_x'].capitalize()}" if g['adj_x'] else '') + '.'
    partes.append(estado_o)
    det = [('Tipo', 'PDC' if g['tipo'] == 'PDC' else None), ('Concurso según planilla', g['conc_txt'] if clave(g['conc_txt']) != clave(g['concurso'][1]) else None),
           ('Agencia', g['inst']), ('Naturaleza', g['naturaleza']), ('Proceso', g['proceso'].capitalize() if g['proceso'] else None),
           ('Gestor/a DITT', g['gestor']), ('Facultad', g['facultad']), ('Centro o instituto', g['centro']), ('Sede', g['sede']),
           ('Área del conocimiento', g['area']), ('ODS', g['ods']), ('Carpeta', g['carpeta']), ('Código RESOL', g['resol']), ('Código SGL', g['sgl']),
           ('Ejecutivo/a UNAB', g['ejecutivo']), ('Inicio', g.get('inicio')), ('Plazo informado en días', g.get('dias')),
           ('Subsidio que llega a UNAB ($)', f"{int(g['subsidio']):,}".replace(',', '.') if g.get('subsidio') else None),
           ('Costo total del proyecto ($)', f"{int(g['total']):,}".replace(',', '.') if g.get('total') else None),
           ('Otras instituciones participantes', g['otras'] if clave(g['otras']) not in ('SI', 'NO') else ('Sí' if clave(g['otras']) == 'SI' else 'No') if g['otras'] else None),
           ('Observación en Adjudicados', g.get('obsAdj'))]
    partes += [f"{k}: {v}." for k, v in det if v]
    return ' '.join(partes)[:4000]

def motivo_ajuste(fila, acc):
    return next((a['motivo'] for a in ajustes_log if a['fila'] == fila and a['accion'] == acc), '') or 'ajuste explícito'
TITULO_PROV = re.compile(r'^\(?\s*(T[IÍií]TULO NO (REGISTRADO|INFORMADO)|SIN T[IÍií]TULO)', re.I)
def a_modelo(g):
    est = g['est_planilla'] = resolver(g)
    if g.get('aj_estado') and g['aj_estado'] != est: est = g['aj_estado']
    p = dict(id=nuevo_id(g), conv=conv_de(g), titulo=g['titulo'] or f"Sin título (planilla, fila {g['fila']})", rol=g['rol'], estado=est)
    if est != g['est_planilla']:
        conflictos.append(dict(tipo='Ajuste explícito', codigo=g['codigo'] or p['id'], titulo=p['titulo'][:120],
            detalle=f"Fila {g['fila']}: la planilla da «{g['est_planilla']}».", decision=f"{est}: {motivo_ajuste(g['fila'], 'estado')}"))
    if g['codigo']: p['codigo'] = g['codigo']
    if g['responsable']: p['responsable'] = g['responsable']
    sg = clave(g['gestor'])
    if sg and sg != 'PENDIENTE' and ARGS.gestoras:
        if GESTORAS.get(sg): p['gestora'] = GESTORAS[sg]
        else: gestoras_sin_nombre[sg] += 1
    ent = ['Universidad Andrés Bello'] if g['rol'] != 'Sin información' else []
    p['entidades'] = '; '.join(ent) if ent else None
    reg = region(g['sede'])
    if reg: p['region'] = reg
    if g['inst']: p['fuente'] = g['inst']
    if est == 'Adjudicado':
        if g.get('subsidioAdj') is not None: monto = (g['subsidioAdj'] or 0) + (g.get('publicoAdj') or 0)
        else: monto = (g.get('subsidio') or 0) + (g.get('publico') or 0)
        if not monto and g['tipo'] == 'PDC': monto = g.get('pecUNAB') or g.get('total') or 0
        if monto and monto > 0: p['monto'] = round(monto)
        p['fase'] = fase(g)
        if g.get('termino'): p['termino'] = g['termino']
        d = meses(g.get('inicio'), g.get('termino')) or (round(g['dias'] / 30.44) if g.get('dias') else None)
        if d: p['dur'] = d
    p['obs'] = obs_de(g)
    return {k: v for k, v in p.items() if v not in (None, '')}

RELLENABLES = ['responsable', 'gestora', 'region', 'fuente', 'monto', 'fase', 'termino', 'dur', 'codigo']
def compacto(t): return re.sub(r'[^A-Z0-9]', '', sinac(up(t)))
def apellido(n): return {w for w in clave(n).split() if len(w) > 3}
def anio_id(c): m = re.search(r'(\d{4})', c); return m[1] if m else ''
def conv_compatible(a, b):
    if a == b: return True
    ia = (convs.get(a) or nuevas_conv.get(a) or {}).get('instrumento'); ib = (convs.get(b) or nuevas_conv.get(b) or {}).get('instrumento')
    return anio_id(a) == anio_id(b) and 'Otros' in (ia, ib)
tomados = {}
pend = []
for g in regs:
    p = a_modelo(g)
    m, via = (validados[p['id']], 'identificador') if p['id'] in validados and p['id'] not in tomados else (None, '')
    if m is None and g['ck']: m, via = cons_cod.get(g['ck']), 'código'
    if m is None and g['titulo']:
        tc = compacto(g['titulo']); mejor = None
        for q in cons:
            if q['id'] in tomados or not conv_compatible(p['conv'], q['conv']): continue
            otro_cod = bool(q.get('codigo') and g['ck'] and codkey(q['codigo']) != g['ck'])
            qc = compacto(q['titulo'])
            r = 0.95 if (len(qc) >= 25 and tc.startswith(qc)) or (len(tc) >= 25 and qc.startswith(tc)) else difflib.SequenceMatcher(None, tc, qc).ratio()
            mismo = bool(apellido(g['responsable']) & apellido(q.get('responsable', '')))
            if otro_cod and not (p['conv'] == q['conv'] and r >= 0.7): continue
            if r >= 0.9 or (p['conv'] == q['conv'] and (r >= 0.7 or (mismo and r >= 0.45))):
                if not mejor or r > mejor[0]: mejor = (r, q, 'título' if r >= 0.9 else f"{'responsable y ' if mismo else ''}título parecido ({r:.2f})")
        if not mejor:
            cand = [q for q in cons if q['id'] not in tomados and q['conv'] == p['conv'] and apellido(g['responsable']) & apellido(q.get('responsable', ''))]
            if len(cand) == 1: mejor = (0, cand[0], 'mismo responsable y convocatoria; título distinto')
        if mejor: m, via = mejor[1], mejor[2]
    if m is not None and m['id'] in tomados:
        fusiones.append(dict(motivo='Dos filas corresponden al mismo registro del consolidado', codigo=m.get('codigo', m['id']), titulo=m['titulo'][:120],
            filas=', '.join(map(str, sorted(g['filas'] + tomados[m['id']]))), diferencias='—', conserva='registro del consolidado'))
        tomados[m['id']] += g['filas']; continue
    if m is None:
        pend.append((g, p)); continue
    tomados[m['id']] = list(g['filas'])
    rell, conf = [], []
    for k in RELLENABLES:
        if k in p and (m.get(k) in (None, '', 'Sin información', 'Sin dato')) and p[k] not in ('Sin información', 'Sin dato'):
            if k in ('monto', 'fase', 'termino', 'dur') and m['estado'] != 'Adjudicado': continue
            m[k] = p[k]; rell.append(f"{k} = {p[k]}")
    if TITULO_PROV.match(m.get('titulo') or '') and g['titulo']:
        rell.append(f"titulo = {g['titulo'][:80]}"); m['titulo'] = g['titulo']
    if g.get('aj_estado') and m['estado'] == g['est_planilla'] and m['estado'] != g['aj_estado']:
        rell.append(f"estado = {g['aj_estado']} (ajuste)"); m['estado'] = g['aj_estado']
    g['conv_final'] = m['conv']
    if p.get('codigo') and m.get('codigo') and codkey(p['codigo']) != codkey(m['codigo']):
        conf.append(f"código: consolidado «{m['codigo']}» / planilla «{p['codigo']}»")
    if p['estado'] != m['estado']:
        conf.append(f"estado: consolidado «{m['estado']}» / planilla «{p['estado']}»")
    if 'monto' in p and m.get('monto') and f"monto = {p['monto']}" not in rell and abs(p['monto'] - m['monto']) > 0.05 * m['monto']:
        conf.append(f"monto: consolidado «{m['monto']:,}» / planilla «{p['monto']:,}»".replace(',', '.'))
    if 'termino' in p and m.get('termino') and m['termino'] != p['termino'] and f"termino = {p['termino']}" not in rell:
        conf.append(f"termino: consolidado «{m['termino']}» / planilla «{p['termino']}»")
    if 'responsable' in p and m.get('responsable') and not (apellido(p['responsable']) & apellido(m['responsable'])):
        conf.append(f"responsable: consolidado «{m['responsable']}» / planilla «{p['responsable']}»")
    if compacto(m['titulo']) != compacto(p['titulo']) and via not in ('código', 'identificador'):
        conf.append(f"título en planilla: «{p['titulo'][:160]}»")
    if p['conv'] != m['conv']:
        conf.append(f"convocatoria según planilla: «{(convs.get(p['conv']) or nuevas_conv.get(p['conv']))['nombre']}»")
    nota = f"Planilla de proyectos: Postulados fila{'s' if len(g['filas'])>1 else ''} {', '.join(map(str, sorted(g['filas'])))}" + (f", Adjudicados fila {g['filaAdj']}" if g.get('filaAdj') else '') + '.'
    if 'planilla de proyectos' not in (m.get('obs') or '').lower():
        m['obs'] = ((m.get('obs') or '') + (' ' if m.get('obs') else '') + nota)[:4000]
    coinc.append(dict(id=m['id'], via=via, filas=', '.join(map(str, sorted(g['filas']))), estado=m['estado'],
                      completado='; '.join(rell) or '—', diferencias='; '.join(conf) or '—'))
    for c in conf:
        conflictos.append(dict(tipo='Consolidado vs planilla', codigo=m.get('codigo', m['id']), titulo=m['titulo'][:120], detalle=c, decision='Prevalece el consolidado validado.'))

# Convocatorias con fallo en el consolidado: una postulación nueva no puede seguir «En evaluación».
con_fallo = {c for c in convs if any(q['conv'] == c for q in cons) and all(q['estado'] not in ('En evaluación', 'En preparación') for q in cons if q['conv'] == c)}
for g, p in pend:
    g['conv_final'] = p['conv']
    if p['conv'] in con_fallo and p['estado'] in ('En evaluación', 'En preparación') and not g.get('aj_estado'):
        conflictos.append(dict(tipo='Resultado inferido', codigo=p.get('codigo', p['id']), titulo=p['titulo'][:120],
            detalle=f"Fila {g['fila']}: planilla «{g['estado_x']}»; la convocatoria {p['conv']} ya tiene fallo en el consolidado y el proyecto no figura entre sus adjudicados ni en lista de espera.",
            decision='No adjudicado (verificar).'))
        p['estado'] = 'No adjudicado'
        p['obs'] = ('Resultado inferido en la carga masiva: la convocatoria ya tiene fallo y el proyecto no figura entre adjudicados ni en lista de espera; verificar. ' + p['obs'])[:4000]
    usados.add(p['id']); nuevos.append((g, p))
# Repostulaciones: mismo título en años distintos → antecedente
grupos = collections.defaultdict(list)
for g, p in nuevos:
    if g['tk'] not in PLACE and len(g['tk']) > 25: grupos[g['tk']].append((g['anioPost'] or 0, p))
for p in cons:
    tk = tkey(p['titulo'])
    if tk in grupos:
        y = int(re.search(r'(\d{4})', p['conv']).group(1)) if re.search(r'(\d{4})', p['conv']) else 0
        grupos[tk].append((y, p))
rep = 0
for tk, L in grupos.items():
    L.sort(key=lambda x: x[0])
    for (y0, p0), (y1, p1) in zip(L, L[1:]):
        if y1 > y0 and not p1.get('antecedente') and p1['id'] != p0['id']:
            p1['antecedente'] = p0['id']; rep += 1
# La postulación anterior de una repostulación queda con «Sí postuló» si no tiene el dato.
todos = {p['id']: p for p in cons + [p for _, p in nuevos]}
for p1 in todos.values():
    p0 = todos.get(p1.get('antecedente'))
    if p0 and p0['estado'] in ('No adjudicado', 'Lista de espera') and p0.get('repostulacion') in (None, '', 'Por confirmar'):
        p0['repostulacion'] = 'Sí postuló'

# Fechas de cierre por ajuste: solo completan una convocatoria sin fecha.
for g in regs:
    if not g.get('aj_cierre') or not g.get('conv_final'): continue
    c = convs.get(g['conv_final']) or nuevas_conv.get(g['conv_final'])
    if not c.get('cierre'):
        c['cierre'] = g['aj_cierre']
        conflictos.append(dict(tipo='Ajuste explícito', codigo=c['id'], titulo=c['nombre'][:120], detalle=f"Fila {g['fila']}: convocatoria sin fecha de cierre.",
                               decision=f"Cierre {g['aj_cierre']}: {motivo_ajuste(g['fila'], 'cierre')}"))
    elif c['cierre'] != g['aj_cierre']:
        conflictos.append(dict(tipo='Consolidado vs planilla', codigo=c['id'], titulo=c['nombre'][:120], detalle=f"cierre: conjunto validado «{c['cierre']}» / ajuste «{g['aj_cierre']}»",
                               decision='Prevalece el conjunto validado.'))
# Filas excluidas por ajuste que ya están en el conjunto validado: la importación no borra, se informan.
for _, r in excl_ajuste.iterrows():
    h = hashlib.sha1(f"{tkey(r['Título del Proyecto'])}|{anio(r['Año postulación'])}|{concurso(r['Nombre de concurso'])[0]}|{institucion(r['Nombre Institución'])}|{persona(r['Investigador encargado'])}".encode()).hexdigest()[:10]
    cod = util(r['Folio / Código Proyecto'])
    for i in (f"pl-{h}", cod):
        if i and i in validados and i not in tomados:
            conflictos.append(dict(tipo='Eliminar a mano', codigo=i, titulo=validados[i]['titulo'][:120],
                detalle=f"Fila {int(r.fila)} excluida por ajuste ({motivo_ajuste(int(r.fila), 'excluir')}); el registro ya está en la base y la importación no borra.",
                decision='Eliminarlo en la herramienta.'))
usadas = {p['conv'] for _, p in nuevos}
nuevas_conv = {k: v for k, v in nuevas_conv.items() if k in usadas}
D['convocatorias'] += list(nuevas_conv.values())
D['proyectos'] += [p for _, p in nuevos]
# Archivo a importar: solo registros nuevos o con cambios respecto del conjunto validado, más los que estos
# referencian (convocatoria y postulación anterior), porque la importación valida el archivo por sí solo.
idx = {c: {r['id']: r for r in D[c]} for c in VACIO}
cambia = {c: {r['id'] for r in D[c] if ORIG[c].get(r['id']) != json.dumps(r, sort_keys=True, ensure_ascii=False)} for c in VACIO}
incl = {c: set(cambia[c]) for c in VACIO}
pila = [('proyectos', i) for i in incl['proyectos']]
while pila:
    c, i = pila.pop(); r = idx[c][i]
    for k, col in (('conv', 'convocatorias'), ('antecedente', 'proyectos')):
        j = r.get(k) if c == 'proyectos' else None
        if j and j in idx[col] and j not in incl[col]:
            incl[col].add(j)
            if col == 'proyectos': pila.append((col, j))
DELTA = {c: [r for r in D[c] if r['id'] in incl[c]] for c in VACIO}
json.dump(DELTA, open(os.path.join(SAL, 'carga-masiva-importar.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(D, open(os.path.join(SAL, 'conjunto-completo.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
ARCH = dict(cambios=sum(len(v) for v in cambia.values()), referencias=sum(len(incl[c]) - len(cambia[c]) for c in VACIO),
            nuevos_registros=sum(1 for c in VACIO for i in cambia[c] if i not in ORIG[c]))
sin_par = [dict(id=q['id'], estado=q['estado'], titulo=q['titulo'][:150]) for q in cons if q['id'] not in tomados]
json.dump(dict(gestoras_sin_nombre=dict(gestoras_sin_nombre), ajustes=ajustes_log, fusiones=fusiones, conflictos=conflictos, coinc=coinc, sin_par=sin_par, adj_sin_par=adj_sin_par, excluidas=dict(excluidas),
               nuevos=[dict(id=p['id'], filas=', '.join(map(str, sorted(g['filas']))), conv=p['conv'], estado=p['estado'], rol=p['rol'],
                            fase=p.get('fase', ''), monto=p.get('monto', ''), codigo=p.get('codigo', ''), titulo=p['titulo'][:150], tipo=g['tipo'],
                            estado_x=g['estado_x'], adj_x=g['adj_x'], adjudicados=g.get('filaAdj', '')) for g, p in nuevos],
               convs=list(nuevas_conv.values()), repost=rep, base=BASE, hoy=HOY, archivo=ARCH,
               n=dict(filas_post=len(P), filas_adj=len(A), registros=len(regs), nuevos=len(nuevos), coinc=len(coinc), convs=len(nuevas_conv))),
          open(os.path.join(SAL, 'conciliacion.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=str)
print(json.dumps(dict(filas_post=len(P), filas_adj=len(A), registros=len(regs), nuevos=len(nuevos), coinc=len(coinc), convs=len(nuevas_conv),
                      fusiones=len(fusiones), conflictos=collections.Counter(c['tipo'] for c in conflictos), adj_sin_par=len(adj_sin_par), repost=rep,
                      estados=collections.Counter(p['estado'] for _, p in nuevos), excluidas=excluidas), ensure_ascii=False, default=str))

# Validación con las mismas reglas de la herramienta (src/reglas.js).
# El conjunto completo da los avisos de calidad; el archivo a importar debe validar por sí solo.
for nombre, destino in (('conjunto-completo.json', 'validacion.txt'), ('carga-masiva-importar.json', 'validacion-importar.txt')):
    v = subprocess.run(['node', os.path.join(RAIZ, 'scripts', 'validate.mjs'), os.path.join(SAL, nombre), HOY], capture_output=True, text=True)
    open(os.path.join(SAL, destino), 'w', encoding='utf-8').write(v.stdout + v.stderr)
    print((v.stdout or v.stderr).splitlines()[0] if (v.stdout or v.stderr) else 'sin salida del validador')
    if v.returncode != 0:
        sys.exit(v.returncode)
print(f"Archivo a importar: {ARCH['cambios']} registros nuevos o con cambios ({ARCH['nuevos_registros']} nuevos) y {ARCH['referencias']} referenciados sin cambios.")
if not ARGS.sin_informe:
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'informe.py'), SAL], check=True)
