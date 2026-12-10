-- Run only after the V19 + V20 migrations. Returns checks, never customer data,
-- passwords, account codes, QR tokens or email addresses. No writes occur.
begin transaction read only;

with checks as (
 select 'original_venue_preserved' as check_name,
  (select count(*)=1 from mgk_private.locales where legado and nombre='MAGGYK' and tema='noche') as ok
 union all select 'supported_business_themes',
  not exists(select 1 from mgk_private.locales where tema not in ('noche','elegante','neon') or tema is null)
 union all select 'all_events_have_venue',
  not exists(select 1 from public.eventos e left join mgk_private.locales l on l.id=e.local_id where l.id is null)
 union all select 'all_employees_have_venue',
  not exists(select 1 from public.empleados e left join mgk_private.locales l on l.id=e.local_id where l.id is null)
 union all select 'all_devices_have_venue',
  not exists(select 1 from public.mgk_equipos e left join mgk_private.locales l on l.id=e.local_id where l.id is null)
 union all select 'all_wardrobe_items_have_venue',
  not exists(select 1 from mgk_private.ropero_real r left join mgk_private.locales l on l.id=r.local_id where l.id is null)
 union all select 'all_wardrobe_archives_have_venue',
  not exists(select 1 from mgk_private.ropero_archivo r left join mgk_private.locales l on l.id=r.local_id where l.id is null)
 union all select 'active_owners_have_default_membership',
  not exists(select 1 from public.empleados e where e.rol='administrador' and e.activo is true
   and not exists(select 1 from mgk_private.local_miembros m where m.usuario=e.id and m.local_id=e.local_id))
 union all select 'active_owners_have_private_code',
  not exists(select 1 from public.empleados e join auth.users u on u.id=e.id
   where e.rol='administrador' and e.activo is true
   and not exists(select 1 from mgk_private.negocio_accesos a where a.usuario=e.id))
 union all select 'device_venue_matches_employee',
  not exists(select 1 from public.mgk_equipos d join public.empleados e on e.id=d.id where d.local_id<>e.local_id)
 union all select 'no_duplicate_occupied_hanger_within_venue',
  not exists(select 1 from mgk_private.ropero_real where entregada is null group by local_id,percha having count(*)>1)
 union all select 'no_client_employee_role_write',
  not has_any_column_privilege('authenticated','public.empleados','INSERT,UPDATE')
 union all select 'service_can_insert_employee_venue',
  has_column_privilege('service_role','public.empleados','local_id','INSERT')
 union all select 'service_private_schema_access',has_schema_privilege('service_role','mgk_private','USAGE')
 union all select 'detail_helper_not_client_callable',
  not has_function_privilege('anon','mgk_private.v15_detalle(uuid)','EXECUTE')
  and not has_function_privilege('authenticated','mgk_private.v15_detalle(uuid)','EXECUTE')
 union all select 'code_generator_not_client_callable',
  not has_function_privilege('anon','mgk_private.negocio_asegurar_codigo(uuid)','EXECUTE')
  and not has_function_privilege('authenticated','mgk_private.negocio_asegurar_codigo(uuid)','EXECUTE')
 union all select 'business_state_helper_not_client_callable',
  not has_function_privilege('anon','mgk_private.negocio_estado()','EXECUTE')
  and not has_function_privilege('authenticated','mgk_private.negocio_estado()','EXECUTE')
), private_tables as (
 select unnest(array['locales','local_miembros','local_sesiones','activacion_intentos',
  'claves_puesto','intentos_clave_equipo','negocio_accesos','negocio_login_intentos','negocio_cuenta_intentos']) as table_name
), client_rpcs as (
 select unnest(array['public.mgk_locales(text,jsonb)','public.mgk_negocio(text,jsonb)',
  'public.mgk_clave_puesto(text,text,text)']) as signature
), service_rpcs as (
 select unnest(array['public.mgk_canjear_directo_local(text,text,text)',
  'public.mgk_negocio_resolver_codigo(text,text)','public.mgk_negocio_acceso_resultado(text,boolean,uuid)']) as signature
), result as (
 select * from checks
 union all
 select 'private_table:'||t.table_name,
  coalesce(c.relrowsecurity,false)
  and not has_table_privilege('anon',format('mgk_private.%I',t.table_name),'SELECT,INSERT,UPDATE,DELETE')
  and not has_table_privilege('authenticated',format('mgk_private.%I',t.table_name),'SELECT,INSERT,UPDATE,DELETE')
 from private_tables t left join pg_class c on c.oid=to_regclass(format('mgk_private.%I',t.table_name))
 union all
 select 'owner_rpc:'||signature,
  has_function_privilege('authenticated',signature,'EXECUTE') and not has_function_privilege('anon',signature,'EXECUTE')
 from client_rpcs
 union all
 select 'service_rpc:'||signature,
  has_function_privilege('service_role',signature,'EXECUTE')
  and not has_function_privilege('anon',signature,'EXECUTE')
  and not has_function_privilege('authenticated',signature,'EXECUTE')
 from service_rpcs
 union all
 select 'restrictive_tenant_policy:'||name,
  exists(select 1 from pg_policies where schemaname='public' and policyname=name and permissive='RESTRICTIVE')
 from unnest(array['mgk_eventos_local_aislado','mgk_entradas_local_aislado','mgk_accesos_local_aislado']) as names(name)
 union all
 select 'immutable_venue_trigger:'||name,
  exists(select 1 from pg_trigger where tgname=name and not tgisinternal and tgenabled<>'D')
 from unnest(array['eventos_local_inmutable','ropero_local_inmutable','equipos_local_inmutable','empleados_local_inmutable']) as names(name)
)
select check_name,ok from result order by check_name;

rollback;
