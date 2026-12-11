# ADR-0001 · Separar código y datos; datos reales fuera del repositorio

Estado: aceptada · Fecha: 07-12-2026 · El mecanismo de guardado fue reemplazado por ADR-0003 (11-12-2026); la separación de código y datos sigue vigente

## Contexto
El artefacto es un único HTML que contiene estilos, lógica y el estado completo en un bloque `<script type="application/json" id="state">`. El estado incluye datos personales y resultados de concursos de personas identificadas. Versionar ese archivo en GitHub replicaría esos datos fuera del control institucional y en todo el historial de git, del que no se pueden borrar con facilidad.

## Decisión
- El código vive en `src/` dividido en `template.html`, `styles.css`, `reglas.js` (reglas puras, sin DOM) y `app.js`.
- `scripts/build.mjs` compila código y un archivo de datos en un único HTML autocontenido, compatible con el entorno de artefactos (el guardado sigue reemplazando el bloque `id="state"`).
- El repositorio solo contiene datos sintéticos (`data/ejemplo.json`). Los datos reales se trabajan en `data/privado/`, excluida por `.gitignore`, y `dist/` tampoco se versiona.
- `src/reglas.js` es la única fuente de reglas de validación: la usan la página, el script de validación y las pruebas.

## Consecuencias
- Para actualizar el artefacto publicado: extraer el estado vigente, compilar con el código nuevo y publicar (ver README).
- Cualquier cambio en la forma de los datos exige actualizar `reglas.js`, `docs/MODELO-DATOS.md` y las pruebas en el mismo commit.
