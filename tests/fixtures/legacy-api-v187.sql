-- Existing API definitions before the venue migration. No production data.
CREATE OR REPLACE FUNCTION mgk_private.mgk_emitir(p_evento uuid, p_cliente text, p_telefono text, p_precio numeric, p_consumiciones integer, p_ropero boolean, p_pagada boolean, p_solicitud uuid)
 RETURNS entradas
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ev public.eventos; t public.entradas; n integer;
begin
 if mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 if p_solicitud is null or p_cliente is null or length(trim(p_cliente)) not between 1 and 160
 or length(coalesce(p_telefono,''))>30 or p_precio is null or p_precio<0 or p_precio>99999999.99 or p_consumiciones is null or p_consumiciones not between 0 and 99
 or p_ropero is null or p_pagada is null then raise exception 'Datos inválidos'; end if;
 select * into ev from public.eventos where id=p_evento for update;
 if not found then raise exception 'Evento inexistente'; end if;
 select * into t from public.entradas where mgk_solicitud=p_solicitud;
 if found then
  if t.evento_id<>p_evento then raise exception 'Solicitud de otro evento'; end if;
  return t;
 end if;
 if ev.activo is not true or (ev.fecha_fin is not null and ev.fecha_fin<=now()) then raise exception 'Evento cerrado'; end if;
 select count(*) into n from public.entradas where evento_id=p_evento and anulada is not true;
 if n>=ev.aforo then raise exception 'Aforo agotado'; end if;
 insert into public.entradas(id,evento_id,codigo,cliente,telefono,precio,consumiciones,ropero,pagada,utilizada,anulada,creada,mgk_solicitud)
 values(gen_random_uuid(),p_evento,gen_random_uuid(),trim(p_cliente),nullif(trim(p_telefono),''),p_precio,p_consumiciones,p_ropero,p_pagada,false,false,now(),p_solicitud)
 returning * into t;
 return t;
end $function$;
CREATE OR REPLACE FUNCTION mgk_private.mgk_eventos_puerta()
 RETURNS TABLE(id uuid, nombre text, fecha timestamp with time zone, fecha_fin timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 return query select e.id,e.nombre,e.fecha,e.fecha_fin from public.eventos e where e.activo is true order by e.fecha desc;
end $function$;
CREATE OR REPLACE FUNCTION mgk_private.mgk_gestionar(p_id uuid, p_accion text)
 RETURNS entradas
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.entradas;
begin
 if mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 select * into t from public.entradas where id=p_id for update;
 if not found or t.anulada is true or t.utilizada is true then raise exception 'Entrada no modificable'; end if;
 if p_accion='pagar' then update public.entradas set pagada=true where id=p_id returning * into t;
 elsif p_accion='anular' then update public.entradas set anulada=true where id=p_id returning * into t;
 elsif p_accion='reemitir' then update public.entradas set codigo=gen_random_uuid() where id=p_id returning * into t;
 else raise exception 'Acción inválida'; end if;
 return t;
end $function$;
CREATE OR REPLACE FUNCTION mgk_private.mgk_rol()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when auth.uid() is null then 'ninguno' when public.es_admin() is true then 'admin'
 when exists(select 1 from public.empleados where id=auth.uid() and rol='puerta' and activo is true) then 'portero' else 'ninguno' end
$function$;
CREATE OR REPLACE FUNCTION public.es_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
      SELECT 1
          FROM public.empleados
              WHERE id = auth.uid()
                    AND rol = 'administrador'
                          AND activo = true
                            );
                            $function$;
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;
CREATE OR REPLACE FUNCTION mgk_private.ropero_operar(p_accion text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r mgk_private.ropero_real; num int; clase text; req uuid; cod uuid;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 if p_accion='listar' then
  return coalesce((select jsonb_agg(jsonb_build_object('percha',percha,'tipo',tipo,'creada',creada) order by percha) from mgk_private.ropero_real where entregada is null),'[]'::jsonb);
 elsif p_accion='liberar' then
 if jsonb_typeof(p_datos->'perchas') is distinct from 'array' or jsonb_array_length(p_datos->'perchas') not between 1 and 200 then raise exception 'Selección inválida'; end if;
 with elegidas as (select distinct (x->>'percha')::int as percha,(x->>'creada')::timestamptz as creada from jsonb_array_elements(p_datos->'perchas') x), liberadas as (update mgk_private.ropero_real t set entregada=now(),entregada_por=auth.uid() from elegidas e where t.percha=e.percha and t.creada=e.creada and t.entregada is null returning t.percha) select count(*) into num from liberadas;
 if num<>jsonb_array_length(p_datos->'perchas') then raise exception 'La selección cambió. Actualiza las perchas'; end if;
 return jsonb_build_object('liberadas',num);
 elsif p_accion='guardar' then
  num:=(p_datos->>'percha')::int; clase:=p_datos->>'tipo'; req:=(p_datos->>'solicitud')::uuid;
  if num is null or num not between 1 and 200 or clase is null or clase not in ('Abrigo','Cazadora','Bolso','Otro') or req is null then raise exception 'Datos inválidos'; end if;
  select * into r from mgk_private.ropero_real where solicitud=req;
  if found then
   if r.guardada_por<>auth.uid() or r.percha<>num or r.tipo<>clase then raise exception 'Solicitud incompatible'; end if;
  else
   insert into mgk_private.ropero_real(solicitud,percha,tipo,guardada_por) values(req,num,clase,auth.uid()) on conflict do nothing returning * into r;
   if not found then
    select * into r from mgk_private.ropero_real where solicitud=req and guardada_por=auth.uid() and percha=num and tipo=clase;
    if not found then raise exception 'Percha ocupada o solicitud incompatible'; end if;
   end if;
  end if;
 elsif p_accion in ('consultar','entregar') then
  cod:=(p_datos->>'codigo')::uuid;
  select * into r from mgk_private.ropero_real where codigo=cod for update;
  if not found then raise exception 'Resguardo desconocido'; end if;
  if p_accion='entregar' then
   if r.entregada is not null then raise exception 'Esta prenda ya fue entregada'; end if;
   update mgk_private.ropero_real set entregada=now(),entregada_por=auth.uid() where codigo=cod returning * into r;
  end if;
 else raise exception 'Acción inválida'; end if;
 return jsonb_build_object('codigo',r.codigo,'percha',r.percha,'tipo',r.tipo,'creada',r.creada,'entregada',r.entregada is not null);
end $function$;
CREATE OR REPLACE FUNCTION mgk_private.rosa_prueba_enlace()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or public.es_admin() is not true then raise exception 'Solo administración'; end if;
 return (select l.token from mgk_private.rosa_prueba_enlaces l join public.eventos e on e.id=l.evento_id where l.entrada_id is null and e.nombre='ROSA — PRUEBA V12' and e.activo is false);
end $function$;
CREATE OR REPLACE FUNCTION mgk_private.rosa_prueba_ver(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('codigo',t.codigo,'cliente',t.cliente,'precio',t.precio,'pagada',t.pagada,'consumiciones',t.consumiciones,'ropero',t.ropero,'evento',jsonb_build_object('nombre','ROSA — PRUEBA V12','fecha',e.fecha),'tipo','2 refrescos / cervezas','demo_token',i.token) order by t.cliente),'[]'::jsonb)
 from mgk_private.rosa_prueba_enlaces l
 join public.eventos e on e.id=l.evento_id
 join public.entradas t on t.evento_id=e.id and (l.entrada_id is null or t.id=l.entrada_id)
 join mgk_private.rosa_prueba_enlaces i on i.entrada_id=t.id and i.evento_id=e.id
 where l.token=p_token and e.nombre='ROSA — PRUEBA V12' and e.activo is false and t.anulada is not true and t.cliente ~ '^ROSA PRUEBA [0-9]{2}$'
$function$;