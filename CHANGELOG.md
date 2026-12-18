# Cambios

## 0.9.0 · 17-12-2026

### Agregado
- Plazos en «Tareas y compromisos»: fecha de ingreso (al crear se propone hoy o la fecha de la sesión), vencimiento del compromiso y fecha de cumplimiento, que se registra al marcar la tarea «Completada» y se borra al reabrirla. El primer vencimiento queda guardado como plazo original, sin edición en el formulario.
- La columna «Plazo» muestra vencimiento, días de atraso, ingreso, días abierta o tiempo de cumplimiento y, si se postergó, el plazo original. Nuevo filtro «Atrasadas».
- Indicador M8 sobre las tareas del filtro: abiertas con plazo vencido y su atraso mediano, tiempo mediano de cumplimiento, completadas dentro del plazo vigente y del original, y tareas reprogramadas. Ficha en `docs/MEJORAS.md`.

### Cambiado
- «Fecha compromiso» pasa a llamarse «Vencimiento del compromiso». Los compromisos sin fecha de ingreso toman la de su sesión; las demás tareas anteriores muestran «Ingreso sin dato» hasta completarla.

## 0.8.0 · 17-12-2026

### Agregado
- La carga masiva por planilla CSV actualiza también los datos de la convocatoria de cada fila: resolución de fallo, nota de corte, totales de adjudicados y de lista de espera, posiciones activadas, cierre y notas de la lista de espera. Un fallo o una activación de lista de espera se carga en un solo paso. Una fila sin ID ni código, solo con la convocatoria, la actualiza sin tocar postulaciones; dos valores nuevos distintos para una misma convocatoria rechazan la planilla.
- La plantilla de carga masiva trae esas columnas, junto con «Adjudicado por activación de lista de espera» y «Resolución de adjudicación».

### Corregido
- La carga masiva quita el apóstrofo con que la exportación CSV neutraliza las celdas que empiezan con «=», «+», «-» o «@»; antes, devolver una planilla sin cambios lo agregaba al texto.

## 0.7.0 · 17-12-2026

### Agregado
- Botón «Carga masiva» en Postulaciones: actualiza o agrega postulaciones con una planilla CSV (correcciones, resoluciones de adjudicación o postulaciones nuevas), muestra cada cambio antes de guardar y rechaza la planilla completa si tiene errores. Desde el mismo botón se importa el archivo JSON y se abren las instrucciones del conversor de la planilla de proyectos.
- Campo «Gestora DITT responsable» en las postulaciones, visible en el listado, la ficha y el CSV. La carga masiva desde la planilla lo completa con un listado de siglas (`--gestoras`).
- Ajustes explícitos en la carga masiva (`--ajustes`): excluir o incluir filas, fijar el estado que resulta de la planilla y la fecha de cierre de la convocatoria, con su motivo en el libro de revisión. Las filas excluidas que ya están en la base se informan para eliminarlas a mano.

### Cambiado
- En el listado de postulaciones la columna «Revisora» pasa a «Rev. DGI». Los CSV de postulaciones y cartera incluyen el ID de cada registro, para poder devolverlos con «Carga masiva».
- El indicador de repostulación del resumen se calcula sobre todas las postulaciones no adjudicadas o en lista de espera, y cuenta también las repostulaciones vinculadas con «Postulación anterior». La carga masiva marca «Sí postuló» en la postulación anterior de cada repostulación que enlaza.
- La carga masiva completa los títulos provisorios del conjunto validado («Título no informado…», «Sin título…») con el título de la planilla.

## 0.6.0 · 17-12-2026

### Agregado
- Carga masiva desde la planilla de proyectos (`scripts/planilla/convertir.py`): convierte las filas SPR y PDC, prioriza el conjunto validado y la hoja Adjudicados, deduplica, enlaza repostulaciones, valida con `src/reglas.js` y genera un libro de revisión con las decisiones y los casos por verificar.
  Acepta un listado de códigos de la agencia (`--codigos`, con columnas opcionales `responsable_unab` y `titulo`) para completar códigos faltantes sin cambiar identificadores y unir filas duplicadas de un mismo proyecto.
  Al completar desde la planilla, «Sin información» y «Sin dato» cuentan como campos vacíos.
  Reconoce los proyectos ya cargados (identificador estable), no sobrescribe sus valores y el archivo a importar lleva solo los registros nuevos o con cambios.
- Pruebas del conversor con datos ficticios (`npm run test:planilla`), también en la integración continua.

### Cambiado
- La integración continua rechaza archivos Excel versionados, igual que los CSV.

## 0.5.1 · 12-12-2026

### Corregido
- El formulario de ingreso no aparecía: la página carga ahora también el paquete de formularios de Clerk (`@clerk/ui`) y lo entrega al cliente. La versión se puede fijar con `CLERK_UI_VERSION` (por omisión, 1).
- Si el formulario de ingreso no puede mostrarse, la página lo informa en lugar de quedar en blanco.
- La política de seguridad admite el script de protección contra bots de Clerk (`cdn.protect.clerk.com`).

### Cambiado
- El formulario de ingreso se muestra en español (traducción es-MX de Clerk, incluida en la página al compilar).

## 0.5.0 · 11-12-2026

### Agregado
- Despliegue por etapas en Vercel: sin clave de Clerk se publica la demostración; `MODO_DESPLIEGUE` fija el modo y `GET /api/estado` informa las piezas conectadas (docs/DESPLIEGUE-POR-ETAPAS.md).

### Cambiado
- README orientado a quienes usan y administran la herramienta.

### Corregido
- Las variables de Clerk y Neon se reconocen aunque la integración de Vercel las haya creado con prefijo; se acepta `POSTGRES_URL` como alternativa a `DATABASE_URL`.
- El error de compilación por falta de la clave pública de Clerk muestra el entorno de Vercel y los nombres (no los valores) de las variables de Clerk disponibles.

## 0.4.0 · 11-12-2026

Despliegue propio en Vercel con datos compartidos (ADR-0004). La herramienta sigue funcionando como artefacto y en modo local.

### Agregado
- API en una función de Vercel (`api/index.js`), con Postgres en Neon e identidad con Clerk.
- Ingreso con Clerk, restricción por dominio de correo y rol de edición por persona.
- Validación, bloqueo de eliminación, control de edición concurrente atómico, autoría e historial en el servidor, con las mismas reglas de la página.
- Servidor local con Postgres en memoria e identidad simulada (`npm run dev:servidor`).
- Pruebas de la API (8) y de la interfaz contra el servidor local (4).

### Cambiado
- Bloqueo de eliminación y resumen de cambios pasan a `src/reglas.js`, para usarlos en la página y en el servidor.
- `vercel.json`: compilación del modo servidor, reescritura de `/api/*`, región São Paulo y política de seguridad de contenido acotada a Clerk.

## 0.3.0 · 11-12-2026

Consolida el seguimiento de postulaciones y la cartera de proyectos adjudicados en una sola herramienta (ADR-0003). Detalle y evidencia en `docs/AUDITORIA-CARTERA-2026-12-11.md`.

### Cambiado
- Un registro por proyecto en todo el ciclo: postulación, resultado, ejecución y cierre. Marcar «Adjudicado» lo lleva a la cartera con fase «Por iniciar».
- Datos en la base compartida del entorno de artefactos, un documento por registro, en lugar del estado JSON dentro del HTML publicado. Desaparecen los borradores locales y los conflictos de publicación (A1, A2).
- Acciones de seguimiento y compromisos de sesión unificados en «Tareas», cada una en su propio documento (C3).
- Roles: «Beneficiaria secundaria» pasa a «Beneficiaria asociada».

### Agregado
- Control de edición concurrente y edición bloqueada hasta que la base responde o si el acceso es de solo lectura (C1, C2).
- Historial de cambios con autoría por identificador de persona (M8, C5).
- Ficha del proyecto con etapas del ciclo, repostulación vinculada, tareas, obligaciones, alertas, bitácora y cambios.
- Vistas: listas de espera con posición vigente, cartera en ejecución, obligaciones, alertas y riesgos, bitácora, sesiones DGI–DITT, convocatorias y requisitos.
- Resumen con indicadores de postulación y de ejecución (fichas M5 a M7).
- Migración de ambas herramientas (`scripts/migrar.mjs`) con detección de repostulaciones.
- Compilación para publicar sin datos de demostración (`npm run build:publicar`).

### Corregido
- Posiciones activadas de la lista de espera como dato de la convocatoria, no regla fija en el código (C7).
- Eliminación sin `confirm()` y bloqueada si el proyecto tiene registros asociados (C10).
- Línea de tiempo con rango calculado desde los datos (C12).

### Eliminado
- Dato de sexo de quien dirige el proyecto (C4).
- `scripts/extract.mjs` y el bloque `id="state"`: ya no se publican datos dentro del HTML.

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
