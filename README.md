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
Instalar desde `/?personal=1` con Chrome (Android) o Safari (iPhone). La app arranca en modo puerta y ropero, sin mostrar administración. Es una restricción de interfaz: para trabajadores se recomienda una cuenta con rol puerta, no compartir la contraseña de administración. Cada teléfono requiere Wi-Fi y credenciales autorizadas, no SIM. El contacto de empresa configurado es +34 627 366 132. Para enviar WhatsApp desde ese número, WhatsApp Business debe estar vinculado al dispositivo; la web no suplanta ni registra números de WhatsApp. Alternativamente, el cliente escanea el resguardo QR desde la pantalla sin WhatsApp.

Ropero real: perchas globalmente únicas, resguardos UUID, consulta y entrega confirmada desde cualquier dispositivo autorizado. La simulación de Rosa permanece independiente. Los datos y sesiones no se almacenan en la caché del service worker. La validación siempre exige conexión de red.
