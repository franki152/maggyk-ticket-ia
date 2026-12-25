-- V261. Only new reservations explicitly created with crear_barra receive a pass.
-- A separate private record keeps every pre-existing group and its revision intact.
-- Run as a single migration. Keep the existing payment, venue and access checks.
set local lock_timeout = '5s';

create table mgk_private.barra_libre_v261 (
 grupo_id uuid primary key references mgk_private.grupos_v15(id) on delete cascade,
 minutos integer not null check (minutos between 1 and 1440),
 solicitud_original jsonb not null
);
alter table mgk_private.barra_libre_v261 enable row level security;
revoke all on mgk_private.barra_libre_v261 from public, anon, authenticated;

-- Only the public description may be included in tickets. Prices remain in the
-- existing admin-only fields. A zero balance of drinks by itself is never a pass.
create function mgk_private.barra_info_v261(gid uuid) returns jsonb
language sql stable set search_path='' as $fn$
 select jsonb_build_object('barra_libre_minutos',b.minutos,'tipo_consumo','barra_libre')
 from mgk_private.barra_libre_v261 b where b.grupo_id=gid
$fn$;
revoke all on function mgk_private.barra_info_v261(uuid) from public,anon,authenticated;

alter function mgk_private.v15_detalle(uuid) rename to v15_detalle_pre_barra_v261;
revoke all on function mgk_private.v15_detalle_pre_barra_v261(uuid) from public,anon,authenticated;
create function mgk_private.v15_detalle(g uuid) returns jsonb
language plpgsql stable set search_path='' as $fn$
declare r jsonb; info jsonb;
begin
 r:=mgk_private.v15_detalle_pre_barra_v261(g);
 info:=mgk_private.barra_info_v261((r->>'id')::uuid);
 if info is null then return r; end if;
 return r||info||jsonb_build_object('entradas',coalesce((
  select jsonb_agg(t||info order by i) from jsonb_array_elements(r->'entradas') with ordinality as items(t,i)
 ),'[]'::jsonb));
end $fn$;
revoke all on function mgk_private.v15_detalle(uuid) from public,anon,authenticated;

alter function mgk_private.v15_ticket(uuid) rename to v15_ticket_pre_barra_v261;
revoke all on function mgk_private.v15_ticket_pre_barra_v261(uuid) from public,anon,authenticated;
create function mgk_private.v15_ticket(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $fn$
declare r jsonb; info jsonb;
begin
 r:=mgk_private.v15_ticket_pre_barra_v261(p_token);
 if r is null then return null; end if;
 select mgk_private.barra_info_v261(t.grupo_v15) into info from public.entradas t
 where t.invitacion_v15=p_token and t.codigo=(r->>'codigo')::uuid;
 return r||coalesce(info,'{}'::jsonb);
end $fn$;
revoke all on function mgk_private.v15_ticket(uuid) from public,anon,authenticated;
grant execute on function mgk_private.v15_ticket(uuid) to anon,authenticated;

-- The optional shared-link service is installed on MAGGYK. Older installations
-- use only v15_ticket. Keep the original internal tipo:0 key for claim validation.
do $install$
begin
 if to_regprocedure('mgk_private.grupo_publico_v253(uuid,uuid,text,text,text,uuid)') is not null then
  alter function mgk_private.grupo_publico_v253(uuid,uuid,text,text,text,uuid) rename to grupo_publico_pre_barra_v261;
  revoke all on function mgk_private.grupo_publico_pre_barra_v261(uuid,uuid,text,text,text,uuid) from public,anon,authenticated;
  execute $ddl$
   create function mgk_private.grupo_publico_v253(p_token uuid,p_secreto uuid,p_accion text,p_nombre text,p_tipo text,p_clave_responsable uuid)
   returns jsonb language plpgsql security definer set search_path='' as $fn$
   declare r jsonb; info jsonb;
   begin
    r:=mgk_private.grupo_publico_pre_barra_v261(p_token,p_secreto,p_accion,p_nombre,p_tipo,p_clave_responsable);
    if r is null then return null; end if;
    select mgk_private.barra_info_v261(l.grupo_id) into info from mgk_private.grupo_enlace_v250 l where l.token=p_token;
    if info is null then return r; end if;
    if jsonb_typeof(r->'ticket')='object' then r:=jsonb_set(r,'{ticket}',(r->'ticket')||info); end if;
    return r||info;
   end $fn$
  $ddl$;
  revoke all on function mgk_private.grupo_publico_v253(uuid,uuid,text,text,text,uuid) from public,anon,authenticated;
  grant execute on function mgk_private.grupo_publico_v253(uuid,uuid,text,text,text,uuid) to anon,authenticated;
 end if;
end $install$;

-- Reuse the current creator for transactional numbering, payments, IVA, venue
-- isolation and organizer handling. No interim units are ever committed.
alter function mgk_private.v15_admin(text,jsonb) rename to v15_admin_pre_barra_v261;
revoke all on function mgk_private.v15_admin_pre_barra_v261(text,jsonb) from public,anon,authenticated;
create function mgk_private.v15_admin(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare
 lid uuid; req uuid; gid uuid; n integer; mins integer; precio numeric; anticipo numeric;
 original jsonb; datos jsonb; r jsonb; previo uuid; autor uuid; payload jsonb;
begin
 if p_accion is distinct from 'crear_barra' then
  if p_accion in ('crear_fecha','crear') and p_datos ?| array['barra_libre_minutos','precio_barra_libre'] then
   raise exception 'Para barra libre utiliza la opción de barra libre'; end if;
  return mgk_private.v15_admin_pre_barra_v261(p_accion,p_datos);
 end if;
 if auth.uid() is null or mgk_private.mgk_rol() is distinct from 'admin' then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 req:=(p_datos->>'solicitud')::uuid;
 n:=(p_datos->>'personas')::integer;
 mins:=(p_datos->>'barra_libre_minutos')::integer;
 precio:=(p_datos->>'precio_barra_libre')::numeric;
 anticipo:=(p_datos->>'anticipo')::numeric;
 if req is null or n is null or n not between 1 and 100 or mins is null or mins not between 1 and 1440
  or precio is null or precio not between 0 and 10000 or precio<>round(precio,2)
  or anticipo is null or anticipo not between 0 and 1210000 or anticipo<>round(anticipo,2)
  or p_datos ?| array['copas','bebidas','num_copas','num_bebidas','precio_copas','precio_bebidas']
 then raise exception 'Revisa las personas, la duración y el precio de la barra libre'; end if;
 if p_datos ? 'iva_tipo' and (coalesce(p_datos->>'iva_tipo','') not in ('10','21')
   or to_regprocedure('mgk_private.iva_total_v254(numeric,integer)') is null)
 then raise exception 'Tipo de IVA no disponible'; end if;
 datos:=jsonb_build_object('nombre',trim(p_datos->>'nombre'),'fecha',p_datos->>'fecha',
  'inicio',p_datos->>'inicio','fin',p_datos->>'fin','solicitud',req,'anticipo',anticipo);
 if p_datos ? 'iva_tipo' then datos:=datos||jsonb_build_object('iva_tipo',(p_datos->>'iva_tipo')::int); end if;
 original:=datos||jsonb_build_object('personas',n,'precio_barra_libre',precio,'barra_libre_minutos',mins);
 perform pg_advisory_xact_lock(hashtextextended(req::text,0));
 select g.id,g.creado_por,b.solicitud_original into previo,autor,payload
 from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id
 left join mgk_private.barra_libre_v261 b on b.grupo_id=g.id
 where g.solicitud=req and e.local_id=lid;
 if found then
  if autor is distinct from auth.uid() or payload is distinct from original then raise exception 'Solicitud incompatible'; end if;
  return mgk_private.v15_detalle(previo);
 end if;
 r:=mgk_private.v15_admin_pre_barra_v261('crear_fecha',datos||jsonb_build_object(
   'copas',0,'bebidas',n,'num_copas',3,'num_bebidas',1,'responsable_tipo','bebidas',
   'precio_copas',0,'precio_bebidas',precio,'ropero',false));
 gid:=(r->>'id')::uuid;
 if not exists(select 1 from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id
  where g.id=gid and g.solicitud=req and g.creado_por=auth.uid() and e.local_id=lid
  and e.fecha+make_interval(mins=>mins)<=e.fecha_fin)
 then raise exception 'La duración de la barra libre supera el horario del evento'; end if;
 insert into mgk_private.barra_libre_v261(grupo_id,minutos,solicitud_original) values(gid,mins,original);
 update public.entradas set consumiciones=0 where grupo_v15=gid;
 return mgk_private.v15_detalle(gid);
end $fn$;
revoke all on function mgk_private.v15_admin(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.v15_admin(text,jsonb) to authenticated;

-- Admission remains single-use. The previous validator locks the ticket and
-- checks the venue, status, payment, event window and admission first. Only the
-- exhausted-quantity result of an otherwise valid drink scan can become a pass.
alter function mgk_private.mgk_validar(uuid,uuid,text) rename to validar_pre_barra_v261;
revoke all on function mgk_private.validar_pre_barra_v261(uuid,uuid,text) from public,anon,authenticated;
create function mgk_private.mgk_validar(p_evento uuid,p_codigo uuid,p_accion text) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare r jsonb; mins integer; inicio timestamptz; fin timestamptz; estado text;
begin
 r:=mgk_private.validar_pre_barra_v261(p_evento,p_codigo,p_accion);
 if not ((p_accion='entrada' and r->>'estado'='VALIDA')
    or (p_accion='consumicion' and r->>'estado'='SIN_CONSUMICIONES')) then return r; end if;
 select b.minutos,e.fecha,least(e.fecha_fin,e.fecha+make_interval(mins=>b.minutos)) into mins,inicio,fin
 from public.entradas t join mgk_private.barra_libre_v261 b on b.grupo_id=t.grupo_v15
 join public.eventos e on e.id=t.evento_id
 where t.codigo=p_codigo and e.id=p_evento and t.consumiciones=0;
 if not found then return r; end if;
 estado:=case when now()<inicio then 'pendiente' when now()>=fin then 'finalizada' else 'activa' end;
 if p_accion='consumicion' then
  r:=r||jsonb_build_object('estado',case when estado='activa' then 'VALIDA' else 'FUERA_HORARIO' end);
 end if;
 return r||jsonb_build_object('tipo_consumo','barra_libre','barra_libre_minutos',mins,'restantes',null,
  'barra_estado',estado,'barra_horario',to_char(inicio at time zone 'Europe/Madrid','HH24:MI')||'–'||to_char(fin at time zone 'Europe/Madrid','HH24:MI'));
end $fn$;
revoke all on function mgk_private.mgk_validar(uuid,uuid,text) from public,anon,authenticated;
grant execute on function mgk_private.mgk_validar(uuid,uuid,text) to authenticated;

-- Keep a pass when adding people or changing prices. The original editor owns
-- revision checks, idempotency, numbering, adjustments, IVA and cancellations.
alter function mgk_private.reserva_editar_v210(text,jsonb) rename to reserva_editar_pre_barra_v261;
revoke all on function mgk_private.reserva_editar_pre_barra_v261(text,jsonb) from public,anon,authenticated;
create function mgk_private.reserva_editar_v210(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare r jsonb; gid uuid; mins integer; otros integer; lid uuid;
begin
 if p_accion in ('anadir','oferta','fusionar','editar') then
  if auth.uid() is null or mgk_private.mgk_rol() is distinct from 'admin' then raise exception 'Sin permiso'; end if;
  lid:=mgk_private.local_exigir();
  gid:=(p_datos->>'grupo')::uuid;
  select b.minutos into mins from mgk_private.barra_libre_v261 b join mgk_private.grupos_v15 g on g.id=b.grupo_id
   join public.eventos e on e.id=g.evento_id where g.id=gid and e.local_id=lid;
  if p_accion='fusionar' then
   select b.minutos into otros from mgk_private.barra_libre_v261 b join mgk_private.grupos_v15 g on g.id=b.grupo_id
    join public.eventos e on e.id=g.evento_id where g.id=(p_datos->>'origen')::uuid and e.local_id=lid;
   if mins is distinct from otros then raise exception 'Solo puedes unir reservas con la misma modalidad y duración de barra libre'; end if;
  elsif p_accion='oferta' and mins is not null and p_datos ?| array['tipo_consumo','consumiciones'] then
   raise exception 'En barra libre solo se puede modificar el precio o el ropero de las entradas';
  elsif p_accion='anadir' and ((p_datos->>'barra_libre_minutos')::integer is distinct from mins
    or (mins is not null and (p_datos->>'copas')::integer is distinct from 0)) then
   raise exception 'Actualiza la reserva para añadir personas con la misma modalidad';
  end if;
 end if;
 r:=mgk_private.reserva_editar_pre_barra_v261(p_accion,p_datos);
 if mins is null then return r; end if;
 if p_accion='editar' and not exists(select 1 from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id
   where g.id=gid and e.fecha+make_interval(mins=>mins)<=e.fecha_fin)
 then raise exception 'La duración de la barra libre supera el horario del evento'; end if;
 if p_accion='anadir' then
  update public.entradas set consumiciones=0 where grupo_v15=gid and consumiciones<>0;
  return mgk_private.v15_detalle(gid);
 end if;
 return r;
end $fn$;
revoke all on function mgk_private.reserva_editar_v210(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.reserva_editar_v210(text,jsonb) to authenticated;
notify pgrst,'reload schema';
