# MAGGYK Ticket IA 19.0 — instalación en varios locales

## Qué APK usar

- **MAGGYK_Ticket_V19_0.apk**: aplicación completa para el jefe.
- **MAGGYK_Puerta_V19_0.apk**: móvil de puerta, con apertura directa del escáner.
- **MAGGYK_Ropero_V19_0.apk**: móvil de ropero, con apertura directa de su puesto.
- **MAGGYK_Personal_V19_0.apk**: alternativa con selector de puerta o ropero, para actualizar la antigua aplicación Personal.

La aplicación necesita internet. Las entradas, pagos, prendas y permisos se validan en el servidor. El instalador no lleva cuentas ni claves de acceso.

## Instalar o actualizar

1. Descarga el APK correspondiente y ábrelo en Android.
2. Si Android lo pide, permite instalar desde la aplicación que has usado para descargarlo.
3. En los móviles que ya tengan Puerta o Ropero, instala encima de la versión anterior; no desinstales primero. Se conserva el identificador de aplicación y la firma original.
4. Abre la aplicación. En el móvil del jefe inicia sesión con tu cuenta habitual.

## Preparar un local

Esta sección requiere que la actualización V19 de la web y el servidor esté publicada. El APK por sí solo no crea ni separa los locales.

1. En el móvil del jefe, abre **Configuración → Locales**.
2. Elige un local existente o pulsa **Añadir otro local**, escribe su nombre y pulsa **Crear local**.
3. Comprueba el nombre del local en la cabecera. La aplicación recarga la pantalla al cambiarlo para descartar los datos del local anterior.
4. En **Configuración → Móviles → Contraseña**, guarda una contraseña privada para cada puesto. Sirve para autorizar el cierre o configuración del móvil de personal. No compartas la contraseña de jefe con los empleados.
5. En **Configuración → Móviles → Activar**, elige Puerta o Ropero y genera su código de seis números.
6. Escribe ese código en el móvil del puesto. Es de un solo uso, caduca en dos minutos y vincula el móvil al local desde el que se generó.
7. Repite la activación para cada móvil. Puedes enviar los APK por Bluetooth, compartirlos por Wi-Fi o pasarlos como archivo.

El jefe puede gestionar varios locales con su cuenta. Cada móvil de personal queda fijado al suyo. Esta versión no añade un registro público para nuevos propietarios independientes.

## Reglas que conserva la aplicación

- Un QR válido permite entrar aunque quede dinero pendiente en la reserva; el acceso se suma a su evento.
- Cada QR admite un solo acceso. Repetirlo no vuelve a sumar asistentes.
- Las consumiciones siguen pendientes de entrega hasta completar el pago; el personal conserva ese control.
- Los invitados no ven el importe, el estado del pago ni mensajes de consumiciones pendientes de pago.
- La entrada del responsable forma parte del total: 30 personas son 29 invitados y el responsable.
- El botón **Guardar entrada QR** es grande y visible.
- Las tiras de consumiciones conservan el fondo claro y las cantidades seleccionadas.
- Cada local dispone de sus propias 200 perchas. Un resguardo de otro local no permite entregar una prenda.

## Comprobaciones realizadas

- Pruebas SQL de reservas, pagos, responsable, acceso único y reparto.
- 81 comprobaciones de aislamiento entre locales, sesiones, propietarios y móviles.
- Pruebas de contraseña privada por puesto y local, límites de intentos y cuentas desactivadas.
- 82 vistas de navegador en tamaños 360 × 740 y 390 × 780, sin desbordamientos ni errores JavaScript.
- Descarga PNG de 900 × 1320, privacidad de la entrada y pruebas del contrato JavaScript con Android.
- Compilación, firma, alineación y contenido de los cuatro APK.
- Instalación en Android 35 emulado y actualización compatible de Puerta V16.6 a V19.0.

## Alcance de las pruebas con Android

El emulador sin aceleración de hardware sufrió errores del motor WebView, incluso con una página de control sin el código de MAGGYK. Por ello no se ha completado una prueba nativa de extremo a extremo de cámara, guardado, impresión y mensajería en un teléfono físico. Antes de extender la instalación a todos los móviles, conviene comprobar esas funciones en uno de los dispositivos reales con entradas y prendas de prueba.

Un envío mediante el selector de Android indica que se ha elegido una aplicación; no demuestra que el destinatario haya recibido el mensaje. Instagram también admite copiar el enlace y pegarlo en el chat.
