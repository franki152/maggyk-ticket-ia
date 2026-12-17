-- Keep authorization on the current accepted delivery. A standalone name link no
-- longer grants access. All changes go through the original invitation or group.
alter table mgk_private.cambios_nombre_v259
 add column turno_v260 uuid not null default gen_random_uuid(),
 add column pin_v260 text not null default ((1000+(('x'||left(gen_random_uuid()::text,8))::bit(32)::bigint % 9000))::text),
 add column fallos_v260 int not null default 0,
 add column pausa_v260 timestamptz,
 add column nueva_entrega_v260 uuid;
revoke all on function public.mgk_nombre_invitado_v259(uuid,text,text,uuid),
 mgk_private.nombre_invitado_v259(uuid,text,text,uuid),
 public.mgk_nombre_admin_v259(uuid,uuid,uuid,text,uuid),
 mgk_private.nombre_admin_v259(uuid,uuid,uuid,text,uuid) from public, anon, authenticated;

-- One atomic operation for one or more explicitly selected tickets. Never mark
-- an accepted ticket as free or change the reservation's capacity.
create function mgk_private.nombre_panel_v260(p_grupo uuid,p_accion text,p_datos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare item jsonb; r jsonb; resultado jsonb:='[]'; permiso uuid; actual uuid; por_grupo boolean;
begin
 if auth.uid() is null or mgk_private.mgk_rol() is distinct from 'admin' then raise exception 'Solo el jefe puede reactivar nombres.'; end if;
 if p_accion is null or p_accion not in ('ver','abrir','cerrar') or jsonb_typeof(p_datos) is distinct from 'array'
 then raise exception 'Revisa la selección.'; end if;
 if jsonb_array_length(p_datos) not between 1 and 100 or (p_accion<>'abrir' and jsonb_array_length(p_datos)<>1)
 then raise exception 'Selecciona las entradas que quieres reactivar.'; end if;
 for item in select value from jsonb_array_elements(p_datos) order by value->>'entrada' loop
  actual:=(item->>'entrada')::uuid; permiso:=null;
  if p_accion='cerrar' then
   select token into permiso from mgk_private.cambios_nombre_v259
    where entrada_id=actual and grupo_id=p_grupo and turno_v260=(item->>'turno')::uuid and cancelado_en is null and guardado_en is null;
  end if;
  r:=mgk_private.nombre_admin_v259(p_grupo,actual,(item->>'revision')::uuid,p_accion,permiso);
  if (r->>'numero')::integer is distinct from (item->>'numero')::integer then raise exception 'La numeración ha cambiado. Actualiza la reserva.'; end if;
  select exists(select 1 from mgk_private.grupo_reclamo_v250 c join mgk_private.entrega_actual_v240 d
   on d.entrada_id=c.entrada_id and d.entrega=c.entrega where c.grupo_id=p_grupo and c.entrada_id=actual) into por_grupo;
  resultado:=resultado||jsonb_build_array((r-'token')||jsonb_build_object('grupo',por_grupo,'pin',
   (select z.pin_v260 from mgk_private.cambios_nombre_v259 z join public.entradas t on t.id=z.entrada_id
    join mgk_private.grupos_v15 g on g.id=z.grupo_id where z.token=(r->>'token')::uuid and por_grupo
     and t.responsable_v16 is not true and g.entrada_propia_enlace is distinct from t.id),'turno',
   (select turno_v260 from mgk_private.cambios_nombre_v259 where token=(r->>'token')::uuid)));
 end loop;
 return resultado;
end $fn$;

create function mgk_private.nombre_original_v260(p_modo text,p_token uuid,p_clave uuid,p_accion text,p_numero integer,
 p_turno uuid,p_nombre text,p_solicitud uuid,p_pin text) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 gid uuid; eid uuid; tid uuid; entrega_actual uuid; nuevo uuid; turno mgk_private.cambios_nombre_v259;
 transferencia boolean:=false; abierto boolean; r jsonb; sin_cambio constant jsonb:='{"estado":"sin_cambio"}';
begin
 if p_modo is null or p_modo not in ('grupo','entrada') or p_clave is null or p_token is null or
  p_accion is null or p_accion not in ('ver','guardar') then return sin_cambio; end if;
 if p_modo='grupo' then
  select l.grupo_id into gid from mgk_private.grupo_enlace_v250 l where l.token=p_token;
 else
  select t.grupo_v15 into gid from public.entradas t where t.invitacion_v15=p_token;
 end if;
 if gid is null then return sin_cambio; end if;
 -- Use the same lock order as door control. Re-read the claim under the
 -- reservation lock to prevent two simultaneous claims from the same phone.
 if p_accion='guardar' then
  select e.id into eid from public.eventos e join mgk_private.grupos_v15 g on g.evento_id=e.id
    where g.id=gid and e.activo is true for update of e;
  if not found then return sin_cambio; end if;
  perform 1 from mgk_private.grupos_v15 where id=gid and evento_id=eid and cancelada_en is null and fusionada_en is null for update;
  if not found then return sin_cambio; end if;
 end if;
 if p_modo='grupo' then
  select l.abierto into abierto from mgk_private.grupo_enlace_v250 l where l.token=p_token and l.grupo_id=gid;
  if not found then return sin_cambio; end if;
  select c.entrada_id,c.entrega into tid,entrega_actual from mgk_private.grupo_reclamo_v250 c where c.grupo_id=gid and c.secreto=p_clave;
  if not found then
   if abierto is not true then return sin_cambio; end if;
   transferencia:=true;
  end if;
 else
  select t.id,d.entrega into tid,entrega_actual from public.entradas t join mgk_private.entrega_actual_v240 d on d.entrada_id=t.id
   where t.grupo_v15=gid and t.invitacion_v15=p_token and d.entrega=p_clave
    and not exists(select 1 from mgk_private.grupo_reclamo_v250 c where c.entrada_id=t.id and c.entrega=d.entrega);
  if not found then return sin_cambio; end if;
 end if;
 -- An existing browser can only correct its own ticket. A new browser must
 -- supply the exact reactivated number and PIN. Never disclose a guest list.
 select z.* into turno from mgk_private.cambios_nombre_v259 z
 join mgk_private.grupos_v15 g on g.id=z.grupo_id
 join public.eventos e on e.id=g.evento_id
 join public.entradas t on t.id=z.entrada_id and t.grupo_v15=g.id and t.evento_id=e.id
 join mgk_private.entrega_actual_v240 d on d.entrada_id=t.id and d.entrega=z.entrega
 join mgk_private.entrada_numeros_v240 n on n.entrada_id=t.id and n.grupo_id=g.id and n.numero=z.numero
 where g.id=gid and g.cancelada_en is null and g.fusionada_en is null and e.activo is true
 and coalesce(e.fecha_fin,e.fecha+interval '24 hours')>clock_timestamp() and z.vence>clock_timestamp()
 and z.guardado_en is null and z.cancelado_en is null and z.revision=t.envio_revision_v220
 and d.aceptada_en is not null and t.anulada is not true and t.utilizada is not true and t.fecha_acceso is null
 and (p_numero is null or z.numero=p_numero) and (
   (not transferencia and t.id=tid and d.entrega=entrega_actual)
   or (transferencia and t.responsable_v16 is not true and g.entrada_propia_enlace is distinct from t.id
    and exists(select 1 from mgk_private.grupo_reclamo_v250 c where c.grupo_id=gid and c.entrada_id=t.id and c.entrega=d.entrega))
 ) limit 1;
 if not found then return sin_cambio; end if;
 if transferencia and p_numero is null then
  if p_accion='ver' then return jsonb_build_object('estado','buscar'); end if;
  return sin_cambio;
 end if;
 if transferencia then
  if turno.pausa_v260>clock_timestamp() or p_pin is null or p_pin !~ '^[0-9]{4}$' then return sin_cambio; end if;
  if p_pin<>turno.pin_v260 then
   -- One failure counter per authorization, even across different browsers.
   update mgk_private.cambios_nombre_v259 set
    pausa_v260=case when fallos_v260>=4 then clock_timestamp()+interval '10 minutes' else pausa_v260 end,
    fallos_v260=case when fallos_v260>=4 then 0 else fallos_v260+1 end
   where token=turno.token and guardado_en is null and cancelado_en is null
    and (pausa_v260 is null or pausa_v260<=clock_timestamp());
   return sin_cambio;
  end if;
 end if;
 if p_accion='ver' then
  return jsonb_build_object('estado','pendiente','numero',turno.numero,'turno',turno.turno_v260,'nueva',transferencia);
 end if;
 if p_numero is distinct from turno.numero or p_turno is distinct from turno.turno_v260 or p_solicitud is null then return sin_cambio; end if;
 -- V259 performs all validation, consumes the authorization and changes only
 -- the name and revision. A different holder also needs a fresh access secret.
 r:=mgk_private.nombre_invitado_v259(turno.token,'guardar',p_nombre,p_solicitud);
 if transferencia then
  update public.entradas set codigo=gen_random_uuid(),invitacion_v15=gen_random_uuid(),telefono_v15=null where id=turno.entrada_id;
  update mgk_private.entrega_actual_v240 set entrega=gen_random_uuid(),creada=now(),aceptada_en=now(),acepta_legacy=false
   where entrada_id=turno.entrada_id and entrega=turno.entrega returning entrega into nuevo;
  if not found then raise exception 'La entrada ya ha cambiado. Actualiza la página.'; end if;
  insert into mgk_private.grupo_reclamo_v250(grupo_id,secreto,entrada_id,entrega) values(gid,p_clave,turno.entrada_id,nuevo);
  update mgk_private.cambios_nombre_v259 set nueva_entrega_v260=nuevo where token=turno.token;
 end if;
 return jsonb_build_object('estado','guardado','numero',turno.numero,'nombre',r->'ticket'->>'nombre');
end $fn$;
create function public.mgk_nombre_panel_v260(p_grupo uuid,p_accion text,p_datos jsonb)
returns jsonb language sql security invoker set search_path='' as $fn$
 select mgk_private.nombre_panel_v260(p_grupo,p_accion,p_datos)
$fn$;
create function public.mgk_nombre_original_v260(p_modo text,p_token uuid,p_clave uuid,p_accion text,p_numero integer default null,
 p_turno uuid default null,p_nombre text default null,p_solicitud uuid default null,p_pin text default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select mgk_private.nombre_original_v260(p_modo,p_token,p_clave,p_accion,p_numero,p_turno,p_nombre,p_solicitud,p_pin)
$fn$;
revoke all on function public.mgk_nombre_panel_v260(uuid,text,jsonb),mgk_private.nombre_panel_v260(uuid,text,jsonb),
 public.mgk_nombre_original_v260(text,uuid,uuid,text,integer,uuid,text,uuid,text),mgk_private.nombre_original_v260(text,uuid,uuid,text,integer,uuid,text,uuid,text)
 from public,anon,authenticated;
grant execute on function public.mgk_nombre_panel_v260(uuid,text,jsonb),mgk_private.nombre_panel_v260(uuid,text,jsonb) to authenticated;
grant execute on function public.mgk_nombre_original_v260(text,uuid,uuid,text,integer,uuid,text,uuid,text),mgk_private.nombre_original_v260(text,uuid,uuid,text,integer,uuid,text,uuid,text) to anon;
