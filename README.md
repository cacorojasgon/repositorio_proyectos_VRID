# Seguimiento de postulaciones I+D

Panel institucional para seguir las postulaciones a fondos de I+D con participación de la Universidad Andrés Bello: resultado por convocatoria, lista de espera con distancia a la nota de corte, proyectos adjudicados, acciones de seguimiento por proyecto y avisos de calidad de datos.

Es una página HTML autocontenida, sin servidor ni dependencias en tiempo de ejecución. Dentro del entorno de artefactos de Claude puede guardar cambios para todas las personas con acceso; fuera de él funciona con exportación e importación de JSON.

> Este repositorio no contiene datos reales. Los nombres de personas, resultados y observaciones internas se gestionan fuera del control de versiones (ver `docs/adr/0001-separar-codigo-y-datos.md`).

## Estructura

```
src/
  template.html   esqueleto de la página
  styles.css      estilos (tema claro y oscuro)
  reglas.js       reglas de negocio y validación, sin DOM
  app.js          interfaz
scripts/
  build.mjs       compila src/ + datos → un HTML autocontenido
  extract.mjs     extrae el estado JSON de un HTML publicado
  validate.mjs    valida uno o más archivos de estado
data/
  ejemplo.json    datos sintéticos
  privado/        datos reales (excluido por .gitignore)
tests/            pruebas de reglas (node:test) y de interacción (Playwright)
docs/             auditoría, hoja de ruta, modelo de datos y decisiones (ADR)
```

## Uso

Requisitos: Node.js 20 o superior.

```bash
npm install
npx playwright install chromium
npm run check
```

`npm run check` valida los datos de ejemplo, ejecuta las pruebas, compila `dist/index.html` y prueba la interacción en Chromium.

## Actualizar el artefacto publicado con datos reales

1. Descargar el HTML vigente del artefacto en `data/privado/artefacto.html`.
2. Extraer y validar el estado:

```bash
node scripts/extract.mjs data/privado/artefacto.html data/privado/estado.json
```

```bash
node scripts/validate.mjs data/privado/estado.json
```

3. Compilar con el código actual:

```bash
node scripts/build.mjs data/privado/estado.json data/privado/dist/index.html
```

4. Publicar `data/privado/dist/index.html` como nueva versión del artefacto.

Al publicar sobre una versión distinta de la que se extrajo, el entorno de artefactos rechaza el guardado por conflicto; en ese caso, repetir desde el paso 1.

## Documentación

- `docs/AUDITORIA-2026-12-07.md`: hallazgos, severidad, estado y evidencia.
- `docs/MEJORAS.md`: hoja de ruta y fichas de indicadores.
- `docs/MODELO-DATOS.md`: campos, tipos y reglas.
- `docs/adr/`: decisiones de arquitectura.
- `CHANGELOG.md`: cambios por versión.

## Uso interno

Desarrollo de uso interno de la Dirección General de Investigación, Universidad Andrés Bello. Sin licencia de uso para terceros.
