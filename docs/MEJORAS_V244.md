# V244 — Eliminar una entrada individual

Revisión: 11 de diciembre de 2026, Europe/Madrid.

## Uso desde el móvil del jefe

En **Reservas → Abrir → Entradas**, busca el número y pulsa **Revisar →
Eliminar entrada**. La revisión muestra el número, el importe que se descontará,
las entradas activas y los importes total, recibido y pendiente antes y después.
Sólo **Eliminar esta entrada** confirma la operación. Volver o Cancelar no
modifican la reserva.

La misma lista incluye **Leer QR**. La cámara o el código pegado identifican una
entrada de la reserva abierta. Esa consulta no registra un acceso ni utiliza
el QR. La cámara se detiene al encontrar la entrada, salir o cambiar de sesión.

La entrada eliminada aparece como **Anulada** en el historial. Conserva su número,
pero su código deja de permitir el acceso y su enlace individual deja de mostrar
el QR. No puede enviarse ni reactivarse desde el paquete. Las otras entradas
mantienen sus números, códigos, enlaces y estados de entrega. Una entrada nueva
recibe el siguiente número disponible; no reutiliza el número anulado.

## Importe y protección de datos

El servidor resta del total el precio de esa entrada y recalcula el pendiente.
El dinero realmente recibido y los registros de pago se mantienen. La operación
registra quién la realizó, el motivo y los valores anteriores y posteriores.

La anulación individual está disponible para invitados que todavía no hayan
registrado acceso, consumido vales ni utilizado el ropero. La entrada del
responsable se conserva. Si el dinero recibido supera el total resultante, la
pantalla indica el importe que debe revisarse antes de confirmar: no inventa
una devolución ni reduce automáticamente el dinero registrado.

Las confirmaciones comprueban que la reserva siga teniendo los datos revisados.
Si otro móvil modifica el saldo o la entrada, hay que revisar la nueva situación.
Si se pierde una respuesta, el móvil conserva la misma solicitud, motivo y
revisión. Reintentar esa solicitud no vuelve a descontar el precio. Los intentos
pendientes sobreviven a la recarga; una consulta puede confirmar que la entrada
ya quedó anulada.

El acceso requiere el rol de jefe y el local correcto. Buscar un QR de otra
reserva no revela sus datos. Los invitados siguen sin ver importes o estados
de pago. La capacidad física del evento no se reduce al anular una reserva
individual; el contador utiliza las entradas activas.

## Recuento e impresión

El listado del jefe distingue entradas activas y anuladas. Los resúmenes de
reparto, tanto actuales como antiguos, cuentan sólo las entradas activas.

Los vales de consumición excluyen las entradas anuladas. Cuando existen huecos
en la numeración, muestran el número estable, por ejemplo **Entrada 039**, sin
un denominador que pueda resultar contradictorio. Los lotes sin anulaciones
conservan el formato habitual. No se renumera ningún QR ya compartido.

## Validación

- `tests/anular-entrada-v244.test.mjs`: migración sin cambios de datos previos,
  anulación y ajuste de importe, número siguiente, preservación de pagos y
  de otras entradas, reintentos, restricciones y aislamiento de locales.
- `tests/anulacion-persistencia-ui.test.cjs`: recuperación tras recarga,
  respuesta perdida, almacenamiento no disponible, errores definitivos y
  arranque tardío de la cámara.
- `tests/anulacion-browser.cjs`: aplicación en Chromium con datos sintéticos,
  pantallas de 360 × 740 y 390 × 780, consulta por QR, revisión, cancelación,
  reintento, restricciones, actualización del saldo y privacidad pública.
- `tests/v15-ui.test.cjs`: exclusión de vales anulados y conservación del
  número de entrada en PDF, impresión HTML y paquete antiguo.
- `tests/sql/smoke-v244-rollback.sql`: comprobación en PostgreSQL del servidor
  con cuenta y local sintéticos; termina con `ROLLBACK`. Verifica la revisión,
  consulta por QR, anulación, saldo, reintento, auditoría y siguiente número.

La revisión posterior de seguridad, rendimiento y salud completó sus tres
comprobaciones sin nuevos avisos de nivel advertencia o crítico. Permanecen
los avisos previos del proyecto.

Las pruebas de cámara simulan las lecturas. No sustituyen una comprobación
física con los móviles del local.

## Actualización

La migración `20261211095029_anular_entrada_individual_v244.sql` añade las
acciones `preparar_anulacion`, `buscar_qr` y `anular` a la API de edición.
Se aplicó antes del nuevo frontend; el servidor la registró como
`20261211095753_anular_entrada_individual_v244`.
Mantiene la implementación anterior para el resto de acciones y actualiza
también el envoltorio público para que las conexiones reutilizadas vean
las nuevas acciones.

`v15.js`, `envios.js` y `envios.css` llevan la clave de actualización 244.
La APK existente carga esta aplicación web; no cambian su código nativo ni
su firma.
