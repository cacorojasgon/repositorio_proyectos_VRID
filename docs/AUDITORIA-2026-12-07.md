# Auditoría técnica y funcional · Seguimiento de postulaciones I+D

Fecha: 07-12-2026 · Objeto: artefacto HTML «Seguimiento postulaciones I+D», versión de datos 03-12-2026 (26 postulaciones, 1 convocatoria, 27 acciones de seguimiento).

## 1. Síntesis

El artefacto cumple su propósito central: consolida en una sola página el resultado institucional de una convocatoria, la lista de espera con su distancia a la nota de corte y las acciones de seguimiento por proyecto. La interfaz es sobria, legible y coherente con la línea gráfica institucional, y el escape de HTML se aplica de forma sistemática a los textos ingresados por personas.

Los riesgos relevantes no están en la presentación sino en tres frentes:

1. Integridad de los datos compartidos. La lógica de borradores locales podía revertir en silencio los cambios guardados por otra persona el mismo día, y el manejo de conflictos de guardado no ofrecía salida.
2. Protección de datos personales. La página embebe nombres de investigadores e investigadoras, resultados no favorables, observaciones internas y nombres del personal revisor; esos datos no deben replicarse en un repositorio de código.
3. Indicadores que pueden inducir conductas no deseadas. La tasa de adjudicación mezclaba postulaciones no enviadas con no adjudicadas, y el contador de acciones pendientes medía registros genéricos sin responsable ni plazo.

La versión del repositorio corrige 15 de los 22 hallazgos; los 7 restantes dependen de decisiones institucionales o de arquitectura y se detallan en `docs/MEJORAS.md`.

## 2. Alcance y método

- Lectura completa del código (205 líneas: estilos, datos JSON embebidos y lógica en JavaScript sin dependencias).
- Revisión en tres frentes: seguridad de bordes de entrada y datos, experiencia de uso y accesibilidad, bugs de estado e interacción.
- Revisión de los indicadores del tablero bajo el criterio de Goodhart: cuando una métrica se vuelve el objetivo, deja de medir lo importante.
- Verificación con evidencia: 10 pruebas unitarias de reglas de negocio y 10 pruebas de interacción real en Chromium con el servicio de guardado simulado (`tests/`). Todas en verde al cierre.

Las referencias a líneas corresponden al archivo original del artefacto, que no se versiona por contener datos personales.

## 3. Hallazgos

Severidad: alta (pérdida o exposición de datos), media (resultado incorrecto, barrera de uso o riesgo explotable con condiciones), baja (defensa en profundidad o pulido).

### Alta

| ID | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| A1 | Un borrador local podía sobrescribir una versión publicada más reciente. La restauración comparaba fechas sin hora (`o.upd>=S.upd`): si otra persona guardaba el mismo día, al recargar se aplicaba el borrador viejo y el siguiente «Guardar» revertía su trabajo sin aviso. | Línea 201 | Corregido: el borrador guarda la huella de la versión sobre la que se hizo y solo se aplica si coincide con la publicada. Si no coincide, se aparta y queda descargable. Prueba e2e «borrador obsoleto». |
| A2 | El conflicto de guardado no tenía salida. El mensaje anunciaba que «la página se recargará», pero no se recargaba; el botón seguía activo y cada reintento repetía el conflicto. Combinado con A1, recargar a mano agravaba el problema. | Línea 198 | Corregido: estado de conflicto explícito, guardado bloqueado, indicación de exportar JSON y recargar. Prueba e2e «conflicto de versiones». |
| A3 | Datos personales y resultados embebidos en el HTML: 24 personas investigadoras identificadas por nombre, 20 resultados de no adjudicación, observaciones internas («se cae postulación…») y nombres del personal revisor. Cualquier persona con acceso al enlace los ve completos y llevarlos a GitHub los replicaría fuera del control institucional. | Línea 98 | Mitigado en el repositorio: los datos reales quedan fuera del control de versiones (`.gitignore`) y se trabaja con datos sintéticos. Abierto: control de acceso del artefacto y base de licitud del tratamiento (ver 5). |

### Media

| ID | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| M1 | Inyección de fórmulas en el CSV. Un título u observación que comience con `=`, `+`, `-` o `@` se ejecuta como fórmula al abrir el archivo en Excel. | Línea 178 | Corregido: prefijo de neutralización. Pruebas unitaria y e2e. |
| M2 | El indicador «mejor posición» mostraba `Infinity` cuando el filtro no incluía proyectos en lista de espera (`Math.min()` de una lista vacía). | Línea 139 | Corregido. Pruebas unitaria y e2e. |
| M3 | La tasa de adjudicación usaba como denominador todas las postulaciones registradas, incluidas las que nunca se enviaron. El registro p9 («se cae postulación, colaborador no firma carta») figura como «No adjudicado». | Líneas 98 y 139 | Corregido en código: nuevo estado «No enviada» y tasa calculada sobre enviadas (ADR-0002). Abierto: reclasificar p9 en los datos. |
| M4 | Accesibilidad: las filas que abren la ficha solo respondían al mouse; el panel lateral no devolvía el foco ni lo retenía; los filtros no anunciaban su estado; el gris de «No adjudicado» y «Completada» con texto blanco tenía contraste 2,5:1, bajo el mínimo 4,5:1 de WCAG 2.2, criterio 1.4.3. | Líneas 17, 64, 135, 159 | Corregido: filas operables con teclado, diálogo con retorno y retención de foco, `aria-pressed`, gris oscurecido a 4,6:1. Prueba e2e de teclado. |
| M5 | Sin validación de datos. Se aceptaban montos y notas negativos, posiciones no enteras, estados inconsistentes y textos sin límite. | Línea 161 | Corregido: reglas en `src/reglas.js` aplicadas al formulario, al guardar, al importar y en el script de validación; panel «Calidad de datos» con avisos no bloqueantes. |
| M6 | Carga de tipografía desde Google Fonts: transfiere la IP de cada visita a un tercero y probablemente queda bloqueada por la política de seguridad del entorno de artefactos. | Líneas 6-7 | Corregido: se usa la tipografía si está instalada y, si no, la del sistema. |
| M7 | Persistencia atada al entorno de artefactos. Fuera de él, «Guardar» quedaba deshabilitado sin explicación y no existía respaldo exportable de los datos. | Líneas 130, 203 | Corregido: exportar e importar JSON validado, descartar cambios y explicación en el botón. |
| M8 | Sin trazabilidad: no se registra quién cambió qué ni cuándo, salvo la fecha de la última modificación. Para un sistema de gestión documental es una brecha de auditoría. | Línea 129 | Abierto (requiere identidad de usuario; ver MEJORAS). |
| M9 | Las 27 acciones de seguimiento carecen de responsable y fecha de compromiso, y 20 tienen el mismo texto genérico. El indicador «acciones pendientes» cuenta registros, no gestión; la alerta de «vencida» nunca se activa. | Línea 98 | Parcial: el tablero muestra acciones sin responsable y el panel de calidad las cuenta. Abierto: asignación por el equipo. |
| M10 | Calidad de los datos de origen: 9 registros con resultado de concurso sin fecha de envío, 9 registros sin folio (uno de ellos como beneficiaria principal), un rol «Sin información» y un título no registrado. | Línea 98 | Visible en el panel «Calidad de datos». Abierto: depuración por el equipo. |

### Baja

| ID | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| B1 | Identificadores insertados sin escape en atributos `data-*`. No explotable con los datos actuales; defensa en profundidad. | Líneas 145-176 | Corregido. |
| B2 | Clave de almacenamiento local genérica (`panelID26`), compartida por cualquier página del mismo origen. | Línea 129 | Corregido: clave versionada y ligada a la ruta. |
| B3 | Un `#hash` desconocido dejaba la navegación sin pestaña activa. | Línea 112 | Corregido. |
| B4 | El campo «revisora» se almacenaba pero no se mostraba ni se podía editar. | Línea 162 | Corregido: visible como «Revisora DGI», editable, buscable y exportado. |
| B5 | Textos acoplados a una agencia («envío a ANID») y nota explicativa de «Dif. corte» que describía un cálculo distinto del implementado. | Líneas 145, 164 | Corregido. |
| B6 | Las notas se exportaban con punto decimal; en Excel con configuración regional chilena se leen como texto o fecha. | Línea 178 | Corregido: coma decimal. |
| B7 | El HTML que se publica se reconstruye desde `outerHTML` al cargar. Si el entorno inyecta nodos antes del script, se copiarían en cada guardado. | Línea 102 | Abierto: verificar en el entorno de artefactos. |
| B8 | En móvil, los filtros ocupan la primera pantalla completa antes del contenido. | Línea 80 | Abierto. |
| B9 | Cada tecla en la búsqueda vuelve a dibujar la página completa. Sin impacto con 26 registros; relevante sobre 500. | Línea 192 | Abierto, sin urgencia. |

## 4. Indicadores bajo el criterio de Goodhart

| Indicador del tablero | Señal detectada | Mecanismo probable | Ajuste |
|---|---|---|---|
| Tasa de adjudicación | Denominador mezclaba no enviadas con no adjudicadas; sin contrapeso de volumen ni calidad. | Adversarial: con presión sobre la tasa, conviene no registrar o no enviar postulaciones con baja probabilidad. | Calculada sobre enviadas y mostrada junto al número de no enviadas. Ficha completa en MEJORAS. |
| Acciones pendientes / completadas | Acciones plantilla sin responsable ni plazo; contar «completadas» premia cerrar registros. | Adversarial y causal: cerrar una acción no implica reformular ni repostular. | Se reemplaza por «acciones abiertas · sin responsable» como diagnóstico; el resultado se verifica con la tasa de repostulación. |
| Dif. corte en lista de espera | Ordena por diferencias de centésimas. | Regresional: el ruido de evaluación pesa en el borde. | Uso como banda (cerca o lejos del corte), no como ranking interno. |

## 5. Protección de datos personales

- Marco vigente: Ley N° 19.628 sobre protección de la vida privada.
- La Ley N° 21.719, publicada el 13-12-2024, preveía entrar en vigencia el 01-12-2026 (fuente: BCN, balance legislativo de la Ley 21.719). Fuentes posteriores informan que la Ley N° 21.855, publicada el 23-11-2026, posterga esa entrada en vigencia al 15-10-2027 (fuentes: Garrigues; Lawwwing). La fecha debe confirmarse en el Diario Oficial antes de fijar plazos de cumplimiento.
- Con independencia de la fecha, el diseño debe anticipar los principios de finalidad, proporcionalidad, seguridad y responsabilidad: acceso restringido a quienes gestionan el seguimiento, minimización (las observaciones internas no necesitan nombres de terceros), registro de accesos y cambios, y datos reales fuera de servicios no contratados por la institución.

## 6. Verificación

| Comprobación | Resultado |
|---|---|
| `npm run validate` sobre datos de ejemplo y datos reales | 0 errores estructurales; avisos de calidad listados en M9 y M10 |
| `npm test` (reglas) | 10/10 |
| `npm run test:e2e` (Chromium, guardado simulado) | 10/10, sin errores de consola |
| Revisión visual en escritorio (1360 px) y móvil (390 px) | Correcta; B8 observado en móvil |
