# Seguimiento de proyectos I+D UNAB

Herramienta institucional para seguir, en un solo lugar, los proyectos de I+D con participación de la Universidad Andrés Bello durante todo su ciclo:

- Postulación: convocatorias, resultado por proyecto, listas de espera con posición vigente y distancia a la nota de corte, repostulaciones.
- Adjudicación y ejecución: cartera por instrumento y concurso, situación de cada proyecto, plazos, obligaciones, alertas, riesgos y bitácora de gestiones.
- Coordinación: tareas con responsable y fecha, y sesiones mensuales DGI–DITT con sus compromisos.

El mismo código funciona de tres maneras:

- Despliegue propio en Vercel, con Postgres (Neon) e ingreso con Clerk (ADR-0004).
- Artefacto de Claude, con la base compartida del artefacto (ADR-0003).
- Modo local, con los datos en el navegador, para demostración.

En los dos primeros hay control de edición concurrente e historial de cambios con autoría.

> Este repositorio no contiene datos reales. Nombres de personas, resultados y observaciones internas se gestionan fuera del control de versiones (ADR-0001).

## Estructura

```
src/
  template.html   esqueleto de la página
  styles.css      estilos
  reglas.js       esquema, reglas de negocio y validación, sin DOM
  store.js        almacenamiento: base compartida o navegador
  app.js          interfaz
api/
  index.js        función de Vercel: todas las rutas /api/*
servidor/
  nucleo.mjs      rutas, autorización, validación y concurrencia (sin dependencias de plataforma)
  neon.mjs        adaptador de Postgres (Neon)
  clerk.mjs       verificación de sesión y perfiles (Clerk)
  local.mjs       servidor local con Postgres en memoria e identidad simulada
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

## Desplegar en Vercel

La conexión se hace por etapas (demostración, base, identidad y edición), descritas en [docs/DESPLIEGUE-POR-ETAPAS.md](docs/DESPLIEGUE-POR-ETAPAS.md). Sin clave de Clerk la compilación publica la demostración; `MODO_DESPLIEGUE` (`demostracion`, `servidor` o `auto`) fija el modo, y `GET /api/estado` informa qué piezas están conectadas.

Servicios (equipo «UNAB projects» en Vercel):

1. Proyecto de Vercel conectado a este repositorio. Framework Preset «Other»; la configuración se toma de `vercel.json`.
2. Base Postgres: en el proyecto, Storage → Neon (Marketplace). Elegir la región más cercana a São Paulo disponible. Agrega `DATABASE_URL`.
3. Identidad: Integrations → Clerk (Marketplace). Agrega `CLERK_SECRET_KEY` y `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
4. Variables propias, en Settings → Environment Variables:

| Variable | Ejemplo | Uso |
|---|---|---|
| DOMINIOS_PERMITIDOS | unab.cl | Solo correos de estos dominios acceden (separar con comas) |
| EDITORES | correo1@unab.cl,correo2@unab.cl | Pueden editar, además de quienes tengan `rol: "editor"` en Clerk |
| ORIGENES_AUTORIZADOS | https://seguimiento.ejemplo.cl | Opcional: dominios propios desde los que se aceptan sesiones; por omisión, los del despliegue |

5. En Clerk: activar el ingreso con Microsoft o correo y, si el plan lo permite, restringir el registro a @unab.cl. Para dar edición a una persona, agregar en sus metadatos públicos `{"rol": "editor"}`.
6. Volver a desplegar. Con la base vacía, una persona editora importa `data/privado/consolidado.json` desde «Datos e historial».

Si la integración se conectó con un prefijo (por ejemplo `STORAGE_DATABASE_URL`), se reconoce igual; también se acepta `POSTGRES_URL`. Con `MODO_DESPLIEGUE=servidor` y sin la clave pública de Clerk, la compilación falla e indica el entorno de Vercel y los nombres de las variables de Clerk que sí ve, nunca sus valores. Sin `DATABASE_URL` o `CLERK_SECRET_KEY`, la API responde 503 con el motivo.

Para desarrollar sin servicios externos:

```bash
npm run dev:servidor
```

Abre la herramienta en http://localhost:3000 con Postgres en memoria e identidad simulada.

## Publicar como artefacto de Claude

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
