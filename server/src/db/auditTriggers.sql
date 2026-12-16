-- =============================================================================
-- GESTIÓN DE ENTREGAS (GE) - TRIGGERS DE AUDITORÍA AUTOMÁTICA (POSTGRESQL)
-- Registra INSERT / UPDATE / DELETE sobre las tablas clave en `public.auditoria`
-- leyendo las variables locales de sesión inyectadas por `withAudit()`.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.fn_registrar_auditoria()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_usuario_id VARCHAR(100);
    v_usuario_email VARCHAR(255);
    v_usuario_rol VARCHAR(50);
    v_ip_origen VARCHAR(64);
    v_accion_desc TEXT;
    v_registro_id VARCHAR(100);
    v_old_json JSONB := NULL;
    v_new_json JSONB := NULL;
BEGIN
    v_usuario_id    := NULLIF(current_setting('app.current_user_id', true), '');
    v_usuario_email := COALESCE(NULLIF(current_setting('app.current_user_email', true), ''), 'sistema@entregas.local');
    v_usuario_rol   := COALESCE(NULLIF(current_setting('app.current_user_rol', true), ''), 'sistema');
    v_ip_origen     := COALESCE(NULLIF(current_setting('app.current_user_ip', true), ''), '127.0.0.1');
    v_accion_desc   := NULLIF(current_setting('app.current_action_desc', true), '');

    IF (TG_OP = 'INSERT') THEN
        v_new_json := to_jsonb(NEW) - 'password_hash';
        v_registro_id := COALESCE(v_new_json->>'id', '');
    ELSIF (TG_OP = 'UPDATE') THEN
        v_old_json := to_jsonb(OLD) - 'password_hash';
        v_new_json := to_jsonb(NEW) - 'password_hash';
        v_registro_id := COALESCE(v_new_json->>'id', '');
    ELSIF (TG_OP = 'DELETE') THEN
        v_old_json := to_jsonb(OLD) - 'password_hash';
        v_registro_id := COALESCE(v_old_json->>'id', '');
    END IF;

    INSERT INTO public.auditoria (
        tabla_afectada,
        operacion,
        registro_id,
        usuario_id,
        usuario_email,
        usuario_rol,
        ip_origen,
        accion_descripcion,
        datos_anteriores,
        datos_nuevos,
        created_at
    ) VALUES (
        TG_TABLE_NAME,
        TG_OP,
        v_registro_id,
        v_usuario_id,
        v_usuario_email,
        v_usuario_rol,
        v_ip_origen,
        COALESCE(v_accion_desc, TG_OP || ' en tabla ' || TG_TABLE_NAME),
        v_old_json,
        v_new_json,
        NOW()
    );

    IF (TG_OP = 'DELETE') THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

-- Aplicar triggers idempotentes en tablas clave del negocio
DO $$
DECLARE
    t TEXT;
    tablas TEXT[] := ARRAY[
        'configuracion_empresa',
        'usuarios',
        'puntos_despacho',
        'productos',
        'planes_promociones',
        'clientes',
        'cliente_asignaciones',
        'recorridos',
        'recorrido_operarios',
        'recorrido_clientes',
        'agenda_series',
        'agenda_reparto',
        'entregas',
        'movimientos_cuenta_corriente',
        'solicitudes_reclamos',
        'rendiciones_diarias'
    ];
BEGIN
    FOREACH t IN ARRAY tablas LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_auditoria_%I ON public.%I;', t, t);
        EXECUTE format(
            'CREATE TRIGGER trg_auditoria_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fn_registrar_auditoria();',
            t, t
        );
    END LOOP;
END;
$$;
