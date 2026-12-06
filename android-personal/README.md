# MAGGYK Personal Android
APK nativo de personal (com.maggyk.ticket.personal) que abre la aplicación web publicada en modo personal, con WebView propio y permiso de cámara bajo demanda. Las operaciones y roles se verifican en Supabase, requieren conexión y no se guardan datos de clientes en el APK. El jefe sigue utilizando su instalación actual.
## Compilar
Android SDK 35, build-tools 35.0.0, JDK 8+ o ECJ. Configurar ANDROID_PLATFORM, ANDROID_BUILD_TOOLS, MGK_KEYSTORE, MGK_KEY_PASSWORD; opcional ECJ_JAR si no hay javac. Ejecutar bash android-personal/build.sh con un directorio absoluto de salida. No guardar la clave ni su contraseña en Git.
## Validación
Verificar firma mediante apksigner; antes de uso real instalar en dos dispositivos Android, iniciar sesión con cuentas de puerta, probar cámara, WhatsApp, acceso bloqueado por pago y entrega única del ropero. No compartir la contraseña de administrador. Mantener una copia privada de la clave para actualizar el mismo paquete.
