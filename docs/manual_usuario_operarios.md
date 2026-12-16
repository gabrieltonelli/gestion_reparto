# Manual de Usuario — Operarios de Reparto y App del Cliente (QR)

Esta guía explica de forma sencilla cómo usar **Gestión de Entregas (GE)** desde el teléfono celular durante el recorrido diario y cómo funciona el portal QR que utilizan los clientes.

---

## Parte 1: App de Operario (Para Repartidores)

La App de Operario está pensada para usarse cómodamente desde cualquier smartphone e incluso instalarse en la pantalla de inicio como aplicación (**PWA**).

### 1. Ingreso y Pantalla "Mi Ruta"

1. Abrí la aplicación en el celular e ingresá con tu correo y contraseña (o con Google).
   - *Nota:* Si un administrador te asignó una **contraseña temporal**, apenas ingreses el sistema te llevará a una pantalla para que elijas tu contraseña personal definitiva (mínimo 6 caracteres).
2. En la pantalla principal **Mi Ruta** vas a ver:
   - La tarjeta **Hoja de Carga y Mi Caja del Día**, que te muestra qué productos tenés que cargar en el vehículo, cuánto efectivo llevás cobrado en mano, tus cobros digitales y cuántos envases entregaste/recuperaste.
   - Tu **estado de geolocalización en vivo** (indica si Administración tiene habilitado tu seguimiento GPS).
   - Un **buscador rápido** para encontrar enseguida un cliente o dirección.
   - La lista ordenada de **paradas asignadas para hoy**, con la distancia aproximada en metros desde tu ubicación actual.
   - El botón **"Abrir Maps"** para iniciar la navegación con Google Maps y el botón **"WhatsApp"** para avisarle al cliente que estás en camino.
   - Si te quedás sin señal en la calle, el registro se guarda en el teléfono y se sincroniza automáticamente apenas recuperás conexión (**Modo Offline**).

![Pantalla principal de ruta del operario en celular](screenshots/operario-mobile-ruta.png)

---

### 2. Registrar una Entrega (y Cobro Opcional o Independiente)

Registrar una **entrega** y registrar un **cobro** son dos eventos independientes: una entrega no obliga a cobrar en el acto (ideal para clientes con abono mensual o cuenta corriente), aunque si el cliente paga en ese momento podés registrarlo opcionalmente o hacerlo aparte con el botón **Cobrar**.

Cuando llegás al domicilio del cliente:
1. Tocá **"Registrar Entrega"** en la tarjeta del cliente.
2. Elegí el resultado de la visita (**Entregado**, **Cliente ausente** o **Reprogramado**) y el importe de la entrega (podés dejar `0` si es abono prepago).
3. Si trabajás con envases retornables (como bidones o cajones), cargá cuántos **envases entregaste** y cuántos **envases vacíos devolvió** el cliente.
4. Agregá **anotaciones** si hace falta (por ejemplo: *"Dejó 2 vacíos en portería"*) y, si querés conformidad, pedile al cliente que realice su **firma digital** con el dedo en el recuadro blanco.
5. *(Opcional)* Si el cliente también te entrega dinero en esa misma visita, tildá **"Registrar también un cobro en esta visita (opcional)"** para cargar el monto y forma de pago.
6. Tocá **"Confirmar Entrega"**. El sistema actualiza la agenda, descuenta el stock, actualiza la cuenta corriente y genera un **número de recibo** que podés enviarle al cliente por **WhatsApp**.
7. Si cobrás en otro momento o querés registrar solo el pago, tocá el botón **"Cobrar"** de la tarjeta del cliente (o usá la pestaña inferior **Cobros**).

![Modal de registro de entrega en celular](screenshots/operario-mobile-entrega.png)

---

### 3. Navegación Inferior del Celular

En la barra inferior de la pantalla tenés acceso rápido con un toque a 4 secciones:
- **Mi Ruta**: Listado de entregas del día.
- **Mapa**: Mapa interactivo con tu ubicación y tus paradas pendientes/completadas.
- **Cobros**: Para registrar pagos sueltos de clientes que abonan saldos anteriores (incluyendo forma de pago, comprobante y anotaciones).
- **Reclamos**: Para cargar en el momento un reclamo, consulta o pedido especial que te transmita un cliente en la calle.

---

### 4. Modo Claro / Oscuro y Sugerencias

En la barra superior derecha podés:
- Cambiar entre **Modo Claro** (ideal de día al sol) y **Modo Oscuro** (ideal para poca luz).
- Tocar el ícono de **Sugerencias** para enviar comentarios al equipo de administración.

---

## Parte 2: App del Cliente (Acceso por Código QR)

Cada cliente recibe un **Código QR único** al darse de alta. Al escanearlo con la cámara de su celular, el cliente entra directamente a su portal personal **sin necesidad de recordar contraseñas**.

![Portal móvil del cliente mediante código QR](screenshots/cliente-qr-mobile.png)

Desde allí el cliente puede:
1. **Pedido**: Solicitar productos adicionales o un pedido especial fuera de su frecuencia habitual.
2. **Reclamo**: Enviar un aviso si tuvo algún problema con un producto, envase o dispenser.
3. **Domicilio**: Avisar que se muda e indicar su nueva dirección, piso/depto y localidad.

Al enviar el formulario, el cliente recibe un **número de ticket** de confirmación y el equipo de Gestión recibe una notificación al instante. Debajo del formulario, en **Mis Últimas Solicitudes**, el cliente puede consultar en todo momento el estado y la respuesta de sus pedidos o reclamos. Por privacidad, el portal QR nunca muestra saldos ni movimientos financieros.
