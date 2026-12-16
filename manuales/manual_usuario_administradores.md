# Manual de Usuario — Administradores y SysAdmins

Bienvenido a **Gestión de Entregas (GE)**, la plataforma diseñada para administrar de forma simple y ordenada las rutas de reparto, clientes, cuentas corrientes, solicitudes y ubicación en vivo de tu equipo de trabajo.

---

## 1. Ingreso al Sistema y Cambio de Tema (Claro / Oscuro)

Al ingresar a la aplicación verás la pantalla de inicio de sesión. Podés entrar con tu **correo electrónico y contraseña**, o con tu cuenta de **Google** si tu empresa la tiene vinculada.

> **Navegación y Perfil:** En la esquina superior izquierda tenés el botón **Menú (sándwich)** para desplegar el menú lateral tipo drawer (que podés volver a cerrar desde el ícono interno del propio panel). En la esquina superior derecha tenés el botón de **Luna / Sol** para alternar entre **Modo Claro** y **Modo Oscuro**, y tu **avatar circular de usuario**, desde donde se despliegan tus datos, **Cambiar contraseña**, **Notificaciones Push**, **Sugerencias y Feedback**, **Vista App Operario** y **Cerrar sesión**.

![Menú lateral tipo drawer abierto](screenshots/drawer-open.png)

![Pantalla de inicio de sesión](screenshots/login.png)

---

## 2. Dashboard Ejecutivo (Vista Principal)

Al ingresar como Administrador o SysAdmin, lo primero que ves es el **Tablero Principal**, donde podés consultar de un vistazo:
- Cantidad de **entregas completadas vs. programadas** del día.
- **Recaudación del día** y saldo pendiente en **Cuenta Corriente**.
- Cantidad de **operarios activos en la calle**.
- **Envases en comodato** en poder de los clientes.
- Gráficos de los últimos 7 días y distribución por forma de pago.
- Panel de **Alertas Inteligentes de Negocio**: avisa automáticamente clientes con saldo alto, productos con stock bajo, planes o promociones próximos a vencer y entregas ausentes/reprogramadas.
- Botón **"Enviar Informe por Email"** para mandar el resumen diario a gerencia.

### Modo Claro
![Dashboard Ejecutivo en Modo Claro](screenshots/dashboard-light.png)

### Modo Oscuro
![Dashboard Ejecutivo en Modo Oscuro](screenshots/dashboard-dark.png)

---

## 3. Gestión de Clientes y Credencial QR Única

En la sección **Clientes y QR**:
1. Podés dar de alta nuevos clientes, indicar su dirección, piso/depto, referencias de llegada y marcar su ubicación exacta haciendo clic en el mapa.
2. Podés asignarle un **Plan o Abono** principal y su **Punto de Despacho** habitual, además de gestionar múltiples asignaciones desde el botón **"Planes / Prod."**:
   - **Múltiples planes (incluso repitiendo el mismo plan)** y **productos individuales con cantidad**.
   - Registro automático de **fecha y hora exacta** en que se realizó cada asignación.
   - **Pausar hasta una fecha** (el sistema omite temporalmente esa asignación al generar agendas y facturar abonos, y podés reanudarla con un clic).
   - **Vencimiento por fecha límite**: si un plan ya posee su propia fecha de vigencia (`vigente_hasta`) y también definís un vencimiento en la asignación, rige automáticamente **la fecha que se cumpla primero**.
3. Tocando el botón **QR** de cada cliente se genera su **Código QR único**. Podés descargarlo como imagen o imprimirlo para entregárselo al cliente (por ejemplo pegado en su dispenser o puerta).
4. Además contás con **"Imprimir Etiquetas QR"** para imprimir en una sola hoja las credenciales QR de toda la cartera de clientes, y **"Exportar CSV"** para abrir la lista en Excel.

![Listado de clientes y modal de QR único](screenshots/clientes-qr.png)

![Gestión de múltiples planes, productos, pausas y vencimientos por cliente](screenshots/clientes-asignaciones.png)

![Grilla imprimible de etiquetas QR](screenshots/etiquetas-qr.png)

---

## 4. Recorridos y Asignación de Operarios (Muchos a Muchos)

En **Recorridos (M:N)** podés armar las rutas de trabajo (por ejemplo *Ruta Centro* o *Ruta Palermo*):
- Elegís qué **operarios** pueden cubrir cada recorrido (podés asignar varios operarios a un mismo recorrido y un mismo operario puede participar en varios recorridos).
- Seleccionás y ordenás las **paradas de clientes** que integran la ruta.
- Con el botón **"Optimizar Orden"**, el sistema reordena automáticamente las paradas calculando el recorrido más corto desde el punto de despacho para ahorrar kilómetros y combustible.

![Gestión de recorridos y asignación múltiple de operarios](screenshots/recorridos.png)

---

## 5. Agenda de Reparto

En **Agenda Reparto** programás y seguís las salidas de tus repartidores desde dos vistas complementarias:
- **Lista por fechas** y **Calendario mensual**: alterná en la parte superior con un clic. En el modo calendario podés navegar entre meses (**Mes anterior**, **Hoy**, **Mes siguiente**), crear salidas desde cualquier día con **`+`**, y seleccionar una fecha para ver el detalle completo de sus paradas.
- **Programación Cíclica o por Única Vez (estilo Google Calendar)**:
  1. Al tocar **"Programar Salida"**, podés elegir **Cíclica (recurrente)** (opción por defecto) o **Por única vez**.
  2. En modalidad cíclica elegís la **periodicidad** (*Diaria*, *Semanal* por defecto, *Quincenal*, *Mensual* o *Anual*), el intervalo, los días de la semana (`Lun` a `Dom`), la variación mensual/anual (**por número de día** o **por día de la semana en el mes**, por ej. *el 1er lunes de cada mes*) y cómo finaliza (*Sin fecha límite*, *Hasta una fecha* o *Después de N salidas*).
  3. El sistema materializa automáticamente todas las paradas según los planes y productos activos de cada cliente y te permite cancelar futuras salidas de una serie con **"Cancelar serie"**.
- **Resumen Semanal o Mensual a Operarios**: tocando **"Resumen a Operarios"** elegís un operario (o todos) y el período (**Semanal** o **Mensual**), previsualizás sus salidas y paradas y podés enviar el cronograma por **Email**, **Notificación Push** o abrirlo listo para **WhatsApp**.
- En la ejecución diaria ves el estado de cada parada, cuánto se cobró, su **número de recibo y firma digital**, podés reordenar pendientes con **"Optimizar Paradas"** o **Reprogramar** a otra fecha con un clic.

![Agenda diaria de reparto](screenshots/agenda.png)

---

## 6. Cuenta Corriente de Clientes

En **Cuenta Corriente** podés revisar el saldo actualizado de cada cliente y su historial completo de cargos y pagos:
- Tocá **"Registrar Pago / Ajuste"** para cargar un cobro (Efectivo, Transferencia, Mercado Pago, etc.), número de comprobante y observaciones.
- Tocá **"Facturar Abonos del Mes"** para generar en un solo paso los cargos mensuales de todos los clientes con plan activo (sin duplicar si el período ya fue facturado).
- Tocá **"Enviar Resumen"** para enviarle al cliente su estado de cuenta por correo electrónico, o **"Exportar CSV"** para bajar los saldos a Excel.

![Cuenta corriente y movimientos de clientes](screenshots/cuenta-corriente.png)

---

## 6.1 Rendición de Caja y Envases por Jornada

En **Rendiciones Caja** controlás el cierre de cada repartidor al volver del recorrido:
- Ves el **efectivo esperado** según lo cobrado en entregas, los montos **digitales** (Transferencia / Mercado Pago), lo pasado a **Cuenta Corriente** y los **envases entregados vs. devueltos**.
- Tocando **"Cerrar Rendición"**, ingresás el efectivo contado físicamente y el sistema calcula al instante si la caja cuadra o si existe diferencia, dejando todo auditado.

![Rendición diaria de caja y envases](screenshots/rendiciones.png)

---

## 7. Visor de Geolocalización en Tiempo Real y Control de GPS

En **Mapa en Vivo** ves sobre el mapa:
- Los **Puntos de Despacho** (depósitos/plantas).
- Las **paradas del día** diferenciadas por color (verde = entregado, naranja = pendiente).
- La **posición en vivo de cada operario**, su vehículo y la hora de su último reporte.

Desde el panel lateral (y también desde **Usuarios y GPS**), el administrador puede **habilitar o bloquear el envío de geolocalización** de cada operario de manera individual.

![Visor en tiempo real de operarios y entregas](screenshots/mapa-en-vivo.png)

---

## 8. Gestión de Usuarios y Permisos

En **Usuarios y GPS** podés:
- Aprobar cuentas nuevas que solicitaron acceso.
- Asignar roles (**SysAdmin**, **Administrador**, **Operario**).
- Habilitar o deshabilitar el acceso de un usuario.
- Activar o desactivar el permiso de envío GPS por repartidor.
- **Editar datos del operario o usuario** (nombre, email, teléfono, vehículo, rol, estado y GPS) tocando el botón **Editar**.
- **Definir, resetear o generar contraseñas temporales** con el botón **Contraseña**: un Administrador puede hacerlo sobre cualquier operario o cuenta pendiente (y un SysAdmin sobre cualquier rol). Podés copiar la clave o enviarla por correo y exigir que el usuario la cambie por una propia en su próximo ingreso.

![Gestión de usuarios y control de geolocalización](screenshots/usuarios.png)

![Modal para definir o generar contraseña temporal](screenshots/usuarios-password.png)

---

## 9. Solicitudes de Clientes (QR) y Reclamos

En **Solicitudes / QR** recibís todos los pedidos especiales, reclamos y solicitudes de cambio de domicilio enviados tanto por los clientes desde su QR como por los operarios desde la calle.
- Cuando un cliente pide un **Cambio de Domicilio**, contás con el botón **"Aprobar y Actualizar Domicilio"** que actualiza automáticamente la dirección en la ficha del cliente.

![Bandeja de solicitudes, pedidos QR y reclamos](screenshots/solicitudes.png)

---

## 10. Auditoría del Sistema

En **Auditoría** podés consultar quién realizó cada alta, modificación o eliminación en el sistema, desde qué rol y en qué fecha y hora, comparando los datos anteriores y los nuevos.

![Visor de auditoría del sistema](screenshots/auditoria.png)
