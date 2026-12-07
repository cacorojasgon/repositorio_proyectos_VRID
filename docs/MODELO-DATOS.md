# Modelo de datos

El estado es un objeto JSON con cuatro claves. Las reglas ejecutables están en `src/reglas.js` (`validarEstado`).

```
{ "conv": [Convocatoria], "proy": [Postulacion], "acc": [Accion], "upd": "AAAA-MM-DD" }
```

Identificadores (`id`): texto de 1 a 40 caracteres `[A-Za-z0-9_-]`, únicos en todo el estado. Fechas: `AAAA-MM-DD` o vacío. Numéricos: número no negativo o `""`. Textos cortos hasta 200 caracteres; títulos, observaciones, descripciones y notas hasta 2.000.

## Convocatoria (`conv`)
| Campo | Tipo | Descripción |
|---|---|---|
| id | id | |
| nombre | texto | Ej.: «FONIS 2026» |
| agencia, instrumento, periodo | texto | |
| resolucion | texto | Resolución de fallo, vacía si está pendiente |
| cierre | fecha | Cierre de postulación |
| adjTotal, leTotal | número | Totales del concurso (no solo UNAB) |
| corte | número | Nota de corte de referencia |
| nota | texto largo | Notas sobre la convocatoria |

## Postulación (`proy`)
| Campo | Tipo | Descripción |
|---|---|---|
| id | id | |
| conv | id | Debe existir en `conv` |
| folio | texto | Folio de la agencia |
| ir | texto | Investigador/a responsable (dato personal) |
| titulo | texto largo | |
| rol | enum | Beneficiaria principal · Beneficiaria secundaria · Colaboradora · Sin información |
| revisora | texto | Persona de la DGI a cargo de la revisión (dato personal) |
| envio | fecha | Envío a la agencia |
| estado | enum | Adjudicado · Lista de espera · No adjudicado · En evaluación · No enviada |
| posLE | entero ≥ 1 o vacío | Posición en lista de espera |
| nota | número | Nota final |
| monto | número | Monto adjudicado en pesos |
| ranking | texto | Ej.: «General 3» |
| entidades | texto largo | Entidades beneficiarias separadas por «;» |
| obs | texto largo | Observaciones internas: no incluir datos de terceros innecesarios |

## Acción de seguimiento (`acc`)
| Campo | Tipo | Descripción |
|---|---|---|
| id | id | |
| proy | id | Debe existir en `proy` |
| tipo | enum | Ver `ALLT` en `reglas.js` |
| desc | texto largo | Gestión concreta y resultado esperado |
| resp | texto | Responsable |
| fecha | fecha | Fecha de compromiso |
| estado | enum | Pendiente · En curso · Completada |

## Avisos de calidad (no bloquean)
Lista de espera sin posición; posición o monto incompatibles con el estado; adjudicado sin monto; sin nota final; resultado sin fecha de envío; beneficiaria principal con resultado sin folio; observación que sugiere no envío; posición mayor que el total de la lista; folio repetido; acciones abiertas sin responsable o sin fecha.
