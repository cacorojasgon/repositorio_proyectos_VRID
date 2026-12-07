# Hoja de ruta de mejoras

Objetivo de valor del sistema: que cada postulación con participación UNAB llegue completa y a tiempo a la agencia, y que cada resultado se traduzca en la siguiente acción útil (formalizar, sostener la lista de espera o reformular y repostular).

Las mejoras se ordenan por horizonte. Cada una indica el hallazgo que atiende (ver `AUDITORIA-2026-12-07.md`) y de qué depende.

## Horizonte 1 · Depuración de datos (equipo DGI, sin cambios de código)

| # | Acción | Atiende | Depende de |
|---|---|---|---|
| 1.1 | Reclasificar p9 como «No enviada» y registrar la causa. | M3 | Confirmación del equipo |
| 1.2 | Completar fecha de envío y folio de los 9 registros señalados en «Calidad de datos»; definir el rol del registro «Sin información». | M10 | Nómina de la agencia |
| 1.3 | Asignar responsable y fecha de compromiso a las 27 acciones; eliminar las que no tengan una gestión concreta detrás. | M9 | Distribución de carga del equipo |
| 1.4 | Contrastar la nota de corte registrada (4,87) con la resolución de fallo: hoy coincide con la nota del primer lugar de la lista de espera. | Integridad | Resolución REX de la convocatoria |

## Horizonte 2 · Funciones sobre la arquitectura actual (1 a 3 semanas)

| # | Mejora | Atiende | Nota |
|---|---|---|---|
| 2.1 | Lista de verificación documental por postulación: carta de patrocinio institucional, cartas de compromiso de entidades asociadas, aportes comprometidos, CV y presupuesto, cada uno con estado y fecha límite interna (cierre menos N días). Enlaces al repositorio institucional de documentos, nunca archivos embebidos. | Propósito de gestión documental | El caso p9, caído por una carta no firmada, es el tipo de pérdida que esta lista previene. |
| 2.2 | Historial de cambios de estado por postulación (fecha y estado anterior). | M8 parcial | Permite medir tiempos de ciclo sin depender de memoria. |
| 2.3 | Filtros plegables en móvil. | B8 | Solo CSS y un botón. |
| 2.4 | Título y período de la cabecera tomados de los datos, no fijos en el HTML. | Reutilización | Permite usar la misma página en convocatorias siguientes. |
| 2.5 | Importación de la nómina de resultados de la agencia (CSV) con cruce por folio. | M10 | Reduce digitación y errores de transcripción. |
| 2.6 | Verificar en el entorno de artefactos si el HTML publicado arrastra nodos inyectados. | B7 | Prueba manual: guardar dos veces y comparar tamaño. |

## Horizonte 3 · Arquitectura institucional (decisión de TI y DGI)

El artefacto actual sirve para un equipo pequeño. Al crecer el número de convocatorias, de personas editoras o de facultades consultantes, conviene migrar a una base de datos con identidad institucional.

| Opción | Ventajas | Costos y riesgos |
|---|---|---|
| A. Lista en SharePoint o Microsoft Lists con Power Apps | Inicio de sesión institucional, permisos por grupo, historial de versiones nativo, sin desarrollo de servidor. | Menor flexibilidad visual; dependencia de licencias. |
| B. Aplicación web propia (este código como interfaz) con base de datos gestionada y seguridad por fila | Control total, reutiliza `src/reglas.js`, bitácora de auditoría a medida. | Requiere mantención, hospedaje y contrato de tratamiento de datos con el proveedor. |
| C. Mantener el artefacto y endurecer su uso | Sin costo adicional. | Sin identidad de usuario no hay trazabilidad real (M8). |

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
