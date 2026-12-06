# MAGGYK TICKET IA — V15

Aplicación privada de emisión y control de entradas con Supabase y GitHub Pages.

## Uso real
1. Accede con la cuenta de administración, crea un evento activo con el aforo y horario correctos.
2. Abre **Crear entradas para un grupo**. Introduce los paquetes, precios finales y el anticipo **ya recibido**. El servidor genera el lote atómicamente.
3. Comparte el enlace privado de reparto únicamente con la persona responsable. Esta asigna un nombre y un teléfono, abre WhatsApp y confirma manualmente que lo envió. La confirmación no es un acuse automático de WhatsApp.
4. El personal selecciona el evento y escanea el QR. Si hay saldo pendiente, **no hay acceso**. Administración registra únicamente el dinero efectivamente recibido (efectivo/tarjeta/transferencia/etc.). No se realiza ningún cargo por la aplicación.
5. Tras liquidar el saldo, se reescanea el QR. El servidor registra un acceso único, y el mismo QR no puede volver a registrar un acceso. El contador de accesos es acumulado, no aforo instantáneo con salidas.
6. Las reservas, saldos y confirmaciones de envío se conservan en el servidor. Las tarjetas individuales consultan el estado actual con su enlace privado.

Rosa y el ropero digital de prueba permanecen separados; no se han importado ni activado reservas reales. Las salidas temporales y definitivas del simulador no están implementadas en producción.

## Desarrollo
- Migración: `supabase/migrations/20261206170000_v15_reservas.sql`, aplicada al proyecto MAGGYK.
- Pruebas SQL: `npm ci && npm test` utiliza PostgreSQL aislado en memoria; no accede a datos reales.
- GitHub Pages publica únicamente `index.html` y `v15.js`.
- Los enlaces de reparto y entrada son credenciales de portador; no deben publicarse en grupos ni reenviarse a terceros. No contienen información personal en la URL.
- Las credenciales de administración no se incluyen en el código. Las claves publishable de Supabase no autorizan funciones de administración.

## App móvil del personal
Instalar desde `/?personal=1` con Chrome (Android) o Safari (iPhone). La app arranca en modo puerta y ropero, sin mostrar administración. Es una restricción de interfaz: para trabajadores se recomienda una cuenta con rol puerta, no compartir la contraseña de administración. Cada teléfono requiere Wi-Fi y credenciales autorizadas, no SIM. El contacto de empresa configurado es +34 627 136 132. Para enviar WhatsApp desde ese número, WhatsApp Business debe estar vinculado al dispositivo; la web no suplanta ni registra números de WhatsApp. Alternativamente, el cliente escanea el resguardo QR desde la pantalla sin WhatsApp.

Ropero real: perchas globalmente únicas, resguardos UUID, consulta y entrega confirmada desde cualquier dispositivo autorizado. La simulación de Rosa permanece independiente. Los datos y sesiones no se almacenan en la caché del service worker. La validación siempre exige conexión de red.



## V16 — revisión previa al 9 de diciembre
- Teléfonos WhatsApp normalizados (+34 para números españoles de nueve cifras); el envío sigue requiriendo confirmación humana.
- Ropero: 200 perchas, contador libres/ocupadas y actualización cada 7 segundos mientras la vista está abierta; cada operación sigue validándose en servidor.
- La instalación de personal rechaza sesiones de administrador: usar una cuenta individual autorizada de puerta.
- Antes del uso real aplicar la nueva migración de límite de perchas en Supabase, verificando registros existentes; no vaciar el ropero.
- El APK piloto previo no acredita que esta versión esté instalada. Esta aplicación es una PWA; el empaquetado Android requiere un APK firmado, identidad de aplicación, verificación de cámara, sesión, enlaces WhatsApp y actualizaciones en dos móviles. No distribuir un APK de depuración como versión definitiva.
- Prueba de aceptación: dos dispositivos con cuentas separadas; QR pendiente debe bloquear, pago confirmado por jefe permite un acceso, segundo acceso bloqueado, consumir hasta agotar saldo, percha duplicada rechazada, resguardo entregado una sola vez, desconectar Wi-Fi y confirmar que no se autoriza ninguna operación. Usar evento de prueba, no reservas de clientes.
