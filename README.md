# 💧 Gestión de Entregas (GE)

**Entregas** — *Administración de rutas, recorridos y despacho de servicios a domicilio.*

Aplicación web progresiva (**PWA**) desarrollada en arquitectura **Monorepo Desacoplado (`client/` + `server/`, sin `package.json` ni `node_modules` en la raíz)**, pensada para empresas de reparto (por defecto configurada para **Reparto de Agua y Bidones**, adaptable a entrega de mercadería, gas envasado o servicios personalizados).

---

## 🏗️ Arquitectura y Seguridad

1. **Monorepo Independiente (`client/` + `server/`)**:
   - **Sin dependencias en la raíz**: `client/` y `server/` administran cada uno su propio `package.json`, `node_modules` y `.env`.
   - **Backend (`server/`)**: Node.js + Express + **ORM Sequelize** (`DB_DIALECT` configurable: PostgreSQL/Supabase por defecto, compatible con MySQL/MariaDB/SQLite/MSSQL) + Web Push (**VAPID**) + **SMTP** dual (`nodemailer`, patrón `GestionReclamosWeb`) + adaptador `serverless-http` para **Netlify Functions**.
   - **Frontend (`client/`)**: React 18 + Vite + React Router + Leaflet/OpenStreetMap + Recharts + QRCode + **Service Worker (`public/sw.js`)** + **Modo Claro / Oscuro** + menú lateral tipo **drawer bajo ícono sándwich** (con colapso interno), **menú desplegable bajo avatar circular** y scrollbars estilizados.

2. **Seguridad sin Credenciales ni Roles en el DOM**:
   - No se almacenan tokens, contraseñas ni roles en `localStorage`, `sessionStorage` ni atributos del DOM (únicamente `ge_theme` para preferencia visual claro/oscuro y `ge_offline_ops` para cola offline del operario).
   - Autenticación por **Cookie `HttpOnly` firmada criptográficamente** con `JWT`. En cada petición HTTP el backend consulta el usuario y su rol real directamente en la base de datos.
   - **Recordar**: al marcar el check en Login, se emite una cookie `HttpOnly` persistente con renovación deslizante; al reabrir la app (incluso entrando a `/login`), el dispositivo omite la pantalla de ingreso mientras el usuario exista y siga `habilitado = true` en el maestro de usuarios (con validación silenciosa periódica y al recuperar foco/conexión) hasta que haga Logout explícito.
   - **Recordar**: al marcar el check en Login, se emite una cookie `HttpOnly` persistente con renovación deslizante; al reabrir la app (incluso entrando a `/login`), el dispositivo omite la pantalla de ingreso mientras el usuario exista y siga `habilitado = true` en el maestro de usuarios (con validación silenciosa periódica y al recuperar foco/conexión) hasta que haga Logout explícito.
   - **Bypass de pruebas seguro**: activable únicamente en desarrollo cuando `NODE_ENV !== 'production'` y `AUTH_BYPASS_ENABLED=true`. En producción el servidor lo bloquea por completo.

3. **Auditoría Automática por Triggers en PostgreSQL (`public.auditoria`)**:
   - La función PL/pgSQL `public.fn_registrar_auditoria()` y sus triggers sobre las tablas clave registran de forma inmutable cada `INSERT`, `UPDATE` y `DELETE` (excluyendo `password_hash`), capturando usuario, rol, IP y descripción inyectados por `withAudit()`.

---

## 📱 Aplicaciones y Roles

| Módulo / App | Acceso | Funcionalidades Principales |
| :--- | :--- | :--- |
| **App de Gestión** | `sysadmin`, `administrador` (`/gestion`) | Dashboard ejecutivo con gráficos, **Alertas Inteligentes de Negocio** y envío de informe por email; Mapa en vivo de operarios; Gestión de Clientes con **asignación múltiple y repetible de planes/promociones y productos con cantidades (timestamp, pausas temporales hasta fecha y vencimiento por fecha más próxima)**, **Exportación a Excel (.xlsx)** e **Impresión masiva de Etiquetas QR**; Cuenta Corriente, pagos y **Facturación Masiva de Abonos Mensuales** (respetando planes múltiples, pausas y vencimientos); **Rendición Diaria de Caja y Envases**; Recorridos M:N con **Optimizador Geográfico (Km)** y **mapa integrado con trazado de ruta y paradas numeradas**; Agenda de reparto con **programación por única vez o cíclica estilo Google Calendar** (diaria, semanal, quincenal, mensual por día u ordinal, anual), **vista Calendario Mensual** navegable, **envío de resumen semanal o mensual a operarios** (Email, Push y WhatsApp), **Reprogramación de entregas** y **Visor de Recibo/Firma Digital**; Puntos de despacho; Productos (con descuento automático de stock al entregar) y Planes/Promociones con vigencias; Bandeja de solicitudes/reclamos/cambios de domicilio; Usuarios (con **nombre de usuario opcional único** inicializado desde el prefijo del email, permitiendo iniciar sesión por email o usuario), **gestión/reseteo de contraseñas temporales (con cambio obligatorio al ingresar)** y control de habilitación de GPS por operario; Visor de Auditoría; Configuración y Feedback. Modales globales con **bloqueo de scroll del fondo** y cierre exclusivo desde botón. |
| **App de Operario** | `operario` (`/operario`) | PWA mobile-first con soporte **safe-area** y **drawer lateral** (avatar, geolocalización en vivo y feedback): **modal de Carga del Camión y Mi Caja del Día** accesible desde el header, mapa del día con **ruta óptima marcada** (Nearest Neighbor + 2-opt / OSRM), **soporte offline con cola de sincronización automática**, buscador de paradas, envío automático de geolocalización en tiempo real, proximidad en metros, apertura en Google Maps, aviso y envío de comprobante por **WhatsApp**, registro de entrega con envases y **Firma Digital en pantalla** (con **cobro opcional** durante la entrega), **cobro independiente por cliente** y alta de reclamos. |
| **App del Cliente (QR)** | Público vía QR único (`/cliente/:qrToken`) | Portal mobile accesible mediante el QR único entregado al cliente: permite enviar **Pedidos Personalizados**, **Reclamos/Consultas**, **Solicitudes de Cambio de Domicilio** y **consultar el estado de sus últimas solicitudes** sin exponer saldos ni información financiera sensible. |

---

## 🔑 Usuarios Iniciales de Prueba (Datos Semilla)

| Rol | Email | Contraseña |
| :--- | :--- | :--- |
| **SysAdmin** | `sysadmin@entregas.local` | `SysAdmin2026!` |
| **Administrador** | `admin@entregas.local` | `Admin2026!` |
| **Operario 1** | `operario1@entregas.local` | `Operario2026!` |
| **Operario 2** | `operario2@entregas.local` | `Operario2026!` |

> **QR de prueba de cliente**: `/cliente/qr-cli-002-laura-gomez`

---

## ⚙️ Variables de Entorno

- **Backend**: copiar [server/.env.template](file:///c:/Users/gabrielt/Documents/Proyectos/PROPIOS/GestionReparto/server/.env.template) a `server/.env`.
- **Frontend**: copiar [client/.env.template](file:///c:/Users/gabrielt/Documents/Proyectos/PROPIOS/GestionReparto/client/.env.template) a `client/.env`.

Variables destacadas en `server/.env`:
- `DB_DIALECT` (`postgres` por defecto) y `DATABASE_URL`
- `DATABASE_SSL` (`false` en Docker local, `true` en Supabase)
- `EMAILS_SYSADMINS` (lista de correos con rol `sysadmin` automático)
- `AUTH_BYPASS_ENABLED` (`true` solo en desarrollo local; `false` en producción)
- `SESSION_REMEMBER_MAX_AGE_MS` y `SESSION_REMEMBER_RENEW_INTERVAL_MS` (vigencia persistente e intervalo de renovación deslizante al marcar "Recordar")
- `SESSION_REMEMBER_MAX_AGE_MS` y `SESSION_REMEMBER_RENEW_INTERVAL_MS` (vigencia persistente e intervalo de renovación deslizante al marcar "Recordar")
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (generar con `npx web-push generate-vapid-keys`)
- `ALERT_DEBT_THRESHOLD`, `ALERT_LOW_STOCK_THRESHOLD`, `ALERT_PROMO_EXPIRY_DAYS` (umbrales configurables para alertas inteligentes del Dashboard)
- `AGENDA_RECURRENCE_HORIZON_MONTHS`, `AGENDA_RECURRENCE_MAX_OCCURRENCES` (horizonte de meses y tope de salidas generadas en agendas cíclicas sin fecha de fin)
- `SMTP_*`, `ALERTA_SMTP_*`, `EMAIL_TEST_MODE`, `EMAIL_TEST_RECIPIENT`

Variables destacadas en `client/.env`:
- `VITE_DISABLE_GOOGLE_LOGIN` (`true` por defecto para ocultar "Continuar con Google"; poner en `false` si se habilita Google OAuth)
- `VITE_LOGIN_REMEMBER_DEFAULT` (`true` por defecto para dejar preseleccionado "Recordar")
- `VITE_AUTH_REVALIDATE_INTERVAL_MS` (intervalo en ms para validación silenciosa contra `/api/auth/me`)
- `VITE_OSRM_BASE_URL` (servicio OSRM para trazado de ruta vial en el mapa del operario, con fallback automático a ruta directa)
- `VITE_DEV_SERVER_PROXY_TARGET` y `VITE_DEV_SERVER_PROXY_SECURE` (proxy de desarrollo local en Vite)

---

## 🚀 Ejecución Local

### Opción A: Base de datos con Docker + `client` y `server` por separado (Recomendado)

1. Levantar PostgreSQL local con Docker (puerto `5433` para evitar conflictos):
```bash
docker compose up -d db
```
2. **Terminal 1 — Backend (`/server`)**:
```bash
cd server
npm install
npm run migrate   # Crea tablas vía Sequelize, aplica triggers de auditoría y carga datos semilla
npm run seed:demo # (Opcional) Pobla entregas, cobros y formas de pago de los últimos 7 días para demo
npm run dev       # Inicia API Express en http://localhost:4000
```
3. **Terminal 2 — Frontend (`/client`)**:
```bash
cd client
npm install
npm run dev       # Inicia PWA React + Vite en http://localhost:5173
```

### Opción B: Todo el stack en Docker Compose
```bash
docker compose up --build
```

---

## ☁️ Conexión a Supabase y Despliegue (Vercel / Netlify)

1. **Base de datos Supabase**:
   - Actualizar `DATABASE_URL` en `server/.env` (o en las Environment Variables del proveedor) con la cadena del **Session Pooler IPv4** de Supabase y establecer `DATABASE_SSL=true`.
   - Ejecutar `cd server && npm run migrate` para crear tablas, triggers y seed en Supabase.
2. **Vercel (recomendado mediante Vercel Services - Beta)**:
   - El archivo [vercel.json](file:///c:/Users/gabrielt/Documents/Proyectos/PROPIOS/GestionReparto/vercel.json) define dos servicios independientes dentro del monorepo desacoplado (`frontend` en `client/` con Vite y `backend` en `server/` con Express en `src/app.js`), enrutando `/api/*` al backend y `/*` al frontend SPA.
   - En Vercel configurar `framework: services` (o automático vía `vercel.json`), `NODE_ENV=production` y `AUTH_BYPASS_ENABLED=false`.
3. **Netlify**:
   - El archivo [netlify.toml](file:///c:/Users/gabrielt/Documents/Proyectos/PROPIOS/GestionReparto/netlify.toml) instala dependencias por separado en `server/` y `client/`, compila `client/dist` y despliega el backend Express mediante [server/netlify/functions/api.js](file:///c:/Users/gabrielt/Documents/Proyectos/PROPIOS/GestionReparto/server/netlify/functions/api.js) bajo `/api/*`.
   - En Netlify configurar `NODE_ENV=production` y `AUTH_BYPASS_ENABLED=false`.

---

## 🧪 Tests Funcionales con Playwright

Desde la carpeta `client/`:
```bash
cd client
npx playwright install chromium   # Solo la primera vez
npm run test:e2e                  # Ejecuta la suite E2E y genera capturas en docs/screenshots/
```

---

## 📖 Manuales de Usuario

- [Manual de Usuario — Administradores y SysAdmins](file:///c:/Users/gabrielt/Documents/Proyectos/PROPIOS/GestionReparto/docs/manual_usuario_administradores.md)
- [Manual de Usuario — Operarios de Reparto y App del Cliente (QR)](file:///c:/Users/gabrielt/Documents/Proyectos/PROPIOS/GestionReparto/docs/manual_usuario_operarios.md)
