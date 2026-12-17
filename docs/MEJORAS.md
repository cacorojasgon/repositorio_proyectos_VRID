# Hoja de ruta de mejoras

Objetivo de valor del sistema: que cada postulación con participación UNAB llegue completa y a tiempo a la agencia, que cada resultado se traduzca en la siguiente acción útil (formalizar, sostener la lista de espera o reformular y repostular) y que cada proyecto adjudicado cumpla sus obligaciones y cierre sin hallazgos.

Las mejoras se ordenan por horizonte. Cada una indica el hallazgo que atiende (ver `AUDITORIA-2026-12-07.md` y `AUDITORIA-CARTERA-2026-12-11.md`) y de qué depende.

## Horizonte 1 · Depuración de datos (equipo DGI, sin cambios de código)

| # | Acción | Atiende | Depende de |
|---|---|---|---|
| 1.1 | Reclasificar p9 como «No enviada» y registrar la causa. | M3 | Confirmación del equipo |
| 1.2 | Completar fecha de envío y folio de los 9 registros señalados en «Calidad de datos»; definir el rol del registro «Sin información». | M10 | Nómina de la agencia |
| 1.3 | Asignar responsable y fecha de compromiso a las 27 acciones; eliminar las que no tengan una gestión concreta detrás. | M9 | Distribución de carga del equipo |
| 1.4 | Contrastar la nota de corte registrada (4,87) con la resolución de fallo: hoy coincide con la nota del primer lugar de la lista de espera. | Integridad | Resolución REX de la convocatoria |
| 1.5 | Tras importar la migración: confirmar la repostulación detectada por título y registrar las demás que el equipo conozca. | C8 | Conocimiento del equipo |
| 1.6 | Completar monto de los 6 adjudicados con UNAB principal que no lo tienen, y cargar las obligaciones de cada proyecto vigente desde bases y convenio. | C13 | Convenios y plataforma S&C |
| 1.7 | Exportar las colecciones de la base del artefacto de cartera e importarlas con `scripts/migrar.mjs --cartera-db`. | Migración | Acceso al artefacto original |

## Horizonte 2 · Funciones sobre la arquitectura actual (1 a 3 semanas)

| # | Mejora | Atiende | Nota |
|---|---|---|---|
| 2.1 | Lista de verificación documental por postulación: carta de patrocinio institucional, cartas de compromiso de entidades asociadas, aportes comprometidos, CV y presupuesto, cada uno con estado y fecha límite interna (cierre menos N días). Enlaces al repositorio institucional de documentos, nunca archivos embebidos. | Propósito de gestión documental | El caso p9, caído por una carta no firmada, es el tipo de pérdida que esta lista previene. |
| 2.2 | Historial de cambios por registro. | M8 | Hecho en 0.3.0 (colección `historial` con autoría). Falta derivar tiempos de ciclo. |
| 2.3 | Filtros plegables en móvil. | B8 | Solo CSS y un botón. |
| 2.4 | Título y período de la cabecera tomados de los datos, no fijos en el HTML. | Reutilización | Permite usar la misma página en convocatorias siguientes. |
| 2.5 | Importación de la nómina de resultados de la agencia (CSV) con cruce por folio. | M10 | Hecho en 0.7.0: «Carga masiva» con planilla CSV, cruce por ID o código y revisión antes de guardar. En 0.8.0 la misma planilla actualiza los datos de fallo y lista de espera de la convocatoria. |
| 2.6 | Verificar en el entorno de artefactos si el HTML publicado arrastra nodos inyectados. | B7 | Sin objeto desde 0.3.0: los datos ya no se guardan en el HTML. |
| 2.7 | Generar obligaciones desde los requisitos de la convocatoria al adjudicar (una por línea de «Requisitos», con fecha a completar). | C13 | Reduce la carga inicial y el olvido de hitos. |
| 2.8 | Vista por persona responsable: tareas y obligaciones abiertas de cada quien. | M9 | Solo lectura sobre los datos actuales. |
| 2.9 | Conversor de la planilla de proyectos dentro de la herramienta: subir el Excel en «Carga masiva» y obtener la revisión y el archivo a importar, sin instalar Python. | Carga masiva | Reescribir `scripts/planilla/convertir.py` en JavaScript como única versión, con las mismas pruebas. |

## Horizonte 3 · Arquitectura institucional (decisión de TI y DGI)

El artefacto actual sirve para un equipo pequeño. Al crecer el número de convocatorias, de personas editoras o de facultades consultantes, conviene migrar a una base de datos con identidad institucional.

| Opción | Ventajas | Costos y riesgos |
|---|---|---|
| A. Lista en SharePoint o Microsoft Lists con Power Apps | Inicio de sesión institucional, permisos por grupo, historial de versiones nativo, sin desarrollo de servidor. | Menor flexibilidad visual; dependencia de licencias. |
| B. Aplicación web propia (este código como interfaz) con base de datos gestionada y seguridad por fila | Control total, reutiliza `src/reglas.js`, bitácora de auditoría a medida. | Requiere mantención, hospedaje y contrato de tratamiento de datos con el proveedor. |
| C. Mantener el artefacto con base compartida (situación desde 0.3.0) | Sin costo adicional; identidad del entorno y control de concurrencia. | Permisos de lectura y escritura por artefacto, no por fila ni por unidad; la base queda ligada al artefacto. |

Recomendación: opción A si la institución ya opera Microsoft 365 para la DGI; opción B si se requiere integrar con otros sistemas de la vicerrectoría. En ambos casos, definir roles: edición (equipo DGI), lectura por unidad (facultades) y lectura de lo propio (investigadores e investigadoras).

## Indicadores: fichas bajo el criterio de Goodhart

Cuando una métrica se vuelve el objetivo, deja de medir lo importante. Ninguno de estos indicadores debería usarse como meta individual del personal revisor.

### M1 · Tasa de adjudicación sobre enviadas

| Campo | Contenido |
|---|---|
| Objetivo que sirve | Que el apoyo de la DGI mejore la calidad competitiva de las postulaciones. |
| Mecanismo supuesto | Revisión previa y acompañamiento elevan la nota final. |
| Definición | Adjudicadas / enviadas, por convocatoria. Fuente: resolución de fallo. Frecuencia: por convocatoria. |
| Nivel y uso | Outcome; diagnóstico, no compromiso. |
| Contrapeso | Número de postulaciones enviadas y nota media de las no adjudicadas. |
| Vías de evasión y control | 1) No enviar postulaciones con baja probabilidad → contrapeso de volumen y registro obligatorio de causa de no envío. 2) Reclasificar postulaciones débiles como «No enviada» → auditoría por muestreo de la causa registrada. 3) Concentrarse en roles de colaboradora, de menor exigencia → desagregar por rol UNAB. |
| Decisión asociada | Si baja con volumen estable: revisar el proceso de revisión previa. Si sube con volumen en caída: revisar barreras de entrada. |
| Revisión | Anual. Señal de divergencia: sube la tasa y baja el número de postulaciones enviadas. |

### M2 · Completitud documental a cierre menos 5 días

| Campo | Contenido |
|---|---|
| Objetivo que sirve | Que ninguna postulación caiga por documentación habilitante. |
| Mecanismo supuesto | Detectar faltantes con anticipación permite gestionarlos. |
| Definición | Postulaciones con lista de verificación completa al día cierre−5 / postulaciones en preparación. Requiere la mejora 2.1. |
| Nivel y uso | Proceso; diagnóstico. |
| Contrapeso | Postulaciones caídas por documentación (outcome). |
| Vías de evasión y control | 1) Marcar documentos como recibidos sin verificar firma → muestreo de documentos. 2) Registrar tarde las postulaciones riesgosas → fecha de registro visible. 3) Aceptar borradores como definitivos → estado «borrador» distinto de «firmado». |
| Decisión asociada | Bajo la banda: refuerzo de gestión de cartas con entidades asociadas. |
| Revisión | Tras cada convocatoria. Señal de divergencia: completitud alta y postulaciones caídas igual. |

### M3 · Acciones abiertas sin responsable

| Campo | Contenido |
|---|---|
| Objetivo que sirve | Que cada resultado tenga una gestión con dueño. |
| Definición | Acciones no completadas sin responsable o sin fecha. |
| Nivel y uso | Proceso; diagnóstico. No se reporta como logro el número de acciones completadas. |
| Contrapeso | Tasa de repostulación de proyectos no adjudicados en la convocatoria siguiente (outcome). |
| Vías de evasión y control | 1) Asignar un responsable nominal → revisión mensual de avance. 2) Cerrar acciones sin gestión → la descripción debe indicar el resultado. 3) Borrar acciones incómodas → historial de cambios (2.2). |
| Decisión asociada | Si hay acciones sin dueño a 15 días del fallo: redistribuir en reunión de equipo. |
| Revisión | Semestral. Señal de divergencia: cero acciones sin dueño y repostulación en caída. |

### M4 · Distancia a la nota de corte (lista de espera)

Se usa como banda (a menos de 0,10 del corte; entre 0,10 y 0,50; más de 0,50), no como ranking interno, porque diferencias de centésimas están dentro del ruido de evaluación (mecanismo regresional). Decisión asociada: los proyectos de la primera banda mantienen vigentes compromisos institucionales; los de la tercera pasan a apoyo de reformulación.

### M5 · Obligaciones con plazo superado sin registrar como realizadas

| Campo | Contenido |
|---|---|
| Objetivo que sirve | Que los proyectos adjudicados cumplan informes, rendiciones y garantías a tiempo, sin suspensiones de cuota ni hallazgos de la agencia. |
| Mecanismo supuesto | Ver a tiempo lo que vence permite gestionarlo con el equipo del proyecto. |
| Definición | Obligaciones con fecha límite anterior a hoy y estado distinto de «Realizado». Fuente: colección `obligaciones`. Frecuencia: continua; revisión en la sesión mensual DGI–DITT. |
| Nivel y uso | Proceso; diagnóstico y gestión, no meta individual. |
| Contrapeso | Suspensiones de transferencia, observaciones de rendición o alertas de S&C de la agencia en el período (outcome externo, registrado en bitácora y alertas). |
| Vías de evasión y control | 1) Marcar «Realizado» sin evidencia → la bitácora debe registrar el envío y el historial muestra quién cambió el estado. 2) No registrar obligaciones para no tenerlas vencidas → aviso «en ejecución sin obligaciones» y mejora 2.7. 3) Correr fechas límite → el historial registra cambios de campo `fecha`; revisar por muestreo. |
| Decisión asociada | Cualquier obligación con plazo superado se trata en la sesión mensual con responsable y fecha. Más de dos en un mismo proyecto: abrir alerta de prioridad alta. |
| Revisión | Semestral. Señal de divergencia: cero vencidas y aumento de observaciones de la agencia. |

### M6 · Repostulación de proyectos no adjudicados o en lista de espera

| Campo | Contenido |
|---|---|
| Objetivo que sirve | Que el trabajo de una postulación no adjudicada no se pierda. |
| Mecanismo supuesto | El acompañamiento después del fallo (análisis de evaluación, reformulación) aumenta la probabilidad de repostular y de adjudicar. |
| Definición | Proyectos no adjudicados o en lista de espera que se repostularon («Sí postuló» en la ficha, o una postulación posterior que los registra como «Postulación anterior») / todos los proyectos no adjudicados o en lista de espera. Se muestra como «x de y» para no ocultar el denominador. |
| Nivel y uso | Outcome intermedio; diagnóstico. |
| Contrapeso | Tasa de adjudicación de las repostulaciones (M1 aplicado al subconjunto con «Postulación anterior»). |
| Vías de evasión y control | 1) Registrar solo los casos que repostularon → el denominador es el total de no adjudicados y en lista de espera, no solo los que tienen el dato; una repostulación sin registrar baja el indicador en lugar de inflarlo. 2) Empujar repostulaciones sin mejora → contrapeso de adjudicación. 3) Vincular repostulaciones por título parecido sin serlo → la migración las informa para verificar y el vínculo es editable. |
| Decisión asociada | Repostulación baja con buena nota media: revisar el acompañamiento posterior al fallo. Repostulación alta con baja adjudicación: reforzar la reformulación antes de repostular. |
| Revisión | Por convocatoria. Señal de divergencia: sube la repostulación y baja la nota media de las repostulaciones. |

### M7 · Proyectos y monto en ejecución con UNAB como beneficiaria principal

| Campo | Contenido |
|---|---|
| Objetivo que sirve | Dimensionar la carga de gestión de la cartera. |
| Definición | Proyectos adjudicados con UNAB principal en fase «Por iniciar», «Vigente» o «En cierre», y la suma de su monto adjudicado. Fuente: colección `proyectos`. |
| Nivel y uso | Contexto de capacidad; no es meta ni indicador de desempeño. |
| Contrapeso | M5 (obligaciones con plazo superado) por cada 10 proyectos en ejecución. |
| Vías de evasión y control | 1) Mantener proyectos cerrados como «Vigente» para inflar la cartera → aviso «plazo terminado con fase Vigente». 2) Montos sin registrar → aviso «adjudicado sin monto»; el total se lee junto al número de proyectos sin monto. |
| Decisión asociada | Crecimiento de la cartera sin crecimiento del equipo y con M5 en alza: revisar dotación o priorizar acompañamiento. |
| Revisión | Anual. |

### M8 · Cumplimiento de plazos de tareas y compromisos

| Campo | Contenido |
|---|---|
| Objetivo que sirve | Que los compromisos acordados con los equipos de proyecto y en las sesiones DGI–DITT se cumplan cuando todavía sirven. |
| Mecanismo supuesto | Ver el atraso y el tiempo de cumplimiento permite redistribuir carga o renegociar plazos antes de que el compromiso pierda sentido. |
| Definición | Sobre las tareas del filtro de «Tareas y compromisos»: abiertas con vencimiento anterior a hoy y su atraso mediano; tiempo mediano de ingreso a cumplimiento; completadas dentro del plazo vigente y del plazo original; tareas reprogramadas. Atraso en días corridos. Fuente: colección `tareas` (`ingreso`, `fecha`, `cumplida`, `plazoOriginal`). Frecuencia: sesión mensual. |
| Nivel y uso | Proceso; diagnóstico del equipo, no meta individual ni ranking de personas. |
| Contrapeso | Resultado del compromiso: la descripción indica qué se logró, y M3 (acciones sin responsable) más M6 (repostulación) muestran si la gestión produce efecto. |
| Vías de evasión y control | 1) Postergar el vencimiento para no figurar atrasado → `plazoOriginal` se fija al primer registro y no se edita en el formulario; se informan las completadas dentro del plazo original y el número de reprogramaciones. 2) Fijar plazos holgados → el tiempo mediano de cumplimiento se lee junto al cumplimiento en plazo. 3) Marcar «Completada» sin gestión → revisión por muestreo en la sesión mensual de la descripción del resultado. 4) No registrar compromisos difíciles → los compromisos de sesión se registran en la propia sesión. 5) Retrasar la fecha de ingreso → el historial registra quién y cuándo cambió el registro. |
| Decisión asociada | Atrasos concentrados en un tipo de tarea o unidad: revisar carga y responsables en la sesión mensual. Reprogramaciones frecuentes: revisar cómo se fijan los plazos. |
| Revisión | Semestral. Señal de divergencia: sube el cumplimiento en plazo vigente y baja el cumplimiento en plazo original. |
