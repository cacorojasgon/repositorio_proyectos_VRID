# Despliegue en Vercel por etapas

La conexión se hace en cuatro etapas. Cada una agrega una sola pieza, tiene una verificación propia y se puede revertir sin afectar a las anteriores. La compilación decide el modo de la página con la variable `MODO_DESPLIEGUE` (`auto` por omisión): sin clave pública de Clerk publica la demostración; con ella, la versión conectada al servidor.

La ruta `GET /api/estado` informa en cada etapa qué piezas están configuradas (`base`, `identidad`, `pagina`, `modo`, `entorno`). No pide sesión ni muestra valores; el despliegue queda tras la protección de Vercel.

## Etapa 0. Sitio publicado, sin servicios

- Qué se conecta: solo el repositorio. Sin Neon ni Clerk.
- Qué se ve: la herramienta con los 13 proyectos ficticios de `data/ejemplo.json`, el aviso «Datos de demostración» y el indicador «Modo local: los cambios quedan solo en este navegador».
- Verificación: el despliegue de `main` queda en estado Ready; la página carga sin errores; `/api/estado` responde `base: falta`, `identidad: falta`.
- Riesgo y control: alguien podría cargar datos reales creyendo que se comparten. El aviso y el indicador lo advierten; mantener la protección de Vercel (solo miembros del equipo) mientras dure esta etapa.

## Etapa 1. Base de datos (Neon)

- Qué se conecta: Storage → Neon, región AWS sa-east-1 (São Paulo), con una rama de base de datos por cada vista previa.
- Qué se ve: la página sigue en demostración; la base aún no recibe datos.
- Verificación: `/api/estado` responde `base: conectada`. Si responde `error`, revisar los registros de la función (Logs, filtro `[api]`).
- Reversión: desconectar Neon del proyecto; la página no cambia.

## Etapa 2. Identidad (Clerk), solo lectura

- Qué se conecta: Integrations → Clerk, en Production y Preview. Activar el ingreso con correo institucional o Google.
- Variables: `DOMINIOS_PERMITIDOS=unab.cl`. Aún sin `EDITORES`.
- Qué se ve: al volver a desplegar, la página pide ingresar; quienes entran ven la base vacía y no pueden escribir.
- Verificación: `/api/estado` responde `identidad: configurada` y `pagina: con clave pública de Clerk`; una cuenta de otro dominio recibe «Tu cuenta no pertenece a un dominio autorizado.»
- Reversión: `MODO_DESPLIEGUE=demostracion` y volver a desplegar; la base queda intacta.

## Etapa 3. Edición y carga de datos

- Variables: `EDITORES` con los correos autorizados (o `{"rol": "editor"}` en los metadatos públicos de Clerk) y `MODO_DESPLIEGUE=servidor`, que impide volver sin aviso a la demostración si la clave de Clerk se desconecta.
- Carga: una persona editora importa el consolidado con el botón «Importar JSON» (en el resumen, si la base está vacía, o en «Datos e historial»).
- Verificación: los conteos del tablero coinciden con los del archivo importado; un cambio hecho por una persona aparece en el historial con su nombre y se ve desde otra sesión en menos de 20 segundos.
- Reversión: exportar a JSON antes de cualquier cambio masivo.

## Etapa 4. Producción institucional

- Dominio propio (subdominio de unab.cl) e instancia de producción de Clerk, que lo exige.
- Registro de Neon y Clerk como encargados de tratamiento de datos personales ante la unidad jurídica.
- Respaldo periódico: exportación a JSON programada.
