# Versión 20: negocios independientes y modificación de reservas

## Uso

El propietario instala el APK completo, crea una cuenta, confirma su correo y elige el nombre y el diseño de su negocio. La aplicación genera un código de cuenta que se utiliza con la contraseña. El código de cuenta es distinto de los códigos de seis números para activar móviles de empleados.

En Configuración → Móviles → Instalar se comparte el APK instalado cuando está disponible el puente Android V20. En navegador y APK anteriores se comparte el enlace de instalación. Elegir una aplicación del selector de Android no confirma que la transferencia haya llegado al destinatario. Después de instalar, el destinatario elige Empleado y Puerta o Ropero y utiliza un código de activación del jefe.

En Reservas → Abrir → Modificar se puede:

- Cambiar nombre, fecha y horario.
- Añadir personas con su oferta y generar solamente sus nuevas entradas.
- Cambiar precio, consumiciones o ropero de entradas existentes sin sustituir sus QR.
- Corregir el total recibido, con un motivo y registro del ajuste.
- Unir otra reserva revisando antes personas, ofertas e importes.

No se pueden reducir consumiciones por debajo de las utilizadas, retirar un ropero utilizado ni cambiar el tipo de bebida después de consumir. No hay eliminación silenciosa de entradas. Una unión conserva las entradas, sus usos y ambos enlaces: el enlace de la reserva de origen sigue limitado a las personas que ya contenía.

Los enlaces muestran los datos actualizados. Una imagen o un papel que el cliente ya haya guardado no se modifica a distancia; si cambian horario u oferta puede necesitar una copia actualizada. El QR conserva su identidad.

## Despliegue necesario

Aplicar en orden las migraciones locales revisadas:

1. `20261210134501_locales_aislados_v190.sql`
2. `20261210134502_clave_privada_puestos_v190.sql`
3. `20261210151451_negocios_registro_v200.sql`
4. `20261210180712_modificar_reservas_v210.sql`

Actualizar las funciones Edge `mgk-activar-equipo` y `mgk-configurar-personal`, y desplegar `mgk-acceso-negocio`. Las tres realizan su propia comprobación de autorización o contraseña.

Ejecutar los SQL de verificación de `tests/sql/` completos. Los smoke terminan en ROLLBACK y no deben ejecutarse fragmentados. No escanear entradas reales para comprobar la actualización.

Después publicar los archivos estáticos enumerados en `.github/workflows/static.yml`. No publicar claves de firma, carpetas de compilación ni datos de clientes.

**Requisito de registro comercial:** configurar un proveedor de correo para las confirmaciones de los nuevos propietarios. No se debe desactivar la verificación de correo para ocultar un error de envío. Las pruebas aisladas de registro no certifican la entrega real del correo.

## Comprobaciones

`npm test` incluye las pruebas PostgreSQL aisladas de permisos, QR, pagos, ropero, negocios, revisiones y fusiones; pruebas DOM de los flujos y el contrato del puente Android. Las pruebas de navegador comprueban pantallas de 360 × 740 y 390 × 780, cambio entre propietarios y reserva editada.

Las APK conservan la firma original y se verifican sus firmas y alineación. Esta revisión no equivale a una prueba física de cámara, impresión o transferencia entre dos móviles. Las operaciones de acceso y ropero necesitan conexión para comprobar el estado compartido.

Un cambio de cuenta o cierre de sesión recarga el documento y bloquea la vista anterior para evitar que reservas, saldos o perchas permanezcan visibles a otra cuenta.
