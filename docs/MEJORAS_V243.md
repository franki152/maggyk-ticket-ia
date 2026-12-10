# V243 — Operativa de MAGGYK

Fecha de revisión: 11 de diciembre de 2026, Europe/Madrid.

Esta entrega prioriza el trabajo de MAGGYK: registrar cobros, validar entradas,
gestionar prendas e imprimir consumiciones. La preparación comercial para otros
negocios queda aplazada.

## Cobrar sin duplicar registros

La pantalla conserva una solicitud por cuenta, local y reserva hasta recibir
una respuesta concluyente del servidor. Si se pierde la conexión, conserva
importe, método e identificador; se puede **Comprobar este cobro** o reintentar
la misma operación. Consultar no registra dinero.

El servidor comprueba el importe y el método de cada solicitud y el saldo que
el jefe tenía delante al confirmar. Repetir la misma solicitud devuelve su
resultado sin añadir otro pago. Si otro móvil o una edición cambió el saldo,
devuelve **revisar** sin registrar el importe. Esa resolución permanece ligada
al identificador: una corrección posterior del saldo no reactiva el cobro
rechazado. Hace falta revisar y confirmar una nueva operación.

Un pago confirmado actualiza la pantalla antes de solicitar los resúmenes
auxiliares. Un fallo posterior al actualizar la lista no convierte el cobro
confirmado en un supuesto error. Los intentos interrumpidos de la versión
anterior también se recuperan antes de permitir un cobro nuevo.

Al salir de Modificar o Entradas, se vuelve a consultar la reserva. Así, un
cobro terminado mientras estaba abierta otra pantalla no reaparece con el
saldo anterior. Si esa consulta falla, Volver permite reintentar y conserva
la subvista; los borradores de una edición en curso no se sobrescriben.

La función registra dinero ya recibido; no efectúa cargos bancarios.

## Puerta

- La primera lectura de la cámara se reclama inmediatamente; varias imágenes
  del mismo QR mientras se detiene la cámara generan una sola validación.
- El verde de la entrada anterior desaparece al comenzar otra lectura.
  Durante la petición se muestra **VALIDANDO QR…**.
- La actualización del resumen de reservas no bloquea la siguiente entrada.
  Un resumen antiguo no puede hacer retroceder el contador visible.
- Una respuesta de validación perdida muestra **ACCESO SIN CONFIRMAR**.
  Una respuesta de resumen perdida conserva una admisión ya confirmada.
- Las respuestas de otra sesión o local se descartan.

Se mantiene la regla de MAGGYK: el QR válido permite el acceso aunque exista
saldo pendiente. El impago sólo condiciona la entrega de vales. Un QR utilizado
no autoriza una segunda entrada. El contador mide accesos registrados, no
ocupación actual si no se registran salidas.

## Ropero

Las respuestas de una consulta o entrega anterior ya no sustituyen al siguiente
cliente. Mientras se guarda una prenda, se bloquean los controles que podrían
cambiar su percha o tipo. Salir de la pantalla conserva la solicitud para
recuperar el mismo resguardo sin crear otro registro.

La liberación múltiple no se reactiva por seleccionar otra percha mientras la
operación está pendiente. Su respuesta conserva selecciones nuevas y sólo
retira resguardos de las prendas liberadas. Las operaciones también quedan
ligadas a su sesión, local y vista.

El backend existente mantiene los límites de 1–200 perchas, el uso único de cada
resguardo y la validación del momento de ocupación de una percha. Un resguardo
antiguo no entrega una nueva prenda guardada después en esa percha.

## Impresión

Los nombres largos se distribuyen en hasta dos líneas con tamaño legible.
Los que no caben terminan con puntos suspensivos; la letra ya no se reduce a
tamaños casi invisibles. El nombre del local también respeta el margen de corte.

Se han renderizado y revisado vales de una, dos y tres copas o consumiciones,
con siete tiras en dos páginas, nombres cortos y nombres de hasta 120 caracteres.
El PDF conserva fondo blanco, paneles muy claros, números de entrada y cantidad
exacta de vales. No incorpora QR ni información de pagos al papel.

## Validación y límites

- Pruebas SQL aisladas de cobros: solicitud repetida, datos incompatibles,
  saldo antiguo, revisión permanente, consulta sin escrituras, permisos y
  aislamiento de cuenta/local.
- Pruebas de interfaz con red retrasada, errores y respuestas fuera de orden.
- Pruebas de navegador con vistas de móvil y cámaras simuladas.
- Comprobación de PostgreSQL en el servidor mediante
  `tests/sql/smoke-v243-rollback.sql`: crea un local sintético dentro de una
  transacción y termina con `ROLLBACK`. No escanea QR reales.
- Las huellas de reservas, pagos, entradas, eventos, accesos y ropero fueron
  idénticas antes y después de la migración y de esa comprobación.
- La revisión de seguridad, rendimiento y salud terminó sin nuevos avisos
  de nivel advertencia o crítico.
  Persisten los avisos previos del proyecto; no se presenta esta entrega como
  una certificación de ausencia de riesgos.

Las pruebas de cámara simulan sus callbacks y las de pantalla usan Chromium.
No sustituyen una comprobación física con los móviles y la impresora del local,
ni una prueba de carga con varias conexiones reales.

## Despliegue

La migración local `20261210233704_cobros_confirmados_v243.sql` se aplicó antes
del nuevo frontend. La herramienta de despliegue la registró en el servidor
como `20261210234026_cobros_confirmados_v243`.

Los cambios web de `v15.js`, `mobile.js`, `reservas-editar.js` y `envios.js`
llevan la clave de actualización 243.
La APK V20 carga esta aplicación desde la web con `LOAD_NO_CACHE`; no se ha
modificado su código nativo ni su firma en esta entrega.
