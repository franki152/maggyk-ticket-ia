# V242 — Reservas claras y ampliaciones por tipo de bebida

## Cambios de uso

- Crear o ampliar una reserva con solo copas, solo otras bebidas o ambos tipos. Los campos de consumiciones y precio de una categoría con cero personas quedan ocultos y deshabilitados.
- En una ampliación, volver atrás, desactivar una categoría y seleccionarla otra vez conserva el precio que se había escrito. El precio cero de una categoría no utilizada se limita a la petición al servidor.
- Buscar reservas por nombre, con o sin tildes; filtrar todas, las de pago pendiente o las que tienen entradas pendientes de aceptación registrada. Se conservan tres tarjetas por página.
- Cada tarjeta muestra entradas activas, aceptaciones registradas y accesos. El detalle distingue **Repartidas**, **Aceptadas** y **Accesos**.
- Consultar la hora de la última lectura, actualizar manualmente y refrescar el listado al volver a la aplicación. Un fallo conserva la última información disponible y muestra que no se ha actualizado.
- Las respuestas tardías respetan los formularios y los importes que se están modificando. Si una tarjeta no recibe los nuevos datos, conserva la hora de las cifras que realmente muestra.
- El filtro **Aceptadas** incluye las entradas aceptadas que ya se han utilizado, tanto en el panel del jefe como en el paquete del responsable. Una entrada anulada queda fuera de ese contador y filtro.

## Significado de los indicadores

| Indicador | Criterio |
| --- | --- |
| Entradas | Entradas de la reserva que no están anuladas. El responsable está incluido. |
| Repartidas | Confirmación manual de envío o aceptación explícita registrada. Una entrada que tiene ambas cuenta una sola vez. |
| Aceptadas | Alguien con el enlace ha pulsado **Aceptar mi entrada**. No equivale a verificar su identidad. |
| Accesos | Entradas utilizadas en puerta. No representa ocupación actual: no se resta una salida en este indicador. |
| Aceptación sin datos | Reserva antigua para la que la respuesta no aporta seguimiento de aceptación; no se presenta un cero supuesto. |

Abrir una entrada, previsualizarla, copiarla, pulsar WhatsApp o Instagram o pulsar Guardar no se convierte automáticamente en una aceptación.

## Ejemplo de ampliación

**Reservas → Abrir → Modificar → Añadir personas**:

1. Personas con copas: **0**.
2. Con otras bebidas: **1**.
3. Bebidas por persona: **2**.
4. Precio de otras bebidas: **15 €**.
5. Revisar y guardar.

La operación añade una entrada al mismo paquete. Conserva los QR, enlaces, números, recibos de aceptación y accesos anteriores. El responsable mantiene su entrada 001, incluida en el total. Un reintento de la misma solicitud no crea una segunda entrada.

## Reglas conservadas

- Un QR válido permite el acceso aunque exista un importe pendiente. La entrega de vales mantiene su control de pago separado.
- Una entrada utilizada no recupera otra admisión por modificar o ampliar la reserva.
- Los invitados siguen sin ver los importes ni el estado de pago.
- Esta versión no añade una migración ni modifica reservas reales durante sus pruebas.
- Los recursos web modificados usan la clave de actualización 242. El contenedor Android V20 sigue cargando la aplicación publicada; no se cambia su identificador ni su firma.

## Verificación realizada

`npm test` pasa con sus 20 scripts: contratos de base de datos en PGlite, interfaz en JSDOM, aislamiento de locales y roles, recepción explícita, reintentos, numeración, acceso de un solo uso y puente Android.

Pruebas nuevas o ampliadas de esta entrega:

- `tests/mejoras-v242.test.mjs`: ampliación de un solo tipo sobre un paquete emitido, con todas las migraciones existentes; compara las entradas anteriores, números, recibos, accesos, auditoría de envíos y pagos.
- `tests/reservas-editar-ui.test.cjs`: campos de categorías no seleccionadas, cantidades inválidas, precio conservado al volver atrás y una única ampliación.
- `tests/v15-ui.test.cjs`: creación con solo copas o solo otras bebidas; el precio seleccionado sigue siendo obligatorio.
- `tests/recepcion-review.test.cjs`: contadores y filtros coinciden con entradas aceptadas, utilizadas y anuladas; una utilizada sigue sin poder compartirse ni reactivarse.
- `tests/resumen-reservas.test.cjs`: búsqueda, filtros, foco, paginación, estados de lectura, respuestas fuera de orden, conservación de borradores y cambio de local.

Pruebas visuales ejecutadas en Chromium a **360 × 740** y **390 × 780**:

- `tests/resumen-reservas-browser.cjs`: 18 vistas de listado, búsqueda, filtros, error y las cuatro pestañas de detalle.
- `tests/categoria-unica-browser.cjs`: 12 vistas de creación y ampliación con una categoría.

Las 30 vistas terminaron sin desbordamientos, controles recortados ni errores de navegador. Se revisaron también las capturas del listado, el detalle y el precio de ampliación. Todas usan datos simulados y bloquean solicitudes reales.

Estas pruebas no sustituyen una comprobación física de cámara, impresora o envío desde un teléfono concreto.
