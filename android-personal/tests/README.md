# Pruebas nativas aisladas

`NativeSmokeInstrumentation.java` se compila en un APK independiente marcado `testOnly`, firmado con la misma clave para poder instrumentar la aplicación de prueba. **No se incluye ni se distribuye con los instaladores.**

Con las variables de compilación del README de Android, ejecutar:

```bash
bash android-personal/tests/build-test.sh /ruta/privada/qa
adb install -r /ruta/MAGGYK_Ticket_V20_0.apk
adb install -r -t /ruta/privada/qa/MAGGYK_QA_ONLY.apk
adb shell am instrument -w -r com.maggyk.ticket.qa/com.maggyk.ticket.qa.NativeSmokeInstrumentation
```

La prueba carga una página sintética sin cuentas ni QR reales. Usa el WebView y el canal nativo del APK de distribución y comprueba:

- Canal de origen autorizado y ausencia del canal en otro origen.
- Escritura PNG, descarga PDF por enlace temporal, MIME y rechazo de PNG no válido.
- Intent de compartir y cancelación sin éxito ficticio.
- URI temporal compartida, lectura del archivo y rechazo de escritura/recorrido de directorios.

Los selectores de Android se interceptan mediante `Instrumentation.ActivityMonitor` para usar un archivo de prueba y simular cancelación; no envían nada a otras aplicaciones. La cámara física, la impresora y la recepción de mensajes en WhatsApp/Instagram requieren móviles reales. No deben presentarse estas pruebas como validación física de esos dispositivos.
