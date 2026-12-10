# MAGGYK Android 20.0

Aplicaciones Android para la web publicada de MAGGYK Ticket. Necesitan conexión y Android System WebView actualizado. No contienen usuarios, contraseñas, QR de clientes ni claves de servidor. Los permisos, el local activo, los cobros y el uso de cada QR se comprueban en el servidor.

## Instaladores

| APK | Identificador | Uso |
| --- | --- | --- |
| MAGGYK_Ticket_V20_0.apk | com.maggyk.ticket | Aplicación completa: el propietario registra/configura su negocio y el empleado elige su puesto. |
| MAGGYK_Puerta_V20_0.apk | com.maggyk.ticket.puerta | Abre directamente la activación de puerta. Actualiza la V16.6 sin cambiar de identificador. |
| MAGGYK_Ropero_V20_0.apk | com.maggyk.ticket.ropero | Abre directamente la activación de ropero. Actualiza la V16.6 sin cambiar de identificador. |
| MAGGYK_Personal_V20_0.apk | com.maggyk.ticket.personal | Selector inicial de puerta o ropero; actualiza el instalador Personal anterior. |

La firma debe ser la misma que en versiones anteriores. No se debe desinstalar una aplicación de personal antes de actualizarla, pues se perdería su activación local. Cada móvil se activa con el código que genere el jefe para su local y puesto. La APK no preselecciona ni concede acceso a ningún local.

## Compartir el instalador con empleados

`window.MaggykAndroid.shareApp({puesto:'puerta'})` y `shareApp({puesto:'ropero'})` abren el selector de Android con **el APK firmado que ya está instalado**. También se admite `shareApp()` para que el empleado elija su puesto. El texto adjunto explica qué elegir; no lleva claves, códigos de activación ni datos del negocio.

Esta acción no recibe bytes, rutas, nombres de archivo ni URL desde la web. El proveedor obtiene únicamente `ApplicationInfo.sourceDir` de la propia aplicación, lo expone mediante una URI exacta y concede lectura temporal al destino elegido. No comparte las preferencias, la sesión ni las bases de datos del móvil. Si la instalación está dividida en varios APK, se pide compartir el instalador completo original.

La aplicación completa abre `?v=200`, sin forzar el modo jefe: conserva el modo empleado que se haya elegido en ese móvil. Compartir la completa entrega la misma aplicación completa; el destinatario selecciona Empleado y Puerta/Ropero al abrirla. Los instaladores específicos de puesto siguen abriendo solo su puesto y no se convierten en el otro al compartirlos.

El nombre/diseño del negocio se obtiene de la configuración autenticada del servidor. El instalador conserva el nombre comercial de producto MAGGYK y la misma firma para todos los negocios.

## Correcciones nativas

- Guardar entrada funciona con imágenes PNG de canvas y enlaces `data:` / `blob:`, también si el botón crea un enlace temporal fuera del documento.
- Los tickets PDF se guardan mediante el selector de archivos de Android. Se pueden abrir e imprimir desde la aplicación de PDF del móvil.
- Compartir usa el selector de aplicaciones de Android, incluidos WhatsApp e Instagram si admiten el formato. Una cancelación no se confirma como un envío. La confirmación indica que Android ha seleccionado una aplicación; no demuestra que el destinatario haya recibido el mensaje.
- El acceso nativo utiliza un canal de mensajes limitado a la página HTTPS autorizada y al documento principal; no se expone `addJavascriptInterface` a los marcos de la página.
- Los archivos compartidos tienen permisos temporales de lectura. El proveedor solo admite los PNG/PDF creados para compartir y el instalador propio mediante su URI fija; no permite modificar ni recorrer archivos internos. Las copias temporales antiguas se eliminan al volver a abrir la aplicación.
- Los cuadros de confirmación y los avisos funcionan dentro de la APK. Se detiene la cámara al dejar la aplicación en segundo plano.
- Se muestran errores de conexión y errores HTTP de la página principal, se permite reintentar y se recupera una caída del proceso de renderizado.
- No se permite tráfico HTTP, acceso a archivos del móvil desde la web, contenido mixto ni copias de seguridad de las sesiones.

## Compilar

Se utiliza Android SDK Platform 35, build-tools 35.0.0 y Java 8+ (o ECJ). Configurar mediante variables de entorno:

- `ANDROID_PLATFORM`: ruta a `android.jar`.
- `ANDROID_BUILD_TOOLS`: directorio con `aapt2`, `d8`, `zipalign` y `apksigner`.
- `MGK_KEYSTORE`: ruta a la clave PKCS12 original.
- `MGK_KEY_PASSWORD`: contraseña de la clave; nunca se incorpora al comando ni a los registros.
- `ECJ_JAR`: compilador alternativo cuando no hay `javac`.

Ejecutar `bash android-personal/build-release.sh /ruta/absoluta/salida` para los cuatro APK. Para una variante: `bash android-personal/build.sh /ruta/absoluta/salida puerta` (o `full`, `personal`, `ropero`). La firma original y su contraseña deben conservarse de forma privada, fuera de Git y del paquete que se distribuya a los locales.

El script verifica cada firma y alineación y escribe `SHA256SUMS.txt`. Antes de distribuir, verificar también que las migraciones y la web de la versión se hayan publicado y que las pruebas de aislamiento entre locales, QR únicos, privacidad pública y ropero hayan pasado.

## Validación física

La compilación y los tests automatizados no sustituyen una prueba de cámara, impresión y aplicaciones de mensajería en los móviles reales. Con dos móviles de prueba: instalar/actualizar, activar cada puesto, leer un QR de prueba una vez, comprobar su rechazo al repetir, guardar un PNG/PDF, cancelar y completar el selector de compartir, y entregar una prenda una sola vez. No usar entradas reales para las pruebas.
