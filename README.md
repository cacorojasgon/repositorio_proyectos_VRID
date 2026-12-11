# Seguimiento de proyectos I+D UNAB

Herramienta institucional para seguir, en un solo lugar, los proyectos de I+D con participación de la Universidad Andrés Bello durante todo su ciclo:

- Postulación: convocatorias, resultado por proyecto, listas de espera con posición vigente y distancia a la nota de corte, repostulaciones.
- Adjudicación y ejecución: cartera por instrumento y concurso, situación de cada proyecto, plazos, obligaciones, alertas, riesgos y bitácora de gestiones.
- Coordinación: tareas con responsable y fecha, y sesiones mensuales DGI–DITT con sus compromisos.

Es una página HTML autocontenida para el entorno de artefactos de Claude. Los datos se guardan en la base compartida del artefacto, un documento por registro, con control de edición concurrente e historial de cambios con autoría (ADR-0003). Fuera de ese entorno funciona en modo local, con los datos en el navegador.

> Este repositorio no contiene datos reales. Nombres de personas, resultados y observaciones internas se gestionan fuera del control de versiones (ADR-0001).

## Estructura

```
src/
  template.html   esqueleto de la página
  styles.css      estilos
  reglas.js       esquema, reglas de negocio y validación, sin DOM
  store.js        almacenamiento: base compartida o navegador
  app.js          interfaz
scripts/
  build.mjs       compila src/ en un HTML autocontenido (con o sin datos de demostración)
  validate.mjs    valida un archivo de datos y lista avisos de calidad
  migracion.mjs   conversión de las herramientas anteriores al modelo actual
  migrar.mjs      línea de comandos de la migración
data/
  ejemplo.json    datos sintéticos (formato de importación)
  privado/        datos reales (excluido por .gitignore)
tests/            pruebas de reglas y migración (node:test) y de interacción (Playwright)
docs/             auditorías, hoja de ruta, modelo de datos y decisiones (ADR)
```

## Desarrollo

Requisitos: Node.js 20 o superior.

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm run check
```

`npm run check` valida los datos de ejemplo, ejecuta las pruebas de reglas y migración, compila `dist/index.html` con la demostración y prueba la interacción en Chromium con una base compartida simulada.

## Publicar la herramienta

1. Compilar la versión sin datos de demostración:

```bash
npm run build:publicar
```

2. Publicar `dist/publicar/index.html` como artefacto nuevo.
3. Declarar las capacidades del artefacto: base de datos, identidad de las personas (perfil) y descargas. En el formato del entorno: `{"db": {}, "user": {"scopes": ["profile"]}, "downloads": true}`.
4. Abrir el artefacto: debe indicar «Datos compartidos con el equipo» y una base vacía.
5. Importar el archivo consolidado (sección siguiente) desde «Datos e historial» → «Importar JSON».
6. Compartir el artefacto solo con el equipo que debe ver los datos.

Las versiones posteriores del código se publican sobre el mismo artefacto y no tocan los datos.

## Migrar las herramientas anteriores

Guardar en `data/privado/` el HTML de cada herramienta anterior y, si está disponible, la exportación de las colecciones de la base de la herramienta de cartera (`obligaciones`, `alertas`, `riesgos`, `bitacora`, `seguimiento`, `proyectos`, `listaespera`, `cartera`), como un JSON con una lista por colección.

```bash
node scripts/migrar.mjs --postulaciones data/privado/postulaciones.html --cartera data/privado/cartera.html --cartera-db data/privado/cartera-db.json
```

El resultado queda en `data/privado/consolidado.json`. El script:

- Une ambas fuentes por código de proyecto y crea las convocatorias a partir de los concursos.
- Convierte roles, notas con coma decimal, fases, comentarios de lista de espera, compromisos de sesión y requisitos.
- Detecta repostulaciones por título entre convocatorias y las informa para verificar.
- No migra el dato de sexo de quien dirige el proyecto (hallazgo C4).
- Valida el resultado con las mismas reglas de la página.

Revisar los avisos antes de importar:

```bash
node scripts/validate.mjs data/privado/consolidado.json
```

## Respaldo

«Datos e historial» → «Exportar JSON» descarga todas las colecciones, incluido el historial. El mismo archivo se puede volver a importar.

## Documentación

- `docs/AUDITORIA-2026-12-07.md`: auditoría del seguimiento de postulaciones.
- `docs/AUDITORIA-CARTERA-2026-12-11.md`: auditoría de la herramienta de cartera y de la consolidación.
- `docs/MEJORAS.md`: hoja de ruta y fichas de indicadores.
- `docs/MODELO-DATOS.md`: colecciones, campos, reglas y correspondencia con las herramientas anteriores.
- `docs/adr/`: decisiones de arquitectura.
- `CHANGELOG.md`: cambios por versión.

## Uso interno

Desarrollo de uso interno de la Dirección General de Investigación y la Dirección de Innovación y Transferencia Tecnológica, Universidad Andrés Bello. Sin licencia de uso para terceros.
