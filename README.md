# MAGGYK Ticket IA

Aplicación de reservas, entradas y ropero con Supabase y GitHub Pages.

## Uso diario

### Jefe

La pantalla **Reservas** muestra tres reservas por página. **Abrir** presenta sus acciones en cuatro pestañas: **Enviar**, **Cobrar**, **Imprimir** y **Más**. La página y la pestaña elegidas se conservan al actualizar.

Para **crear una reserva**, sigue estos tres pasos.

1. Introduce el nombre, la fecha, el número de personas y el horario del evento.
2. En **Consumiciones**, elige **Barra libre** para todo el grupo o reparte de una a tres consumiciones por persona entre las ofertas de copas y de otras bebidas.
3. Revisa el precio, el IVA y el anticipo. Comprueba el total y el saldo pendiente antes de generar los QR.

Con **Barra libre**, ajusta la duración y el precio por persona en el segundo paso. La propuesta inicial es de 3 horas a 55 € por persona antes del IVA. Para introducir una duración en minutos, elige **Otra duración**. La barra libre empieza a la hora del evento en Madrid y puede acabar pasada la medianoche. Por ejemplo, si el evento empieza a las 23:00 y eliges 3 horas, la barra termina a las 02:00.

La entrada digital muestra la duración y conserva el QR de acceso único. En **Imprimir** puedes sacar un pase por persona. Entrégalo una vez cobrada la reserva. El pase sirve durante el horario indicado, sin descontar bebidas. Las personas que añadas después conservan la duración del grupo. Para unir dos reservas de barra libre, ambas deben tener la misma duración.

Volver a la lista conserva el borrador. Una creación confirmada muestra la reserva y sus acciones. El servidor conserva la protección frente a crear dos lotes al repetir una solicitud tras un problema de conexión.

En **Enviar**, se comparte el enlace privado de reparto con la persona responsable. Esta prepara una entrada distinta para cada invitado. El envío por Instagram copia el enlace y permite abrir Instagram para pegarlo en el chat; la aplicación no envía mensajes automáticamente.

Cada entrada conserva un único número dentro de su reserva: **001** identifica al responsable y las siguientes son **002, 003…**. El listado, la entrada individual, la imagen QR, puerta y los vales utilizan ese mismo número. Los nombres automáticos antiguos no introducen otra numeración; los nombres asignados a invitados se conservan. La corrección de presentación no reactiva envíos ni cambia los códigos QR. Al volver a abrir un enlace se ve el diseño actualizado; una imagen descargada anteriormente conserva su texto original.

En **Cobrar**, se registra únicamente el importe efectivamente recibido. La aplicación no realiza cargos. En **Imprimir**, se eligen el primer ticket y la cantidad de personas que se va a imprimir; cada tira contiene sus consumiciones. Los vales impresos y el PDF tienen fondo blanco y no incluyen QR. Se pueden preparar antes de cobrar, pero se entregan cuando el saldo esté liquidado.

**Configuración** reúne activación de móviles, contraseña del responsable, enlace de instalación y gestión de eventos. Las acciones de retirada y eliminación mantienen sus confirmaciones.

### Puerta

El botón **Escanear siguiente QR** está al principio de la pantalla. El resultado identifica el evento y muestra las personas que ya han entrado y las que faltan.

- Un QR válido permite el acceso aunque exista saldo pendiente o el evento no haya comenzado según su horario registrado.
- El saldo pendiente se muestra como aviso para **no entregar vales**; no bloquea la entrada.
- Cada entrada registra un solo acceso. Repetir el QR, una captura o una copia no suma otra persona ni permite otro acceso.
- Las entradas anuladas, los eventos desactivados y los códigos desconocidos se rechazan.
- El contador es acumulado de accesos, no un aforo instantáneo que descuente salidas.

Las reservas aparecen de tres en tres en el móvil de puerta, y de dos en dos cuando el jefe abre esta sección junto a su barra de navegación. Una reserva completa puede retirarse de la lista de ese móvil y recuperarse después; esta acción no borra pagos ni accesos. La consulta manual del código sigue disponible.

### Ropero

Las pestañas **Guardar**, **Recoger** y **Perchas** muestran una tarea cada vez, con el resumen de ocupadas y libres siempre visible.

- **Guardar:** escanear o introducir la percha y guardar la prenda. El resguardo aparece en su propia vista; cerrarlo vuelve al formulario.
- **Recoger:** escanear o consultar manualmente el código del resguardo. Se muestra el número de percha y la prenda, sin generar otro QR. La entrega requiere confirmación del servidor y no se puede repetir.
- **Perchas:** 200 perchas, distribuidas en páginas de 20. La selección de perchas ocupadas se conserva entre páginas y al actualizar; liberar las seleccionadas mantiene la confirmación existente.

Los móviles dedicados abren directamente su puesto después de activar el código de seis cifras. **Responsable** mantiene la comprobación de contraseña para cambiar su configuración.

## Conexión y datos

Las operaciones de acceso, pagos y ropero requieren respuesta del servidor. El diseño compacto no cambia los permisos ni las reglas de validación. Los datos y las sesiones no se guardan en la caché del service worker.

Los enlaces privados de reparto, entradas y resguardos dan acceso a su contenido a quien los tenga. La aplicación impide un segundo uso válido del QR; no puede impedir que otra cámara fotografíe una pantalla o que alguien copie un enlace fuera de la aplicación.

## Desarrollo y comprobación

- `npm ci && npm test`: pruebas de PostgreSQL aislado en memoria y recorridos de interfaz con JSDOM. No acceden a reservas reales.
- `tests/compact-browser-smoke.cjs`: recorridos de navegador a 360 × 740 y 390 × 780, con datos y cámara de prueba. Todas las peticiones se sirven desde el proyecto o se sustituyen; ninguna llega a la base de datos real.
- Para la comprobación visual, disponer de Playwright y ejecutar `MAGGYK_CHROMIUM_PATH=/ruta/a/chromium node tests/compact-browser-smoke.cjs --strict`. El ejecutable es opcional cuando Playwright ya tiene un navegador instalado. `MAGGYK_PREVIEW_DIR` permite cambiar el directorio de capturas.
- `compact.js` organiza las vistas y `compact.css` aplica estilos solo a pantalla, manteniendo las reglas de impresión.
- GitHub Actions ejecuta las pruebas antes de publicar los archivos de la aplicación. Las migraciones SQL y las pruebas no se publican en Pages.

Las migraciones existentes se conservan en `supabase/migrations`. La actualización de presentación compacta V185 no requiere cambios en la base de datos.
