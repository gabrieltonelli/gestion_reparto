# Gestión de Entregas

## Denominaciones

- Nombre largo: Gestión de Entregas
- Nombre corto: Entregas
- Nombre extra corto: GE
- Slogan: Administración de rutas, recorridos y despacho del servicios a domicilio

## Objetivos

- Permitir a empresas de reparto, según el tipo de servicio configurado (reparto de agua, entrega de mercadería, etc), poder administrar su cartera de clientes, ubicaciones de entrega, pagos realizados y pendientes, cambio de somicilio, repartidores, recorridos asignados, tareas programadas, agendas, geolocalizacion en tiempo real, cuenta corriente de clientes, entre otras muchas funciones que hagan facil y automática la tarea de registro y seguimiento.


## Funciones principales

- App de Operario: PWA apta para smartphone para los operarios de reparto con capacidad de registrar su locación en tiempo real, proximidad a destino y recibir el estado en los diferentes puntos de entrega, registrar pagos, etc. Soporte para notificaciones push

- App de Gestión: PWA pensada para la gestión desde una PC, notebook, tablet o PC que permite tener la gestión y configuración del sistema, visualizar geolocalización de operarios, dashboards especificos con graficas para la toma de desiciones de negocio. Soporte de notificaciones Push y emails de informes.
Alta de operarios repartidores, agenda de trabajo, tareas o recorridos asignados. Configuración de puntos de entrega, rutas. Cuenta corriente de clientes. Etc

- App del Cliente: PWA responsiva formulario de pedidos y reclamos accesible mediante QR distinto para cada cliente que permite su identificación univoca, el cual le es entregado tras su alta para recibir cualquier pedido personalizado o reclamo.

## Funciones clave

### App de Gestión

- Dashboard de resumen como vista principal de escritorio al ingresar a la app de gestión
- Gestion de usuarios con emails autorizados y roles (SysAdmins, Administradores, Operarios)
- Login de usuarios mediante Google o email y contraseña, tal como se implementó en C:\Users\gabrielt\Documents\Proyectos\PROPIOS\rsu-manager
- gestion de puntos de despacho
- gestion de agenda de reparto
- gestion de recorridos y asignacion de operarios (muchos a muchos)
- gestion de productos
- gestion de planes y promociones con sus vigencias
- gestion de clientes y planes asignados
- cuenta corriente de clientes y registro de pagos, formas de pago, etc
- visor de geolocalizacion de operarios en tiempo real
- configurar si habilitar o no el envio de geolocalizacion por operario

### App de Operario

- Logín de usuarios mediante Google o por email y contraseña
- Visor de puntos de entrega segun recorridos asignados
- Registro de pagos (incluir anotaciones)
- Envío de geolocalización automática en tiempo real
- Registro de reclamos o solicitudes de clientes

### App de Cliente

- Formulario de registro de solicitudes o reclamos


## Infraestructura y lineamientos de desarrollo

- usar base de datos relacionales a través de un ORM inicialmente conectar con supabase pero mantenerlo agnostico al motor
- no exponer credenciales en el dom que permitan suplantacion de identidad, cambio de roles o saltar validaciones
- implementar lo mejor del proyecto C:\Users\gabrielt\Documents\Proyectos\PROPIOS\rsu-manager
- implementar notificaciones push
- implementar envío de emails mediante configuraciones SMTP como en el proyecto C:\Users\gabrielt\Documents\Proyectos\GestionReclamosWeb
- implementar sistema de auditoria aplicando triggers a las tablas clave que escriban en la tabla auditoria los eventos mas importantes
- minimizar el hardcodeo incorporando env vars cada vez que lo consideres oportuno
- usar monorepo client/server


- documentar el proyecto en README.md y mantenerlo actualizado a medida que se avance en el código y funciones
- mantener un documento manual_usuario_operarios.md y manual_usuario_administradores.md con un lenguaje no tecnico
- implementar playright para test funcionales y capturas de pantallas para la ducumentación
- prepara todo para levantar mediante docker localmente
- prepara todo para ser deployado en netlify con netlify functions y/o lambdas (capa gratuita)
- prepara todo para conectar con github
- nunca olvides mantener las vistas version mobile de forma adecuada
- no olvides incorporar funciones para pasar del modo claro al oscuro
- no olvides el formulario de feedback o sugerencias de la app
- no quiero que la app se despliegue mediante npm run dev desde el root, debe hacerse desde client por un lado y desde server por el otro, con sus respectivos node_modules. No quiero node_modules en el root. Pero recuerda mantener compatibilidad con despliegue en netlify
- env vars con las cuentas de sysadmin
- poder simular el ingreso por bypass usuario para pruebas
- favicon
- aplicacion PWA



