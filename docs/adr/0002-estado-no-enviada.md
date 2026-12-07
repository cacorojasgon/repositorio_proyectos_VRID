# ADR-0002 · Estado «No enviada» y denominador de la tasa de adjudicación

Estado: aceptada · Fecha: 07-12-2026

## Contexto
Las postulaciones registradas que no llegaron a enviarse (por ejemplo, por falta de una carta de compromiso) se anotaban como «No adjudicado». Eso mezcla dos fallas distintas, una de gestión interna y otra de evaluación externa, e infla el denominador de la tasa de adjudicación.

## Decisión
- Se agrega el estado «No enviada», con acciones sugeridas «Análisis de causa de no envío» y «Apoyo a reformulación».
- La tasa de adjudicación se calcula sobre postulaciones enviadas, y el tablero muestra al lado cuántas no se enviaron para que la reducción del denominador quede a la vista.
- El panel de calidad avisa cuando una observación sugiere que la postulación no se envió pero su estado es otro.

## Consecuencias
- Los datos existentes no se migran automáticamente: la reclasificación la decide el equipo (MEJORAS, acción 1.1).
- El estado «No enviada» puede usarse para mejorar la tasa artificialmente; por eso el número de no enviadas se muestra siempre y la causa debe registrarse (ficha M1).
