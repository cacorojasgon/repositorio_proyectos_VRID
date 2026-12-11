# Convenciones del proyecto

## Prohibiciones
- Nunca versionar datos reales: nada en `data/privado/`, ningún CSV o JSON exportado, ningún nombre de persona real ni código de proyecto real en código, pruebas, documentación, issues o commits.
- No usar `innerHTML` con datos sin pasar por `esc()`.
- No duplicar reglas de validación fuera de `src/reglas.js`.
- La página no escribe datos al cargar: nada de datos iniciales en la base compartida (ADR-0003).
- No usar `confirm()`, `alert()` ni `prompt()`: el entorno de artefactos puede bloquearlos.

## Invariantes
- La página compilada es un único HTML autocontenido; los datos viven en la base compartida, un documento por registro (ADR-0003).
- Toda escritura pasa por `Store.save`, `Store.patch`, `Store.remove` o `Store.importar`, que validan, sellan `actualizado` y `autorId` y registran el historial.
- Cambiar la forma de los datos exige actualizar en el mismo commit `src/reglas.js`, `scripts/migracion.mjs`, `docs/MODELO-DATOS.md` y las pruebas.
- Todo indicador nuevo del tablero lleva ficha en `docs/MEJORAS.md` con contrapeso, vías de evasión y decisión asociada.

## Calidad
`npm run check` en verde antes de cada commit. Commits en formato Conventional Commits, en español.
