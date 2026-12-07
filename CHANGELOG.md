# Cambios

## 0.2.0 · 07-12-2026

Primera versión en repositorio, a partir del artefacto con datos al 03-12-2026. Detalle y evidencia en `docs/AUDITORIA-2026-12-07.md`.

### Corregido
- Un borrador local ya no sobrescribe una versión publicada más reciente; los borradores obsoletos se apartan y quedan descargables (A1).
- El conflicto de guardado bloquea el botón e indica cómo recuperar los cambios (A2).
- El CSV neutraliza fórmulas (M1) y usa coma decimal en las notas (B6).
- «Mejor posición» ya no muestra `Infinity` (M2).
- Filas operables con teclado, diálogo con gestión de foco, filtros con `aria-pressed` y contraste AA en etiquetas grises (M4).
- Validación de formularios, importación y guardado con reglas comunes (M5).
- Identificadores escapados en atributos (B1); clave de almacenamiento local propia (B2); pestañas inválidas en la URL (B3).

### Agregado
- Estado «No enviada» y tasa de adjudicación sobre postulaciones enviadas (ADR-0002).
- Panel «Calidad de datos».
- Exportar e importar JSON; descartar cambios.
- Campo «Revisora DGI» visible y editable.
- Compilación, validación, pruebas y CI.

### Eliminado
- Carga de tipografía desde Google Fonts (M6).
