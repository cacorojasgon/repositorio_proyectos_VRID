# Convenciones del proyecto

## Prohibiciones
- Nunca versionar datos reales: nada en `data/privado/`, ningún CSV o JSON exportado, ningún nombre de persona real en código, pruebas, issues o commits.
- No usar `innerHTML` con datos sin pasar por `esc()`.
- No duplicar reglas de validación fuera de `src/reglas.js`.

## Invariantes
- La página compilada es un único HTML autocontenido con un bloque `<script type="application/json" id="state">`; el guardado depende de esa forma.
- Todo indicador nuevo del tablero lleva ficha en `docs/MEJORAS.md` con contrapeso, vías de evasión y decisión asociada.

## Calidad
`npm run check` en verde antes de cada commit. Commits en formato Conventional Commits, en español.
