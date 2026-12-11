# Auditoría técnica y funcional · Cartera de proyectos adjudicados y consolidación

Fecha: 11-12-2026 · Objeto: artefacto HTML «Seguimiento de proyectos de investigación aplicada UNAB» (874 líneas) y su integración con el seguimiento de postulaciones auditado el 07-12-2026 (`AUDITORIA-2026-12-07.md`).

Fuente de las cifras: lectura del código y del catálogo embebido en el archivo del artefacto. El archivo no se versiona porque contiene nombres de personas.

## 1. Síntesis

La herramienta de cartera cubre bien la gestión de la ejecución: agrupa por instrumento, distingue UNAB principal de asociada, calcula la situación de cada proyecto y registra obligaciones, alertas, riesgos, bitácora y sesiones de coordinación DGI–DITT en la base compartida. Su almacenamiento por documento es el adecuado para un equipo.

Los riesgos están en cuatro frentes:

1. Integridad: no hay control de edición concurrente y se puede editar antes de que la base responda. Los compromisos de cada sesión se guardan como un arreglo dentro de un solo documento, así que dos personas que actualizan compromisos distintos de la misma sesión se sobrescriben.
2. Dos fuentes de verdad: el catálogo de proyectos está escrito en el código, con 20 proyectos adjudicados y 8 en lista de espera. Los cambios van a una colección de sobrescrituras. Corregir el catálogo exige republicar el código.
3. Desconexión con las postulaciones: un proyecto adjudicado debe volver a digitarse en la cartera, y las repostulaciones no se relacionan con su postulación anterior. Entre las dos herramientas hay al menos un caso: un proyecto en lista de espera de FONIS 2025 que se repostuló a FONIS 2026 con el mismo título.
4. Datos personales y trazabilidad: el catálogo registra el sexo de quien dirige el proyecto en 13 de 20 registros, sin que la herramienta lo use. La autoría de bitácora y lista de espera se escribe a mano («Registrado por»).

La versión 0.3.0 consolida ambas herramientas en una sola (ADR-0003) y corrige 12 de los 13 hallazgos. El pendiente es de depuración de datos.

## 2. Hallazgos

Severidad: alta (pérdida o exposición de datos), media (resultado incorrecto o barrera de uso), baja (defensa en profundidad o pulido).

| # | Severidad | Hallazgo | Estado en 0.3.0 |
|---|---|---|---|
| C1 | Alta | Guardado sin control de concurrencia: si dos personas editan el mismo registro, prevalece la última escritura sin aviso. | Corregido: se compara `actualizado` al abrir y al guardar, y el segundo guardado se rechaza con instrucciones. Prueba e2e «edición concurrente». |
| C2 | Alta | Edición habilitada antes de que respondan las colecciones: con la lista aún vacía, un guardado de sesión reemplaza los compromisos existentes por el arreglo incompleto. | Corregido: la edición se habilita cuando todas las colecciones respondieron; si la base no responde en 10 s, queda bloqueada con aviso. Prueba e2e «carga pendiente». |
| C3 | Alta | Compromisos de sesión guardados como arreglo dentro del documento de la sesión: las actualizaciones simultáneas se pierden. | Corregido: cada compromiso es una tarea en su propio documento, vinculada a la sesión. |
| C4 | Media | Dato de sexo de quien dirige el proyecto (13 de 20 registros), sin finalidad declarada en la herramienta. El principio de minimización de la Ley 19.628 y de la Ley 21.719 apunta a no tratarlo si no se usa. | Corregido: no se migra. Si se necesita para indicadores de género, debe definirse su finalidad y agregarse de forma explícita. |
| C5 | Media | Autoría en texto libre («Registrado por»): no es verificable y cualquiera puede escribir otro nombre. | Corregido: `autorId` automático desde la identidad del entorno y historial de cambios. El texto anterior se conserva en la descripción migrada. |
| C6 | Media | Catálogo de proyectos fijo en el código, con sobrescrituras en la base: dos fuentes de verdad, y agregar un proyecto exige una versión nueva del código. | Corregido: todos los proyectos viven en la base. |
| C7 | Media | Posición vigente en lista de espera calculada con una regla fija en el código (posición menos 9) para un solo concurso. | Corregido: campo «Posiciones ya activadas» por convocatoria; la migración recupera el valor. |
| C8 | Media | Sin vínculo con el seguimiento de postulaciones: el proyecto adjudicado se digita dos veces y las repostulaciones quedan sin relación. | Corregido: un registro por proyecto en todo el ciclo y campo «Postulación anterior»; la migración detecta repostulaciones por título y las informa para verificar. |
| C9 | Media | Sin validación de tipos ni referencias al guardar (montos, fechas y proyecto asociado). | Corregido: reglas comunes en `src/reglas.js` para formulario, importación y migración. |
| C10 | Media | Eliminación con `confirm()`: el entorno del artefacto puede bloquear los diálogos nativos y entonces la eliminación falla sin aviso. | Corregido: confirmación con segundo clic. Además, no se puede eliminar un proyecto con registros asociados. Prueba e2e. |
| C11 | Baja | Tipografía cargada desde Google Fonts: cada visita informa su IP a un tercero. | Corregido: tipografía del sistema. |
| C12 | Baja | Línea de tiempo con rango fijo 2023–2030: los proyectos fuera de ese rango se recortan. | Corregido: rango calculado desde los datos. |
| C13 | Calidad de datos | 7 de 20 adjudicados sin monto registrado (6 con UNAB como beneficiaria principal) y proyectos vigentes sin obligaciones registradas. | Pendiente: aparecen como avisos en «Datos e historial» para que el equipo los complete. |

## 3. Indicadores

El resumen consolidado incorpora indicadores de ejecución: proyectos en ejecución, monto, obligaciones con plazo superado y vencimientos a 60 días. También incorpora uno de continuidad, la repostulación. Sus fichas, con contrapeso, vías de evasión y decisión asociada, están en `MEJORAS.md` (M5 a M7).

## 4. Verificación

- 14 pruebas de reglas y de migración (`tests/reglas.test.mjs`), con archivos de prueba ficticios que reproducen la forma de ambos artefactos.
- 11 pruebas de interacción en Chromium (`tests/e2e.test.mjs`) con la base compartida simulada. Cubren: base vacía sin siembra; importación válida y rechazada; edición concurrente; eliminación bloqueada; historial con autoría; CSV con fórmulas neutralizadas; texto con etiquetas sin ejecutar; solo lectura; carga pendiente; teclado; vista móvil.
- Migración de los datos reales, ejecutada fuera del repositorio: 0 errores; 54 proyectos, de los cuales 26 vienen de postulaciones y 28 de la cartera (20 adjudicados y 8 en lista de espera), sin códigos duplicados entre fuentes; 12 convocatorias; 27 tareas; 1 repostulación detectada.

## 5. Límites

- Las colecciones de la base de la herramienta de cartera (obligaciones, alertas, riesgos, bitácora, comentarios de lista de espera y sesiones) no están en el archivo HTML. Su migración requiere exportarlas desde el artefacto original (ver README).
- La vigencia de la Ley 21.719 fue postergada al 15-10-2027 por la Ley 21.855 según fuentes secundarias (Garrigues, https://www.garrigues.com/node/16427; Lawwwing, https://lawwwing.com/chile-postergacion-ley-21719-proteccion-datos/). Debe confirmarse en el Diario Oficial antes de citarla en documentos formales.
