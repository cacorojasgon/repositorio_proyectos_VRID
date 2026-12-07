# Datos

- `ejemplo.json`: datos sintéticos para desarrollo y pruebas. No corresponden a personas ni proyectos reales.
- `privado/`: datos reales. Esta carpeta está excluida del control de versiones y nunca debe subirse al repositorio.

Para trabajar con datos reales, guarda el HTML del artefacto publicado en `privado/` y ejecuta:

    node scripts/extract.mjs data/privado/artefacto.html data/privado/estado.json
    node scripts/validate.mjs data/privado/estado.json
    node scripts/build.mjs data/privado/estado.json data/privado/dist/index.html
