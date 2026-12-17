# Seguimiento de proyectos I+D UNAB

Herramienta institucional para seguir, en un solo lugar, los proyectos de I+D con participación de la Universidad Andrés Bello, desde la postulación hasta el cierre. La usan la Dirección General de Investigación (DGI) y la Dirección de Innovación y Transferencia Tecnológica (DITT) para conocer el estado de cada proyecto, coordinar las acciones de seguimiento y anticipar plazos y obligaciones.

Cada persona ingresa con su cuenta institucional. Todas trabajan sobre los mismos datos, y cada cambio queda registrado con su autor y fecha.

> Este repositorio contiene solo el código y datos de ejemplo ficticios. Los datos reales de proyectos y personas viven en la base de datos del despliegue y nunca se versionan.

## Qué permite hacer

| Sección | Para qué sirve |
|---|---|
| Resumen | Panorama de postulaciones, adjudicaciones, cartera en ejecución y pendientes próximos |
| Postulaciones | Resultado de cada proyecto por convocatoria, con filtros por estado y rol institucional, revisora DGI y gestora DITT responsable; carga masiva de correcciones y resoluciones |
| Listas de espera | Posición vigente de cada proyecto y distancia a la nota de corte |
| Cartera en ejecución | Proyectos adjudicados por instrumento y concurso, con su fase, plazos y situación |
| Obligaciones, alertas y riesgos | Informes, rendiciones y otros compromisos con el financiador, y señales de atención |
| Tareas y compromisos | Acciones de seguimiento con responsable, fecha de ingreso y vencimiento, incluidas las acordadas en sesiones. Registra la fecha de cumplimiento al completarlas y muestra el atraso, el tiempo de cumplimiento y las reprogramaciones |
| Bitácora | Registro de gestiones y comunicaciones por proyecto |
| Sesiones DGI–DITT | Sesiones mensuales de coordinación y sus compromisos |
| Convocatorias y requisitos | Instrumentos, fechas de cierre y requisitos de cada concurso |
| Datos e historial | Exportación e importación de datos, avisos de calidad e historial de cambios |

## Acceso y permisos

- Ingreso: con la cuenta institucional. Solo se aceptan correos de los dominios autorizados (por omisión, unab.cl).
- Lectura: toda persona con acceso puede consultar la información.
- Edición: solo las personas designadas como editoras pueden crear, modificar o eliminar registros.
- Edición simultánea: si otra persona modificó un registro mientras usted lo editaba, la herramienta no guarda y le pide volver a abrirlo para ver la versión actual. Ningún cambio se sobrescribe sin aviso.
- Historial: cada creación, modificación o eliminación queda registrada con su autor y fecha en «Datos e historial».

El permiso de edición lo asigna quien administra la herramienta (ver «Administración»).

## Carga masiva de correcciones y resoluciones

En «Postulaciones», el botón «Carga masiva» (junto a «Agregar postulación») permite actualizar o agregar muchas postulaciones a la vez con una planilla:

1. «Descargar plantilla» entrega un CSV con las postulaciones del filtro actual y su ID y, en las últimas columnas, los datos de la convocatoria de cada una. Para cargar una resolución de adjudicación, filtre antes por la convocatoria.
2. Edite la planilla en Excel y guárdela como CSV. Puede borrar las columnas que no cambia o usar una planilla propia con columnas como Código, Resultado, Posición LE, Nota o Monto.
3. «Cargar planilla CSV» muestra cada cambio antes de guardar. Si hay errores, no se guarda nada y se indica la fila y el campo.

Reglas de la planilla:

- Cada fila se identifica por la columna ID o, si no la trae, por el código de la agencia. Sin coincidencia, la fila se agrega como postulación nueva; para eso necesita título, convocatoria, rol UNAB y resultado.
- Una celda vacía no cambia nada. Para vaciar un campo, escriba «(borrar)».
- Las fechas pueden ir como DD-MM-AAAA o AAAA-MM-DD, y los montos con o sin separador de miles.
- Las columnas que no corresponden a un campo, como «Tareas abiertas», se ignoran.

Datos de la convocatoria en la misma planilla:

- Las columnas «Resolución de fallo», «Nota de corte», «Adjudicados (total concurso)», «Lista de espera (total concurso)» y «Posiciones de lista de espera ya activadas» se aplican a la convocatoria de cada fila. También se aceptan «Cierre de postulación» y «Notas sobre la lista de espera».
- Basta escribir el valor nuevo en una fila de esa convocatoria; las demás pueden traer el valor vigente o quedar vacías. Si dos filas traen valores nuevos distintos para la misma convocatoria, la planilla se rechaza.
- Una fila sin ID ni código, con la columna Convocatoria y solo datos de la convocatoria, actualiza la convocatoria sin tocar postulaciones.

Casos frecuentes:

| Caso | Columnas |
|---|---|
| Fallo con lista de espera | ID o Código, Resultado, Posición LE, Nota, Nota de corte, Lista de espera (total concurso), Resolución de fallo |
| Activación de lista de espera | ID o Código, Resultado = Adjudicado, Adjudicado por activación de lista de espera = Sí, Resolución de adjudicación, Posiciones de lista de espera ya activadas |
| Activación sin proyectos UNAB | Convocatoria, Posiciones de lista de espera ya activadas |
| Vencimiento de la lista | ID o Código, Resultado = No adjudicado |

Para cargas completas desde la planilla de proyectos se usa el archivo JSON que genera el conversor (ver «Carga masiva desde la planilla de proyectos»), que también se importa desde ese botón.

## Respaldo de los datos

«Datos e historial» → «Exportar JSON» descarga todas las colecciones, incluido el historial. El mismo archivo se puede importar con «Importar JSON», que agrega o reemplaza registros por su identificador sin borrar los demás. Se recomienda exportar antes de cualquier carga masiva.

## Administración

### Despliegue en Vercel

La herramienta se publica en Vercel. Usa una base Postgres en Neon y gestiona el ingreso con Clerk. La conexión de estos servicios se hace por etapas: primero se publica una demostración sin servicios, y luego se agregan la base de datos, el ingreso y la edición, cada uno con su propia verificación. La guía completa está en [docs/DESPLIEGUE-POR-ETAPAS.md](docs/DESPLIEGUE-POR-ETAPAS.md).

Configuración del proyecto en Vercel:

- Framework Preset: «Other». El resto de la configuración se toma de `vercel.json`.
- Node.js: 22.x.
- Neon: Storage → Neon, región AWS sa-east-1 (São Paulo), con una rama de base de datos por cada vista previa. Agrega `DATABASE_URL`.
- Clerk: Integrations → Clerk, en Production y Preview. Agrega `CLERK_SECRET_KEY` y `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
- Protección: Vercel Authentication activa en las vistas previas.

Variables de entorno propias (Settings → Environment Variables):

| Variable | Ejemplo | Uso |
|---|---|---|
| `DOMINIOS_PERMITIDOS` | `unab.cl` | Dominios de correo con acceso, separados por comas |
| `EDITORES` | `persona1@unab.cl,persona2@unab.cl` | Correos con permiso de edición |
| `MODO_DESPLIEGUE` | `servidor` | `demostracion`, `servidor` o `auto` (por omisión). Ver la guía de etapas |
| `ORIGENES_AUTORIZADOS` | `https://seguimiento.unab.cl` | Opcional: dominios propios desde los que se aceptan sesiones. Por omisión, los del despliegue |

El permiso de edición también se puede asignar en Clerk, agregando `{"rol": "editor"}` en los metadatos públicos de la persona.

La ruta `/api/estado` indica qué servicios están conectados, sin mostrar claves ni datos. Si la base de datos o la clave secreta de Clerk faltan, la API responde con un mensaje que indica cuál falta.

### Carga inicial de datos

Con la base vacía, una persona editora importa el archivo consolidado con «Importar JSON», desde el resumen o desde «Datos e historial». Ese archivo se genera fuera del repositorio, a partir de las planillas y registros de origen, con el script de migración:

```bash
node scripts/migrar.mjs --postulaciones data/privado/postulaciones.html --cartera data/privado/cartera.html --cartera-db data/privado/cartera-db.json
```

El resultado queda en `data/privado/consolidado.json`, una carpeta excluida del control de versiones. El script une las fuentes por código de proyecto, crea las convocatorias, detecta repostulaciones y valida el resultado con las mismas reglas que aplica la herramienta. No incorpora datos personales innecesarios para la gestión. Antes de importar, revise los avisos:

```bash
node scripts/validate.mjs data/privado/consolidado.json
```

### Carga masiva desde la planilla de proyectos

La planilla de proyectos (hojas Postulados y Adjudicados) se convierte en un archivo para «Importar JSON» con:

```bash
python3 scripts/planilla/convertir.py --planilla data/privado/planilla.xlsx --validado data/privado/consolidado.json --salida data/privado/carga
```

Requiere Python 3 con las dependencias de `scripts/planilla/requirements.txt`. Con `--codigos data/privado/codigos.csv` (columnas `codigo,responsable` y, opcionales, `responsable_unab` y `titulo`; por ejemplo, el listado de carpetas de postulación de la agencia) asigna el código a las filas que no lo tienen cuando hay una sola candidata del mismo concurso, año y apellido. Cuando el proyecto lo dirige otra institución, la carpeta lleva el nombre de su director: `responsable_unab` o `titulo` indican la equivalencia y permiten unir filas del mismo proyecto registradas con otro título. Si quien figura en el listado no coincide con el responsable UNAB, solo se informa. Entregue el mismo listado en cada carga, porque guarda esas equivalencias. Para no perder ediciones hechas en la herramienta, use como `--validado` una exportación JSON reciente en lugar del consolidado original.

Con `--gestoras data/privado/gestoras.csv` (columnas `sigla,nombre`) completa la gestora DITT responsable a partir de las siglas de la columna «Gestor Tecnológico»; las siglas sin nombre se informan en el libro de revisión.

Con `--ajustes data/privado/ajustes.csv` (columnas `fila,accion,valor,motivo`, donde `fila` es la de la hoja Postulados) se registran decisiones tomadas con otras fuentes, como un informe de hitos:

| Acción | Valor | Efecto |
|---|---|---|
| `excluir` | — | La fila no se carga, por ejemplo un duplicado. Si ya estaba en la base, el libro de revisión pide eliminarla a mano. |
| `incluir` | `SPR` o `PDC` | Carga una fila que no tiene esa marca en la columna SINE / SPR. |
| `estado` | un estado de la herramienta | Reemplaza el estado que resulta de la planilla. En un proyecto ya cargado solo se aplica si conserva el estado que venía de la planilla, para no deshacer ediciones hechas en la herramienta. |
| `cierre` | `AAAA-MM-DD` | Fecha de cierre de la convocatoria de la fila, si no tiene una. |

Cada ajuste queda en la hoja Decisiones con su motivo, y un ajuste mal escrito detiene la carga. Entregue el mismo archivo en cada carga.

- Incluye las filas SPR y las PDC (SINE/SPR = «No aplica»); deja fuera las SINE.
- Prioridad: el conjunto validado prevalece; luego, la hoja Adjudicados; por último, Postulados. Un proyecto que figura en Adjudicados queda adjudicado.
- Cruza por código, título y responsable; fusiona filas duplicadas, separa códigos repetidos en proyectos distintos y enlaza las repostulaciones.
- No copia RUT, dígito verificador ni género.

En la carpeta de salida quedan:

- `carga-masiva-importar.json`: lo que se importa. Contiene solo los registros nuevos o con cambios, más las convocatorias y postulaciones anteriores que estos referencian; el resto de la base no se toca.
- `conjunto-completo.json` y `validacion.txt`: el conjunto resultante y sus avisos de calidad.
- `carga-masiva-conciliacion.xlsx`: reglas aplicadas, cada decisión y los casos por verificar antes de importar.

Proyectos que ya están en la base: el conversor los reconoce por identificador, código, título o responsable y no los duplica. Sus valores no se sobrescriben: la planilla solo completa campos vacíos o títulos provisorios (por ejemplo, «Título no informado…»), y cualquier diferencia (por ejemplo, un estado distinto) queda en la hoja Decisiones para corregirla en la herramienta. Los proyectos nuevos reciben un identificador estable (el código de la agencia o un resumen de sus datos), de modo que una nueva corrida con una exportación reciente produce un archivo vacío si nada cambió.

### Otras formas de uso

El mismo código también puede funcionar sin servidor:

- Artefacto de Claude: `npm run build:publicar` genera `dist/publicar/index.html`, que se publica como artefacto con las capacidades de base de datos, perfil de las personas y descargas (`{"db": {}, "user": {"scopes": ["profile"]}, "downloads": true}`). Los datos quedan en la base compartida del artefacto.
- Modo local: `npm run build` genera `dist/index.html` con los datos de ejemplo. Los cambios quedan solo en el navegador; sirve para demostraciones y capacitación.

## Desarrollo

Requisitos: Node.js 22.

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm run check
```

`npm run check` valida los datos de ejemplo y ejecuta las pruebas de reglas, migración y servidor. También compila las versiones de la página y prueba la interacción en Chromium.

Las pruebas del conversor de la planilla usan Python y se ejecutan aparte:

```bash
npm run test:planilla
```

Para trabajar con el servidor completo sin servicios externos:

```bash
npm run dev:servidor
```

Abre la herramienta en http://localhost:3000 con Postgres en memoria e identidad simulada.

Estructura del código:

```
src/          página: plantilla, estilos, reglas de negocio, almacenamiento e interfaz
api/          función de Vercel que atiende todas las rutas /api/*
servidor/     API: rutas, permisos, validación, concurrencia y adaptadores de Neon y Clerk
scripts/      compilación, validación, migración y carga masiva desde la planilla
data/         datos de ejemplo ficticios (los reales van en data/privado/, excluido)
tests/        pruebas de reglas, migración, servidor e interacción
docs/         guía de despliegue, modelo de datos, fichas de indicadores y decisiones de arquitectura
```

Las convenciones para contribuir están en `CLAUDE.md`. Los cambios por versión, en `CHANGELOG.md`.

## Documentación

- [docs/DESPLIEGUE-POR-ETAPAS.md](docs/DESPLIEGUE-POR-ETAPAS.md): puesta en marcha en Vercel, con verificación y reversión por etapa.
- [docs/MODELO-DATOS.md](docs/MODELO-DATOS.md): colecciones, campos, reglas de validación y API.
- [docs/MEJORAS.md](docs/MEJORAS.md): hoja de ruta y fichas de los indicadores del tablero.
- [docs/adr/](docs/adr/): decisiones de arquitectura.

## Uso interno

Desarrollo de uso interno de la Dirección General de Investigación y la Dirección de Innovación y Transferencia Tecnológica, Universidad Andrés Bello. Sin licencia de uso para terceros.
