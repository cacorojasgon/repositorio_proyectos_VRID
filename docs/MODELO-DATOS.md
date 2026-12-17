# Modelo de datos (versión 3)

Las reglas ejecutables están en `src/reglas.js` (`SCHEMA`, `erroresRegistro`, `validarConjunto`). Esta tabla se generó desde ese esquema; ante diferencias, manda el código.

## Almacenamiento

Base compartida del entorno de artefactos, una colección por entidad y un documento por registro (ADR-0003). El identificador del documento es el `id` del registro: 1 a 60 caracteres `[A-Za-z0-9_-]`, único dentro de su colección. Los proyectos usan el código de la agencia cuando existe y es único; si no, un identificador generado.

Cada documento guardado lleva además:

| Campo | Contenido |
|---|---|
| actualizado | Fecha y hora ISO de la última escritura; base del control de edición concurrente |
| autorId | Identificador de la persona que escribió (no su nombre) |

La colección `historial` registra cada creación, edición (con los campos cambiados), eliminación e importación: `t`, `autorId`, `col`, `doc`, `accion`, `resumen`.

## Almacenamiento en el despliegue propio (Vercel)

Postgres (Neon), dos tablas creadas por la API si no existen (`servidor/nucleo.mjs`, `ESQUEMA`):

| Tabla | Columnas | Uso |
|---|---|---|
| registros | col, id (clave primaria compuesta), data (JSON del registro sin `id`, `actualizado` ni `autorId`), actualizado, autor_id | Un registro por fila, para todas las colecciones |
| historial | n (secuencia), t, autor_id, col, doc, accion, resumen | Creaciones, ediciones, eliminaciones e importaciones; la API entrega las 500 más recientes |

`actualizado` es texto ISO generado por el servidor y es la base del control de edición concurrente. `autor_id` es el identificador de la persona en Clerk.

API (todas con `Authorization: Bearer <token de sesión de Clerk>`):

| Método y ruta | Uso |
|---|---|
| GET /api/sesion | Persona y permiso de escritura |
| GET /api/datos | Todas las colecciones y el historial; admite `If-None-Match` (304 sin cambios) |
| PUT /api/registros/{colección}/{id} | Crear (sin `base`) o editar (con `base` = `actualizado` leído); 409 si otra persona cambió el registro |
| DELETE /api/registros/{colección}/{id} | Eliminar; 409 si tiene registros asociados |
| POST /api/importar | Importar un conjunto completo (formato de abajo) |
| POST /api/perfiles | Nombres para mostrar a partir de identificadores |

## Formato de importación y exportación

```
{ "version": 3, "convocatorias": [...], "proyectos": [...], "tareas": [...], "obligaciones": [...],
  "alertas": [...], "riesgos": [...], "bitacora": [...], "sesiones": [...] }
```

Importar agrega o reemplaza por `id` y no borra lo que no viene en el archivo. Un archivo con errores no se importa.

## convocatorias · convocatoria

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| nombre | Nombre | texto (hasta 300) | Sí |
| instrumento | Instrumento | IDeA I+D · IT · TA · FONIS · Otros | Sí |
| agencia | Agencia / subdirección | texto (hasta 300) |  |
| periodo | Período de seguimiento | texto (hasta 300) |  |
| cierre | Cierre de postulación | fecha AAAA-MM-DD |  |
| resolucion | Resolución de fallo | texto (hasta 300) |  |
| adjTotal | Adjudicados (total concurso) | entero ≥ 0 |  |
| leTotal | Lista de espera (total concurso) | entero ≥ 0 |  |
| activadosLE | Posiciones de lista de espera ya activadas | entero ≥ 0 |  |
| corte | Nota de corte | número ≥ 0 |  |
| bases | Bases y actos administrativos | texto largo (hasta 4000) |  |
| requisitos | Requisitos (una línea por requisito: «Tema: descripción») | texto largo (hasta 4000) |  |
| notaLE | Notas sobre la lista de espera | texto largo (hasta 4000) |  |
| nota | Notas | texto largo (hasta 4000) |  |

## proyectos · proyecto o postulación

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| Sección «Postulación» | | | |
| codigo | Código o folio de la agencia | texto (hasta 300) |  |
| conv | Convocatoria | id de convocatorias | Sí |
| titulo | Título | texto largo (hasta 4000) | Sí |
| responsable | Investigador/a responsable o director/a | texto (hasta 300) |  |
| rol | Rol UNAB | Beneficiaria principal · Beneficiaria asociada · Colaboradora · Sin información | Sí |
| entidades | Entidades beneficiarias | texto largo (hasta 4000) |  |
| region | Región sede | texto (hasta 300) |  |
| revisora | Revisora DGI | texto (hasta 300) |  |
| gestora | Gestora DITT responsable | texto (hasta 300) |  |
| envio | Fecha de envío a la agencia | fecha AAAA-MM-DD |  |
| antecedente | Postulación anterior (repostulación de) | id de proyectos |  |
| Sección «Resultado» | | | |
| estado | Resultado | En preparación · En evaluación · No enviada · No adjudicado · Lista de espera · Adjudicado | Sí |
| nota | Nota final | número ≥ 0 |  |
| ranking | Ranking | texto (hasta 300) |  |
| posLE | Posición en lista de espera (original) | entero ≥ 0 |  |
| origenLE | Adjudicado por activación de lista de espera | verdadero o falso |  |
| repostulacion | Postulación a la convocatoria siguiente | Por confirmar · Sí postuló · No postuló · No aplica |  |
| Sección «Ejecución» | | | |
| rexAdj | Resolución de adjudicación | texto (hasta 300) |  |
| monto | Monto adjudicado ($) | número ≥ 0 |  |
| dur | Duración (meses) | entero ≥ 0 |  |
| cuotas | Cuotas | texto (hasta 300) |  |
| fuente | Fuente de financiamiento | texto (hasta 300) |  |
| area | Área S&C | texto (hasta 300) |  |
| fase | Fase de ejecución | Por iniciar · Vigente · En cierre · Cerrado · Término anticipado · Situación especial · Sin información |  |
| sc | Situación en S&C | Normal · En alerta · Término anticipado · Sin registro en S&C UNAB |  |
| termino | Fecha oficial de término | fecha AAAA-MM-DD |  |
| nuevaTermino | Nueva fecha de término aprobada | fecha AAAA-MM-DD |  |
| actoTermino | Acto que aprueba la nueva fecha | texto (hasta 300) |  |
| informeFinal | Informe final registrado | Sin dato · Sí · No |  |
| ejecutivo | Ejecutivo/a de la agencia | texto (hasta 300) |  |
| estadoDGI | Estado de gestión DGI | texto (hasta 300) |  |
| Sección «Observaciones» | | | |
| obs | Observaciones | texto largo (hasta 4000) |  |

## tareas · tarea o compromiso

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| proyecto | Proyecto | id de proyectos o CARTERA (toda la cartera) | Sí |
| tipo | Tipo | Formalización · Apoyo a la adjudicación · Acompañamiento lista de espera · Apoyo a reformulación · Acompañamiento · Seguimiento de evaluación · Análisis de causa de no envío · Compromiso de sesión · Otra | Sí |
| desc | Descripción | texto largo (hasta 4000) | Sí |
| unidad | Unidad | DGI · DITT · DGI y DITT · Director/a de proyecto · Otra |  |
| resp | Responsable | texto (hasta 300) |  |
| ingreso | Fecha de ingreso (al crear se propone hoy o la fecha de la sesión) | fecha AAAA-MM-DD |  |
| fecha | Vencimiento del compromiso | fecha AAAA-MM-DD |  |
| estado | Estado | Pendiente · En curso · Completada | Sí |
| cumplida | Fecha de cumplimiento (se registra al pasar a «Completada» y se borra al reabrir; solo en completadas y no anterior al ingreso) | fecha AAAA-MM-DD |  |
| plazoOriginal | Vencimiento original: primer vencimiento registrado (automático, no se edita en el formulario) | fecha AAAA-MM-DD |  |
| sesion | Sesión de origen (no se edita en el formulario) | id de sesiones |  |

Plazo y atraso: una tarea abierta está atrasada si su vencimiento es anterior a hoy; el atraso son los días corridos desde el vencimiento vigente hasta hoy o hasta la fecha de cumplimiento. El tiempo de cumplimiento va de la fecha de ingreso a la de cumplimiento. Los compromisos sin fecha de ingreso toman la fecha de su sesión. Cálculos en `R.plazoTarea` e `R.indicadoresTareas`; campos automáticos en `R.sellarTarea`, que aplica `Store.save`.

## obligaciones · obligación

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| proyecto | Proyecto | id de proyectos o CARTERA (toda la cartera) | Sí |
| obligacion | Obligación | texto largo (hasta 4000) | Sí |
| fecha | Fecha límite | fecha AAAA-MM-DD | Sí |
| responsable | Responsable | texto (hasta 300) |  |
| fuente | Fuente normativa | texto (hasta 300) |  |
| estado | Estado | Pendiente · En curso · Realizado · Vencido | Sí |

## alertas · alerta

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| proyecto | Proyecto | id de proyectos o CARTERA (toda la cartera) | Sí |
| alerta | Alerta | texto largo (hasta 4000) | Sí |
| nivel | Prioridad | Alta · Media · Baja | Sí |
| responsable | Responsable | texto (hasta 300) |  |
| fecha | Fecha de revisión | fecha AAAA-MM-DD |  |
| estado | Estado | Abierta · En gestión · Cerrada | Sí |

## riesgos · riesgo

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| proyecto | Alcance | id de proyectos o CARTERA (toda la cartera) | Sí |
| riesgo | Riesgo | texto largo (hasta 4000) | Sí |
| probabilidad | Probabilidad | Alta · Media · Baja | Sí |
| impacto | Impacto | Alto · Medio · Bajo | Sí |
| mitigacion | Medida de mitigación | texto largo (hasta 4000) |  |
| responsable | Responsable | texto (hasta 300) |  |
| fecha | Fecha de revisión | fecha AAAA-MM-DD |  |
| estado | Estado | Activo · Mitigado · Cerrado | Sí |

## bitacora · registro de bitácora

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| proyecto | Proyecto | id de proyectos | Sí |
| tipo | Tipo de gestión | Solicitud de prórroga · Transferencia de cuota · Modificación presupuestaria · Cambio de equipo o director/a · Informe técnico · Rendición de cuentas · Garantía · Comité de ética o bioseguridad · Reformulación · Término o cierre · Continuidad del trabajo con el equipo · Comunicación o activación ANID · Búsqueda de financiamiento alternativo · Otro | Sí |
| fecha | Fecha | fecha AAAA-MM-DD | Sí |
| descripcion | Comentario | texto largo (hasta 4000) | Sí |
| estado | Estado | Abierto · En trámite ANID · Resuelto | Sí |
| responsable | Responsable | texto (hasta 300) |  |

## sesiones · sesión mensual

| Campo | Etiqueta | Tipo | Obligatorio |
|---|---|---|---|
| mes | Mes | mes AAAA-MM | Sí |
| fecha | Fecha de la reunión | fecha AAAA-MM-DD |  |
| participantes | Participantes | texto (hasta 300) |  |
| temas | Temas revisados | texto largo (hasta 4000) |  |
| comentarios | Comentarios | texto largo (hasta 4000) |  |

## Reglas que impiden guardar o importar

Identificador inválido o repetido; campo obligatorio vacío; tipo incorrecto; texto sobre el límite; valor fuera de la lista; referencia a un registro inexistente (la bitácora no admite CARTERA); un proyecto no puede ser repostulación de sí mismo; la nueva fecha de término no puede ser anterior a la oficial.

## Avisos de calidad (no bloquean)

- Postulación: lista de espera sin posición; posición incompatible con el resultado; resultado sin fecha de envío o sin código de la agencia (beneficiaria principal); observación que sugiere no envío; posición mayor que el total de la lista; código repetido; monto sin adjudicación.
- Ejecución: adjudicado sin monto (principal) o sin fase; en ejecución sin fecha oficial de término; plazo terminado con fase «Vigente»; nueva fecha de término sin acto que la apruebe; en ejecución sin obligaciones registradas.
- Seguimiento: tareas abiertas sin responsable o sin fecha de vencimiento; tareas con vencimiento anterior a su ingreso; obligaciones pendientes sin responsable.

## Cálculos

| Cálculo | Regla |
|---|---|
| Término vigente | Nueva fecha de término si existe; si no, la oficial |
| Inicio estimado | Término oficial menos la duración en meses |
| Posición vigente en lista de espera | Posición original menos las posiciones ya activadas de la convocatoria (mínimo 1) |
| Tasa de adjudicación | Adjudicadas / postulaciones con resultado (adjudicadas, en lista de espera y no adjudicadas); excluye no enviadas, en preparación y en evaluación |
| Situación de ejecución | Solo adjudicados: UNAB asociada o colaboradora; término anticipado; en alerta S&C; cerrado; por iniciar; en cierre (plazo cumplido o fase en cierre); término próximo (120 días o menos); normal |
| Obligación con plazo superado | Fecha límite anterior a hoy y estado distinto de «Realizado» |

## Correspondencia con las herramientas anteriores

| Antes | Ahora |
|---|---|
| Postulaciones: `conv`, `proy`, `acc` | `convocatorias`, `proyectos`, `tareas` |
| Postulaciones: `folio`, `ir` | `codigo`, `responsable` |
| Postulaciones: rol «Beneficiaria secundaria» | «Beneficiaria asociada» |
| Cartera: catálogo en el código (`P_BASE`, `WL`) y colección `cartera` de sobrescrituras | `proyectos` (todo en la base) |
| Cartera: `code`, `dir`, `rex`, `cat`, `extra` | `codigo`, `responsable`, `rexAdj`, `fase`, `obs` |
| Cartera: `rol` Principal / Asociada | Beneficiaria principal / Beneficiaria asociada |
| Cartera: nota como texto «4,09» | número 4.09 |
| Cartera: `sexo` | No se migra (sin finalidad en la herramienta) |
| Cartera: `proyectos` (ejecutivo, estado DGI) | campos `ejecutivo` y `estadoDGI` del proyecto |
| Cartera: `listaespera` (comentarios) | `bitacora`; su campo «postulación» pasa a `repostulacion` del proyecto |
| Cartera: `seguimiento` con arreglo de compromisos | `sesiones` y una `tarea` por compromiso, con `sesion` |
| Cartera: «Registrado por» en texto libre | `autorId` automático; el texto anterior se conserva en la descripción |
| Cartera: `REQS`, `WL_NOTES` y la regla fija de posiciones activadas | `requisitos`, `notaLE` y `activadosLE` de la convocatoria |
