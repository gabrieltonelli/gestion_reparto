const bcrypt = require('bcryptjs');
const { withAudit } = require('../config/sequelize');
const { deriveUsernameFromEmail } = require('../utils/username');
const {
  ConfiguracionEmpresa,
  Usuario,
  PuntoDespacho,
  Producto,
  PlanPromocion,
  Cliente,
  Recorrido,
  RecorridoOperario,
  RecorridoCliente,
  AgendaReparto,
  Entrega,
  MovimientoCuentaCorriente,
  SolicitudReclamo,
  UbicacionOperario,
  FeedbackApp,
} = require('../models');

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

async function seedDatabase() {
  const existingConfig = await ConfiguracionEmpresa.findOne();
  if (existingConfig) {
    console.log('[Seed] La base de datos ya contiene datos iniciales. Omitiendo duplicados.');
    return;
  }

  const today = new Date();
  const todayStr = formatDate(today);
  const yesterday = addDays(today, -1);

  await withAudit(
    {
      email: 'sistema@entregas.local',
      rol: 'sistema',
      ip: '127.0.0.1',
      actionDesc: 'Carga inicial de datos semilla (Aguas del Valle - Reparto de Agua)',
    },
    async (transaction) => {
      // 1. Configuración de empresa
      await ConfiguracionEmpresa.create(
        {
          nombre_empresa: process.env.DEFAULT_COMPANY_NAME || 'Aguas del Valle - Gestión de Entregas',
          tipo_servicio: process.env.DEFAULT_SERVICE_TYPE || 'reparto_agua',
          moneda: process.env.DEFAULT_CURRENCY_CODE || 'ARS',
          simbolo_moneda: process.env.DEFAULT_CURRENCY_SYMBOL || '$',
          radio_geocerca_metros: Number(process.env.GEOFENCE_RADIUS_METERS || 250),
          intervalo_gps_segundos: Number(process.env.GPS_POLL_INTERVAL_SECONDS || 15),
          email_informes: process.env.EMAIL_TEST_RECIPIENT || 'gerencia@entregas.local',
          config_extra: {
            permitir_cambio_domicilio_qr: true,
            permitir_pedidos_qr: true,
            dias_reparto: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'],
          },
        },
        { transaction }
      );

      // 2. Usuarios iniciales
      const sysadminHash = await bcrypt.hash('SysAdmin2026!', 10);
      const adminHash = await bcrypt.hash('Admin2026!', 10);
      const operarioHash = await bcrypt.hash('Operario2026!', 10);

      const sysadminEmail = (process.env.EMAILS_SYSADMINS || 'sysadmin@entregas.local')
        .split(',')[0]
        .trim()
        .toLowerCase();

      await Usuario.create(
        {
          email: sysadminEmail,
          username: deriveUsernameFromEmail(sysadminEmail),
          nombre_completo: 'Gabriel SysAdmin',
          telefono: '+54 11 4000-0001',
          password_hash: sysadminHash,
          rol: 'sysadmin',
          habilitado: true,
          geolocalizacion_habilitada: false,
          conectado: false,
        },
        { transaction }
      );

      await Usuario.create(
        {
          email: 'admin@entregas.local',
          username: 'admin',
          nombre_completo: 'Lucía Fernández (Admin)',
          telefono: '+54 11 4000-0002',
          password_hash: adminHash,
          rol: 'administrador',
          habilitado: true,
          geolocalizacion_habilitada: false,
          conectado: false,
        },
        { transaction }
      );

      const operario1 = await Usuario.create(
        {
          email: 'operario1@entregas.local',
          username: 'operario1',
          nombre_completo: 'Carlos Méndez',
          telefono: '+54 11 5501-1020',
          password_hash: operarioHash,
          rol: 'operario',
          habilitado: true,
          geolocalizacion_habilitada: true,
          vehiculo_info: 'Fiorino Blanco · AB-123-CD',
          conectado: true,
          ultima_lat: -34.6012,
          ultima_lng: -58.3845,
          ultima_precision_m: 12,
          ultima_conexion_at: new Date(),
        },
        { transaction }
      );

      const operario2 = await Usuario.create(
        {
          email: 'operario2@entregas.local',
          username: 'operario2',
          nombre_completo: 'Martín Quiroga',
          telefono: '+54 11 5501-3040',
          password_hash: operarioHash,
          rol: 'operario',
          habilitado: true,
          geolocalizacion_habilitada: true,
          vehiculo_info: 'Kangoo Azul · AC-456-EF',
          conectado: true,
          ultima_lat: -34.5895,
          ultima_lng: -58.4122,
          ultima_precision_m: 18,
          ultima_conexion_at: new Date(),
        },
        { transaction }
      );

      // 3. Puntos de despacho
      const pdCentro = await PuntoDespacho.create(
        {
          nombre: 'Planta Central y Depósito Centro',
          direccion: 'Av. Corrientes 1450',
          localidad: 'CABA',
          lat: -34.6039,
          lng: -58.3872,
          telefono: '+54 11 4371-8800',
          horario_atencion: 'Lun a Sáb 07:00 - 18:00',
          es_principal: true,
          activo: true,
        },
        { transaction }
      );

      const pdNorte = await PuntoDespacho.create(
        {
          nombre: 'Base Logística Zona Norte',
          direccion: 'Av. Santa Fe 3620',
          localidad: 'Palermo',
          lat: -34.5844,
          lng: -58.4148,
          telefono: '+54 11 4822-9100',
          horario_atencion: 'Lun a Vie 08:00 - 17:00',
          es_principal: false,
          activo: true,
        },
        { transaction }
      );

      // 4. Productos (Reparto de Agua y Bidones)
      const pBidon20 = await Producto.create(
        {
          sku: 'AGUA-20L',
          nombre: 'Bidón Agua Pura 20L Retornable',
          descripcion: 'Bidón de agua de mesa baja en sodio con envase retornable en comodato.',
          categoria: 'agua_bidon',
          unidad_medida: 'bidón',
          precio_unitario: 4500,
          es_retornable: true,
          stock_disponible: 420,
          activo: true,
        },
        { transaction }
      );

      const pBidon12 = await Producto.create(
        {
          sku: 'AGUA-12L',
          nombre: 'Bidón Agua Pura 12L Retornable',
          descripcion: 'Formato compacto ideal para oficinas pequeñas y hogares.',
          categoria: 'agua_bidon',
          unidad_medida: 'bidón',
          precio_unitario: 3100,
          es_retornable: true,
          stock_disponible: 250,
          activo: true,
        },
        { transaction }
      );

      const pSifonPack = await Producto.create(
        {
          sku: 'SIFON-X6',
          nombre: 'Cajón x6 Sifones de Soda 1.5L',
          descripcion: 'Soda gasificada tradicional en sifones retornables.',
          categoria: 'soda',
          unidad_medida: 'cajón',
          precio_unitario: 4200,
          es_retornable: true,
          stock_disponible: 180,
          activo: true,
        },
        { transaction }
      );

      const pDispenserFC = await Producto.create(
        {
          sku: 'DISP-FC',
          nombre: 'Alquiler Mensual Dispenser Frío/Calor',
          descripcion: 'Dispenser de pie con sanitización trimestral incluida.',
          categoria: 'equipos',
          unidad_medida: 'abono/mes',
          precio_unitario: 18500,
          es_retornable: false,
          stock_disponible: 45,
          activo: true,
        },
        { transaction }
      );

      const pPackBotellas = await Producto.create(
        {
          sku: 'PACK-500ML',
          nombre: 'Pack x12 Botellas 500ml Sin Gas',
          descripcion: 'Botellas descartables ideales para reuniones y eventos.',
          categoria: 'descartables',
          unidad_medida: 'pack',
          precio_unitario: 5800,
          es_retornable: false,
          stock_disponible: 310,
          activo: true,
        },
        { transaction }
      );

      await Producto.create(
        {
          sku: 'BOMB-MAN',
          nombre: 'Dispensador Bomba Manual Universal',
          descripcion: 'Adaptador manual con pico dosificador para bidones de 12L y 20L.',
          categoria: 'accesorios',
          unidad_medida: 'unidad',
          precio_unitario: 7900,
          es_retornable: false,
          stock_disponible: 65,
          activo: true,
        },
        { transaction }
      );

      // 5. Planes y Promociones con vigencias
      const planHogar = await PlanPromocion.create(
        {
          tipo: 'plan',
          nombre: 'Plan Hogar 4 Bidones 20L / Mes',
          descripcion: 'Entrega semanal de 1 bidón de 20L con envase en comodato sin cargo.',
          precio: 16200,
          descuento_porcentaje: 10,
          frecuencia_dias: 7,
          cantidad_incluida: 4,
          producto_id: pBidon20.id,
          vigente_desde: formatDate(addDays(today, -30)),
          vigente_hasta: formatDate(addDays(today, 180)),
          activo: true,
        },
        { transaction }
      );

      const planOficina = await PlanPromocion.create(
        {
          tipo: 'plan',
          nombre: 'Plan Oficina Full (8 Bidones 20L + Dispenser)',
          descripcion: 'Incluye 2 bidones semanales, mantenimiento y sanitización de dispenser.',
          precio: 46500,
          descuento_porcentaje: 15,
          frecuencia_dias: 7,
          cantidad_incluida: 8,
          producto_id: pDispenserFC.id,
          vigente_desde: formatDate(addDays(today, -60)),
          vigente_hasta: formatDate(addDays(today, 365)),
          activo: true,
        },
        { transaction }
      );

      await PlanPromocion.create(
        {
          tipo: 'promocion',
          nombre: 'Promo Verano 2x1 en Cajón de Soda',
          descripcion: 'Descuento especial en cajón de sifones para clientes con abono activo.',
          precio: 6300,
          descuento_porcentaje: 25,
          frecuencia_dias: 15,
          cantidad_incluida: 2,
          producto_id: pSifonPack.id,
          vigente_desde: formatDate(addDays(today, -5)),
          vigente_hasta: formatDate(addDays(today, 25)),
          activo: true,
        },
        { transaction }
      );

      await PlanPromocion.create(
        {
          tipo: 'promocion',
          nombre: 'Promo Lanzamiento Invierno (Vencida)',
          descripcion: 'Promoción histórica ya finalizada para control de vigencias.',
          precio: 12000,
          descuento_porcentaje: 20,
          frecuencia_dias: 14,
          cantidad_incluida: 3,
          producto_id: pBidon12.id,
          vigente_desde: formatDate(addDays(today, -120)),
          vigente_hasta: formatDate(addDays(today, -20)),
          activo: false,
        },
        { transaction }
      );

      // 6. Clientes con QR token único
      const clientesData = [
        {
          codigo_cliente: 'CLI-001',
          qr_token: 'qr-cli-001-estudio-norte',
          nombre_completo: 'Estudio Contable Vidal & Asoc.',
          razon_social: 'Vidal Consultores SRL',
          telefono: '+54 11 4328-1100',
          email: 'recepcion@vidalasoc.com.ar',
          direccion: 'Av. Callao 840',
          localidad: 'Recoleta',
          piso_depto: 'Piso 4 Of. B',
          referencias_entrega: 'Anunciar en portería, ascensor de servicio.',
          lat: -34.5978,
          lng: -58.3924,
          dia_reparto_preferido: 'lunes',
          frecuencia_visita: 'semanal',
          plan_id: planOficina.id,
          punto_despacho_id: pdCentro.id,
          saldo_cuenta_corriente: 18500,
          envases_en_comodato: 4,
        },
        {
          codigo_cliente: 'CLI-002',
          qr_token: 'qr-cli-002-laura-gomez',
          nombre_completo: 'Laura Gómez',
          telefono: '+54 11 5890-2211',
          email: 'laura.gomez@correo.com',
          direccion: 'Paraná 620',
          localidad: 'San Nicolás',
          piso_depto: '3° A',
          referencias_entrega: 'Tocar timbre 3A después de las 9hs.',
          lat: -34.6015,
          lng: -58.3887,
          dia_reparto_preferido: 'lunes',
          frecuencia_visita: 'semanal',
          plan_id: planHogar.id,
          punto_despacho_id: pdCentro.id,
          saldo_cuenta_corriente: 4500,
          envases_en_comodato: 2,
        },
        {
          codigo_cliente: 'CLI-003',
          qr_token: 'qr-cli-003-cafeteria-brava',
          nombre_completo: 'Cafetería Brava',
          razon_social: 'Brava Espresso SAS',
          telefono: '+54 11 4772-9910',
          email: 'compras@cafeteriabrava.com',
          direccion: 'Honduras 4850',
          localidad: 'Palermo',
          piso_depto: 'Local 1',
          referencias_entrega: 'Ingreso por puerta lateral antes de las 11hs.',
          lat: -34.5882,
          lng: -58.4271,
          dia_reparto_preferido: 'martes',
          frecuencia_visita: 'dos_veces_semana',
          plan_id: planOficina.id,
          punto_despacho_id: pdNorte.id,
          saldo_cuenta_corriente: 0,
          envases_en_comodato: 6,
        },
        {
          codigo_cliente: 'CLI-004',
          qr_token: 'qr-cli-004-consultorio-salud',
          nombre_completo: 'Centro Kinesiológico Integral',
          telefono: '+54 11 4801-4433',
          email: 'turnos@kinesiologiaintegral.com',
          direccion: 'Av. Las Heras 2310',
          localidad: 'Recoleta',
          piso_depto: 'PB',
          referencias_entrega: 'Dejar en recepción.',
          lat: -34.5892,
          lng: -58.3979,
          dia_reparto_preferido: 'miercoles',
          frecuencia_visita: 'semanal',
          plan_id: planOficina.id,
          punto_despacho_id: pdCentro.id,
          saldo_cuenta_corriente: 9000,
          envases_en_comodato: 3,
        },
        {
          codigo_cliente: 'CLI-005',
          qr_token: 'qr-cli-005-roberto-sanchez',
          nombre_completo: 'Roberto Sánchez',
          telefono: '+54 11 6112-8877',
          email: 'rsanchez@correo.com',
          direccion: 'Uriburu 1120',
          localidad: 'Recoleta',
          piso_depto: '7° C',
          referencias_entrega: 'Encargado recibe envases si no estoy.',
          lat: -34.5951,
          lng: -58.3972,
          dia_reparto_preferido: 'lunes',
          frecuencia_visita: 'quincenal',
          plan_id: planHogar.id,
          punto_despacho_id: pdCentro.id,
          saldo_cuenta_corriente: 0,
          envases_en_comodato: 2,
        },
        {
          codigo_cliente: 'CLI-006',
          qr_token: 'qr-cli-006-gimnasio-fit',
          nombre_completo: 'Gimnasio Pulso Fit',
          telefono: '+54 11 4778-5500',
          email: 'admin@pulsofit.com.ar',
          direccion: 'Báez 310',
          localidad: 'Las Cañitas',
          piso_depto: 'Local',
          referencias_entrega: 'Acceso rampa vehicular.',
          lat: -34.5736,
          lng: -58.4312,
          dia_reparto_preferido: 'martes',
          frecuencia_visita: 'semanal',
          plan_id: planOficina.id,
          punto_despacho_id: pdNorte.id,
          saldo_cuenta_corriente: 13500,
          envases_en_comodato: 5,
        },
      ];

      const clientes = [];
      for (const c of clientesData) {
        clientes.push(await Cliente.create(c, { transaction }));
      }

      // 7. Recorridos y asignación M:N con Operarios
      const recCentro = await Recorrido.create(
        {
          nombre: 'Ruta Centro - Tribunales y Recoleta',
          descripcion: 'Recorrido matutino para estudios, consultorios y hogares céntricos.',
          zona: 'Centro / Recoleta',
          dia_semana: 'lunes',
          punto_despacho_id: pdCentro.id,
          color_hex: '#0284c7',
          activo: true,
        },
        { transaction }
      );

      const recNorte = await Recorrido.create(
        {
          nombre: 'Ruta Palermo - Las Cañitas',
          descripcion: 'Corredor gastronómico y comercial zona norte.',
          zona: 'Palermo / Cañitas',
          dia_semana: 'martes',
          punto_despacho_id: pdNorte.id,
          color_hex: '#059669',
          activo: true,
        },
        { transaction }
      );

      // Asignación M:N: Carlos titular en Centro y suplente en Norte; Martín titular en Norte y apoyo en Centro
      await RecorridoOperario.bulkCreate(
        [
          { recorrido_id: recCentro.id, operario_id: operario1.id, es_titular: true },
          { recorrido_id: recCentro.id, operario_id: operario2.id, es_titular: false },
          { recorrido_id: recNorte.id, operario_id: operario2.id, es_titular: true },
          { recorrido_id: recNorte.id, operario_id: operario1.id, es_titular: false },
        ],
        { transaction }
      );

      await RecorridoCliente.bulkCreate(
        [
          { recorrido_id: recCentro.id, cliente_id: clientes[0].id, orden: 1, notas_parada: 'Llevar 2 bidones 20L' },
          { recorrido_id: recCentro.id, cliente_id: clientes[1].id, orden: 2, notas_parada: '1 bidón 20L + 1 cajón soda' },
          { recorrido_id: recCentro.id, cliente_id: clientes[3].id, orden: 3, notas_parada: '2 bidones 20L' },
          { recorrido_id: recCentro.id, cliente_id: clientes[4].id, orden: 4, notas_parada: '1 bidón 20L' },
          { recorrido_id: recNorte.id, cliente_id: clientes[2].id, orden: 1, notas_parada: '3 bidones 20L' },
          { recorrido_id: recNorte.id, cliente_id: clientes[5].id, orden: 2, notas_parada: '4 bidones 20L' },
        ],
        { transaction }
      );

      // 8. Agenda de Reparto (Hoy y Ayer)
      const agendaHoyCentro = await AgendaReparto.create(
        {
          fecha: todayStr,
          recorrido_id: recCentro.id,
          operario_id: operario1.id,
          punto_despacho_id: pdCentro.id,
          estado: 'en_curso',
          hora_inicio: '08:00',
          hora_fin: '13:30',
          observaciones: 'Salida puntual con carga completa de 40 bidones.',
        },
        { transaction }
      );

      const agendaHoyNorte = await AgendaReparto.create(
        {
          fecha: todayStr,
          recorrido_id: recNorte.id,
          operario_id: operario2.id,
          punto_despacho_id: pdNorte.id,
          estado: 'en_curso',
          hora_inicio: '08:30',
          hora_fin: '13:00',
          observaciones: 'Refuerzo de cajones de soda.',
        },
        { transaction }
      );

      // Entregas de hoy
      const ent1 = await Entrega.create(
        {
          agenda_id: agendaHoyCentro.id,
          cliente_id: clientes[0].id,
          operario_id: operario1.id,
          orden: 1,
          estado: 'entregado',
          detalle_items: [{ producto_id: pBidon20.id, nombre: pBidon20.nombre, cantidad: 2, precio_unitario: 4500 }],
          monto_total: 9000,
          monto_cobrado: 9000,
          forma_pago: 'transferencia',
          envases_entregados: 2,
          envases_devueltos: 2,
          lat_entrega: -34.5979,
          lng_entrega: -58.3923,
          distancia_destino_m: 14.5,
          anotaciones: 'Pagó por transferencia bancaria en recepción.',
          entregado_at: new Date(),
        },
        { transaction }
      );

      await Entrega.create(
        {
          agenda_id: agendaHoyCentro.id,
          cliente_id: clientes[1].id,
          operario_id: operario1.id,
          orden: 2,
          estado: 'pendiente',
          detalle_items: [
            { producto_id: pBidon20.id, nombre: pBidon20.nombre, cantidad: 1, precio_unitario: 4500 },
            { producto_id: pSifonPack.id, nombre: pSifonPack.nombre, cantidad: 1, precio_unitario: 4200 },
          ],
          monto_total: 8700,
          monto_cobrado: 0,
          envases_entregados: 0,
          envases_devueltos: 0,
          anotaciones: 'Cliente habitual, verificar envases vacíos.',
        },
        { transaction }
      );

      await Entrega.create(
        {
          agenda_id: agendaHoyCentro.id,
          cliente_id: clientes[3].id,
          operario_id: operario1.id,
          orden: 3,
          estado: 'pendiente',
          detalle_items: [{ producto_id: pBidon20.id, nombre: pBidon20.nombre, cantidad: 2, precio_unitario: 4500 }],
          monto_total: 9000,
          monto_cobrado: 0,
        },
        { transaction }
      );

      await Entrega.create(
        {
          agenda_id: agendaHoyCentro.id,
          cliente_id: clientes[4].id,
          operario_id: operario1.id,
          orden: 4,
          estado: 'pendiente',
          detalle_items: [{ producto_id: pBidon20.id, nombre: pBidon20.nombre, cantidad: 1, precio_unitario: 4500 }],
          monto_total: 4500,
          monto_cobrado: 0,
        },
        { transaction }
      );

      const entNorte1 = await Entrega.create(
        {
          agenda_id: agendaHoyNorte.id,
          cliente_id: clientes[2].id,
          operario_id: operario2.id,
          orden: 1,
          estado: 'entregado',
          detalle_items: [{ producto_id: pBidon20.id, nombre: pBidon20.nombre, cantidad: 3, precio_unitario: 4500 }],
          monto_total: 13500,
          monto_cobrado: 13500,
          forma_pago: 'efectivo',
          envases_entregados: 3,
          envases_devueltos: 3,
          lat_entrega: -34.5881,
          lng_entrega: -58.427,
          distancia_destino_m: 12.1,
          anotaciones: 'Abonó efectivo al contado.',
          entregado_at: new Date(),
        },
        { transaction }
      );

      await Entrega.create(
        {
          agenda_id: agendaHoyNorte.id,
          cliente_id: clientes[5].id,
          operario_id: operario2.id,
          orden: 2,
          estado: 'pendiente',
          detalle_items: [{ producto_id: pBidon20.id, nombre: pBidon20.nombre, cantidad: 4, precio_unitario: 4500 }],
          monto_total: 18000,
          monto_cobrado: 0,
        },
        { transaction }
      );

      // Agenda de ayer completada para gráficos históricos
      const agendaAyer = await AgendaReparto.create(
        {
          fecha: formatDate(yesterday),
          recorrido_id: recCentro.id,
          operario_id: operario1.id,
          punto_despacho_id: pdCentro.id,
          estado: 'completada',
          hora_inicio: '08:00',
          hora_fin: '13:10',
        },
        { transaction }
      );

      await Entrega.create(
        {
          agenda_id: agendaAyer.id,
          cliente_id: clientes[0].id,
          operario_id: operario1.id,
          orden: 1,
          estado: 'entregado',
          detalle_items: [{ producto_id: pDispenserFC.id, nombre: pDispenserFC.nombre, cantidad: 1, precio_unitario: 18500 }],
          monto_total: 18500,
          monto_cobrado: 0,
          forma_pago: 'cuenta_corriente',
          entregado_at: yesterday,
        },
        { transaction }
      );

      // 9. Movimientos de Cuenta Corriente iniciales
      await MovimientoCuentaCorriente.bulkCreate(
        [
          {
            cliente_id: clientes[0].id,
            entrega_id: ent1.id,
            tipo: 'cargo',
            monto: 9000,
            anotaciones: 'Entrega de 2 bidones 20L',
            registrado_por_id: operario1.id,
            fecha_movimiento: new Date(),
          },
          {
            cliente_id: clientes[0].id,
            entrega_id: ent1.id,
            tipo: 'pago',
            monto: 9000,
            forma_pago: 'transferencia',
            comprobante_ref: 'TRF-88210',
            anotaciones: 'Pago recibido en el acto',
            registrado_por_id: operario1.id,
            fecha_movimiento: new Date(),
          },
          {
            cliente_id: clientes[0].id,
            tipo: 'cargo',
            monto: 18500,
            anotaciones: 'Abono mensual Dispenser Frío/Calor',
            registrado_por_id: operario1.id,
            fecha_movimiento: yesterday,
          },
          {
            cliente_id: clientes[2].id,
            entrega_id: entNorte1.id,
            tipo: 'cargo',
            monto: 13500,
            anotaciones: 'Entrega de 3 bidones 20L',
            registrado_por_id: operario2.id,
            fecha_movimiento: new Date(),
          },
          {
            cliente_id: clientes[2].id,
            entrega_id: entNorte1.id,
            tipo: 'pago',
            monto: 13500,
            forma_pago: 'efectivo',
            anotaciones: 'Cobro en efectivo en mostrador',
            registrado_por_id: operario2.id,
            fecha_movimiento: new Date(),
          },
          {
            cliente_id: clientes[1].id,
            tipo: 'cargo',
            monto: 4500,
            anotaciones: 'Saldo pendiente entrega semana anterior',
            registrado_por_id: operario1.id,
            fecha_movimiento: addDays(today, -3),
          },
        ],
        { transaction }
      );

      // 10. Solicitudes y Reclamos iniciales
      await SolicitudReclamo.bulkCreate(
        [
          {
            numero_ticket: 'SOL-2026-0001',
            cliente_id: clientes[1].id,
            origen: 'cliente_qr',
            tipo: 'pedido_especial',
            estado: 'pendiente',
            prioridad: 'media',
            titulo: 'Pedido adicional de 2 packs de botellas 500ml',
            descripcion: 'Por favor sumar 2 packs de botellas chicas en la próxima entrega del lunes.',
            datos_extra: { cantidad: 2, producto: 'Pack x12 Botellas 500ml' },
          },
          {
            numero_ticket: 'SOL-2026-0002',
            cliente_id: clientes[3].id,
            origen: 'operario',
            tipo: 'reclamo',
            estado: 'en_revision',
            prioridad: 'alta',
            titulo: 'Canilla de dispenser gotea levemente',
            descripcion: 'El cliente indicó que la canilla de agua fría presenta una pequeña pérdida.',
            registrado_por_id: operario1.id,
            datos_extra: { equipo: 'Dispenser Frío/Calor' },
          },
          {
            numero_ticket: 'SOL-2026-0003',
            cliente_id: clientes[4].id,
            origen: 'cliente_qr',
            tipo: 'cambio_domicilio',
            estado: 'pendiente',
            prioridad: 'media',
            titulo: 'Mudanza a nueva dirección en Palermo',
            descripcion: 'A partir de la próxima semana nos mudamos a Güemes 3420, Piso 2 Depto A.',
            datos_extra: {
              nueva_direccion: 'Güemes 3420',
              nueva_localidad: 'Palermo',
              nuevo_piso_depto: '2° A',
              nueva_lat: -34.5889,
              nueva_lng: -58.4105,
            },
          },
        ],
        { transaction }
      );

      // 11. Ubicaciones iniciales de operarios
      await UbicacionOperario.bulkCreate(
        [
          {
            operario_id: operario1.id,
            agenda_id: agendaHoyCentro.id,
            lat: -34.6012,
            lng: -58.3845,
            precision_m: 12,
            velocidad_kmh: 24.5,
            registrado_at: new Date(),
          },
          {
            operario_id: operario2.id,
            agenda_id: agendaHoyNorte.id,
            lat: -34.5895,
            lng: -58.4122,
            precision_m: 18,
            velocidad_kmh: 19.0,
            registrado_at: new Date(),
          },
        ],
        { transaction }
      );

      // 12. Feedback inicial de ejemplo
      await FeedbackApp.create(
        {
          usuario_id: operario1.id,
          rol_autor: 'operario',
          email_contacto: operario1.email,
          categoria: 'mejora_ux',
          calificacion: 5,
          mensaje: 'Muy práctico poder abrir Google Maps directo desde cada parada en el celular.',
          ruta_vista: '/operario',
          estado: 'leido',
        },
        { transaction }
      );
    }
  );

  console.log('[Seed] Datos iniciales cargados correctamente.');
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed Error]:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
