# ADR-0003 · Una herramienta para todo el ciclo, sobre la base compartida por documento

Estado: aceptada · Fecha: 11-12-2026 · Reemplaza el mecanismo de guardado descrito en ADR-0001

## Contexto
La institución operaba dos artefactos independientes:

- Seguimiento de postulaciones: resultado de cada postulación, lista de espera y acciones de seguimiento. Guardaba el estado completo reemplazando el bloque JSON del HTML publicado, lo que obligaba a resolver borradores locales y conflictos de publicación (hallazgos A1 y A2 de la auditoría del 07-12-2026).
- Cartera de proyectos adjudicados: catálogo de proyectos escrito en el código, con obligaciones, alertas, riesgos, bitácora, lista de espera y sesiones mensuales en la base compartida del entorno de artefactos.

Un mismo proyecto aparecía en ambas sin vínculo: al adjudicarse había que volver a digitarlo, y una repostulación no se relacionaba con su postulación anterior.

## Decisión
1. Un solo registro «proyecto» recorre el ciclo completo: postulación → resultado → ejecución → cierre. El resultado «Adjudicado» lo lleva a la cartera; los campos de ejecución se completan en el mismo registro.
2. Todo se guarda en la base compartida del entorno de artefactos (capacidad `db`), un documento por registro, en ocho colecciones (`convocatorias`, `proyectos`, `tareas`, `obligaciones`, `alertas`, `riesgos`, `bitacora`, `sesiones`) más `historial`.
3. Las acciones de seguimiento y los compromisos de sesión se unifican en `tareas`, cada una como documento propio (antes, los compromisos eran un arreglo dentro de la sesión).
4. Cada escritura guarda `actualizado` y `autorId` (identificador de la persona, capacidad `user`). Los nombres se resuelven al mostrar y no se copian a los datos.
5. El formulario compara `actualizado` al abrir y al guardar: si otra persona cambió el registro, el guardado se rechaza (control optimista).
6. La edición se habilita solo cuando todas las colecciones respondieron y la persona tiene permiso de escritura.
7. La página no siembra datos: la base parte vacía y se carga con el archivo que produce `scripts/migrar.mjs`. Los datos de demostración solo se muestran sin base compartida.

## Alternativas descartadas
- Mantener dos herramientas y enlazarlas por código de proyecto: conserva la doble digitación y dos modelos de guardado.
- Mantener el guardado por publicación del HTML: no escala a varias personas editando y exige un ciclo de extracción, compilación y publicación para cada cambio de datos.

## Consecuencias
- Desaparecen las causas de A1 y A2: no hay borradores locales ni publicación del estado.
- Publicar una versión nueva del código no toca los datos.
- La base compartida pertenece al artefacto: un artefacto nuevo parte con base vacía y requiere importar. Respaldo: «Exportar JSON» en «Datos e historial».
- La migración de los artefactos anteriores requiere sus archivos HTML y, para la cartera, la exportación de su base (ver README).
