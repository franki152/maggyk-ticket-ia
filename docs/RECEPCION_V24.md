# V24: reparto y aceptación de entradas

## Qué ve cada persona

El jefe envía el enlace del paquete a la persona responsable. En una reserva nueva, la entrada 001 corresponde a esa persona, lleva su nombre y está incluida en el número contratado. Un paquete de 30 personas contiene su entrada y 29 entradas para invitados.

La responsable abre su entrada y pulsa **Aceptar mi entrada**. Para cada invitado prepara una entrada y envía su enlace individual por WhatsApp, Instagram o el selector de compartir. Después puede pulsar **Ya la he enviado**. El invitado abre el enlace, pulsa **Aceptar mi entrada** y guarda su QR. No necesita registrarse.

El paquete y **Reservas → Abrir → Entradas** muestran los mismos estados:

- **Disponible:** se puede preparar un envío.
- **Preparada:** se abrieron las opciones, sin confirmación de envío.
- **Enviada · Falta aceptación:** la responsable o el jefe han confirmado manualmente el envío.
- **Aceptada:** alguien con el enlace individual pulsó Aceptar mi entrada.
- **Envío anterior sin confirmar:** la versión anterior no dejó una prueba de envío. La responsable puede confirmar expresamente que ya la envió mediante Confirmar envío anterior.
- **QR utilizado:** ya registró un acceso y no se puede reactivar.

**Repartidas** cuenta las entradas con envío confirmado manualmente o con aceptación. Una entrada con ambas evidencias solo se cuenta una vez. **Aceptadas** cuenta exclusivamente la aceptación registrada, incluida la del responsable. Los listados se actualizan cada 15 segundos mientras están visibles y no hay un formulario o un envío en curso.

Pulsar WhatsApp, Instagram, Copiar, Compartir o Guardar no demuestra que un mensaje se haya entregado. La aceptación acredita una acción de quien tiene el enlace; no verifica su identidad ni el estado de entrega de una conversación externa. Una imagen reenviada fuera del enlace tampoco aporta esta confirmación.

## Recuperar una entrada

En el panel del jefe, abrir Entradas, buscar el número, pulsar Revisar y Reactivar envío. La entrada vuelve a estar disponible en el mismo paquete para un nuevo reparto. Esto también permite recuperar la entrada de la persona responsable sin convertirla en entrada de invitado.

Se mantienen el ID, el QR, la invitación, las condiciones comerciales y el historial de acceso. La aceptación corresponde a un intento concreto: al reactivar se invalida la aceptación del intento anterior y se exige una nueva. Un enlace anterior no puede confirmar el intento nuevo. Las copias del mismo QR siguen dando derecho a ese único acceso; reactivar no concede una segunda entrada ni revoca por sí solo una imagen ya guardada.

## Compatibilidad de números y enlaces

En reservas anteriores, la responsable no tenía número y los invitados se numeraban desde 001. Para reservar 001 a la responsable se mueve únicamente la antigua invitación 001 al último número del paquete. Los demás números existentes se conservan. La búsqueda **antes 001** y la referencia original permiten localizar la entrada que cambió de número. Las reservas nuevas empiezan directamente con responsable 001 y los invitados desde 002.

Los números del paquete se guardan por entrada: renombrar o añadir personas no renumera entradas existentes. Al unir reservas, las entradas incorporadas reciben números libres del paquete de destino; sus códigos QR y sus enlaces anteriores se conservan. Los enlaces de una reserva fusionada siguen limitados a sus entradas originales.

Los enlaces individuales anteriores a V24 pueden confirmar su primera recepción al abrirse en la versión nueva. Tras una reactivación, debe usarse el enlace individual recién habilitado en el paquete. No se inventan retrospectivamente confirmaciones de envío ni de recepción.

## Implementación y comprobaciones

La migración `20261210202443_recepcion_entradas_v240.sql` conserva todos los campos originales de las entradas. Crea tablas privadas para los números, el intento de entrega vigente y la auditoría de aceptación. No hay acceso directo de roles públicos a esas tablas. Los listados públicos no exponen pagos, tokens de otras entradas ni facultades de administración.

El identificador del intento viaja en el fragmento del enlace junto a la invitación estable. Consultar es una lectura. Aceptar requiere ese identificador y una solicitud idempotente. Preparar, confirmar y reactivar respetan el bloqueo de la reserva y de la entrada, la revisión del envío y la separación por local. Las entradas usadas, anuladas y las reservas inactivas no admiten una nueva aceptación o reactivación.

Las pruebas nuevas se ejecutan con `npm test` y verifican el flujo real entre DOM y SQL, reintentos, respuestas perdidas, enlaces antiguos, reactivación de responsable, números estables, aislamiento entre locales y acceso único. `tests/sql/smoke-v24-rollback.sql` comprueba el protocolo con datos sintéticos dentro de una transacción que siempre termina en ROLLBACK. `tests/recepcion-browser.cjs` comprueba las pantallas móviles con datos sintéticos y conexiones externas bloqueadas.

La actualización de la interfaz se carga desde la aplicación publicada. El APK V20 conserva su versión y utiliza esta interfaz al abrirse; este cambio no modifica el paquete Android.
