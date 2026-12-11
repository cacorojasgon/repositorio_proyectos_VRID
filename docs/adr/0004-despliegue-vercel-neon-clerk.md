# ADR-0004 · Despliegue propio en Vercel con Postgres (Neon) e identidad con Clerk

Estado: aceptada · Fecha: 11-12-2026 · Complementa ADR-0003

## Contexto
La herramienta funciona como artefacto de Claude, con la base compartida y la identidad que ese entorno provee (ADR-0003). Para operarla como sitio institucional propio se necesitan tres piezas que el artefacto entregaba: almacenamiento compartido, identidad de las personas y control de acceso.

## Decisión
1. Hospedaje en Vercel, equipo «UNAB projects». La página se compila igual que para el artefacto, como un único HTML. Una sola función (`api/index.js`) atiende todas las rutas `/api/*`.
2. Datos en Postgres de Neon, conectado desde el Marketplace de Vercel (variable `DATABASE_URL`). Dos tablas: `registros` (colección, id, datos en JSON, `actualizado`, `autor_id`) e `historial`. La función crea el esquema si no existe.
3. Identidad con Clerk, conectado desde el Marketplace (`CLERK_SECRET_KEY` y la clave pública). La página carga el cliente de Clerk desde el dominio de la instancia y envía el token de sesión en cada llamada. El servidor lo verifica y toma la identidad de Clerk, nunca de lo que envíe la página.
4. Autorización en el servidor:
   - `DOMINIOS_PERMITIDOS` limita el acceso a correos de esos dominios.
   - Edita quien tenga `rol: "editor"` en los metadatos públicos de Clerk o figure en `EDITORES`. Las demás personas solo leen.
5. El servidor repite todas las reglas de la página con el mismo `src/reglas.js`: validación, referencias, bloqueo de eliminación y control de edición concurrente. El control es atómico (`UPDATE … WHERE actualizado = base`). La autoría y el historial los escribe el servidor.
6. La página consulta los cambios cada 20 segundos y al volver a la pestaña. Si no hubo cambios, el servidor responde 304.
7. El mismo código sigue sirviendo como artefacto y en modo local: el modo se elige por la configuración incrustada al compilar.
8. Región de funciones `gru1` (São Paulo); la base Neon debe crearse en la región más cercana disponible.

## Alternativas descartadas
- Microsoft Entra ID: requiere el registro de la aplicación por TI UNAB. Se puede incorporar como proveedor de ingreso dentro de Clerk sin cambiar el código.
- Base por documento (por ejemplo, Firestore): agregaría otro proveedor sin ventaja para este volumen.
- Sincronización en tiempo real (websockets): innecesaria para el ritmo de edición del equipo; la consulta periódica es más simple y barata.

## Consecuencias
- Datos personales (nombres de investigadoras e investigadores, resultados, observaciones) quedan en Neon, y los datos de identidad en Clerk, ambos como encargados de tratamiento. Antes de cargar datos reales, revisar sus condiciones con la unidad legal (Ley 19.628 y Ley 21.719).
- Una instancia de producción de Clerk requiere un dominio propio (por ejemplo, un subdominio institucional). Mientras tanto, la instancia de desarrollo funciona en el dominio de Vercel con sus límites.
- El despliegue falla en la compilación si falta la clave pública de Clerk, y la API responde 503 si faltan la base o la clave secreta. No hay modo degradado silencioso.
- `servidor/local.mjs` reproduce la API con PGlite e identidad simulada, para desarrollo y pruebas. La función de producción no acepta esa identidad.

## Nota posterior: conexión por etapas

La compilación en Vercel ya no exige la clave de Clerk: sin ella publica la demostración (datos de ejemplo, solo en el navegador). Así el sitio se verifica antes de conectar Neon y Clerk, y cada servicio se agrega con su propia verificación. `MODO_DESPLIEGUE=servidor` restituye la exigencia una vez en operación. Detalle en `docs/DESPLIEGUE-POR-ETAPAS.md`.
