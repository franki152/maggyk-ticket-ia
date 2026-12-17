-- A name correction belongs to an accepted delivery, never to the group's free stock.
create table mgk_private.cambios_nombre_v259 (
 token uuid primary key default gen_random_uuid(),
 grupo_id uuid not null references mgk_private.grupos_v15(id) on delete cascade,
 entrada_id uuid not null references public.entradas(id) on delete cascade,
 entrega uuid not null,
 numero integer not null,
 revision uuid not null,
 creado_por uuid not null,
 creado_en timestamptz not null default now(),
 vence timestamptz not null,
 cancelado_en timestamptz,
 guardado_en timestamptz,
 solicitud uuid,
 check ((guardado_en is null) = (solicitud is null)),
 check (guardado_en is null or cancelado_en is null)
);
create unique index cambio_pendiente_v259 on mgk_private.cambios_nombre_v259(entrada_id)
 where cancelado_en is null and guardado_en is null;
create index cambios_grupo_v259 on mgk_private.cambios_nombre_v259(grupo_id);
create index cambios_entrada_v259 on mgk_private.cambios_nombre_v259(entrada_id);
alter table mgk_private.cambios_nombre_v259 enable row level security;
revoke all on mgk_private.cambios_nombre_v259 from public, anon, authenticated;
create policy sin_acceso_directo_v259 on mgk_private.cambios_nombre_v259
 as restrictive for all to anon, authenticated using (false) with check (false);

-- Serialize against entry validation, cancellations and changes to group membership.
create function mgk_private.nombre_admin_v259(p_grupo uuid, p_entrada uuid, p_revision uuid, p_accion text, p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 lid uuid; ev public.eventos; g mgk_private.grupos_v15; t public.entradas;
 d mgk_private.entrega_actual_v240; cambio mgk_private.cambios_nombre_v259; num integer; fin timestamptz;
begin
 if auth.uid() is null or mgk_private.mgk_rol() is distinct from 'admin' then raise exception 'Solo el jefe puede reactivar un nombre.'; end if;
 if p_accion is null or p_accion not in ('ver','abrir','cerrar') then raise exception 'Acción inválida.'; end if;
 lid:=mgk_private.local_exigir();
 select e.* into ev from public.eventos e join mgk_private.grupos_v15 x on x.evento_id=e.id
 where x.id=p_grupo and e.local_id=lid and e.activo is true for update of e;
 if not found then raise exception 'Reserva no disponible en este local.'; end if;
 select * into g from mgk_private.grupos_v15 where id=p_grupo and evento_id=ev.id and cancelada_en is null and fusionada_en is null for update;
 if not found then raise exception 'La reserva ha cambiado. Actualiza la lista.'; end if;
 select * into t from public.entradas where id=p_entrada and grupo_v15=g.id and evento_id=ev.id for update;
 if not found or t.anulada or t.utilizada or t.fecha_acceso is not null then raise exception 'Entrada no disponible o ya utilizada.'; end if;
 if p_revision is null or t.envio_revision_v220 is distinct from p_revision then raise exception 'La entrada ha cambiado. Actualiza su estado.'; end if;
 select * into d from mgk_private.entrega_actual_v240 where entrada_id=t.id for update;
 select numero into num from mgk_private.entrada_numeros_v240 where entrada_id=t.id and grupo_id=g.id;
 if d.aceptada_en is null or num is null then raise exception 'La entrada debe estar aceptada.'; end if;
 fin:=coalesce(ev.fecha_fin,ev.fecha+interval '24 hours');
 if fin is null or clock_timestamp()>=fin then raise exception 'La reserva ya ha terminado.'; end if;
 select * into cambio from mgk_private.cambios_nombre_v259 where entrada_id=t.id and cancelado_en is null and guardado_en is null for update;
 if cambio.token is not null and (cambio.grupo_id<>g.id or cambio.numero<>num or cambio.entrega<>d.entrega
   or cambio.revision<>p_revision or cambio.vence<=clock_timestamp()) then
  if p_accion='abrir' then update mgk_private.cambios_nombre_v259 set cancelado_en=now() where token=cambio.token; end if;
  cambio:=null;
 end if;
 if p_accion='cerrar' then
  if p_token is null or cambio.token is distinct from p_token then raise exception 'Ese enlace ya no está activo.'; end if;
  update mgk_private.cambios_nombre_v259 set cancelado_en=now() where token=cambio.token;
  cambio:=null;
 elsif p_accion='abrir' and cambio.token is null then
  insert into mgk_private.cambios_nombre_v259(grupo_id,entrada_id,entrega,numero,revision,creado_por,vence)
  values(g.id,t.id,d.entrega,num,p_revision,auth.uid(),least(fin,now()+interval '48 hours')) returning * into cambio;
 end if;
 return jsonb_build_object('entrada',t.id,'numero',num,'token',cambio.token,'vence',least(cambio.vence,fin));
end $fn$;

-- A private link reveals no current name or QR before submission. The client
-- creates a separate random receipt so only that browser can recover a lost response.
create function mgk_private.nombre_invitado_v259(p_token uuid,p_accion text,p_nombre text,p_solicitud uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 cambio mgk_private.cambios_nombre_v259; ev public.eventos; g mgk_private.grupos_v15;
 t public.entradas; d mgk_private.entrega_actual_v240; nombre text; base jsonb;
 no_disponible constant text:='Este enlace ya no está disponible. Pide al responsable que lo revise.';
begin
 if p_token is null or p_accion is null or p_accion not in ('ver','guardar') then raise exception '%',no_disponible; end if;
 select * into cambio from mgk_private.cambios_nombre_v259 where token=p_token and cancelado_en is null and vence>clock_timestamp();
 if not found then raise exception '%',no_disponible; end if;
 select e.* into ev from public.eventos e join mgk_private.grupos_v15 x on x.evento_id=e.id
 where x.id=cambio.grupo_id and e.activo is true for update of e;
 if not found then raise exception '%',no_disponible; end if;
 select * into g from mgk_private.grupos_v15 where id=cambio.grupo_id and evento_id=ev.id and cancelada_en is null and fusionada_en is null for update;
 if not found then raise exception '%',no_disponible; end if;
 select * into t from public.entradas where id=cambio.entrada_id and grupo_v15=g.id and evento_id=ev.id for update;
 if not found or t.anulada or t.utilizada or t.fecha_acceso is not null then raise exception '%',no_disponible; end if;
 select * into d from mgk_private.entrega_actual_v240 where entrada_id=t.id for update;
 select * into cambio from mgk_private.cambios_nombre_v259 where token=p_token for update;
 if not found or cambio.cancelado_en is not null or cambio.vence<=clock_timestamp()
  or coalesce(ev.fecha_fin,ev.fecha+interval '24 hours','-infinity'::timestamptz)<=clock_timestamp()
  or cambio.entrega is distinct from d.entrega or d.aceptada_en is null
  or cambio.revision is distinct from t.envio_revision_v220
  or not exists(select 1 from mgk_private.entrada_numeros_v240 where entrada_id=t.id and grupo_id=g.id and numero=cambio.numero)
 then raise exception '%',no_disponible; end if;
 base:=jsonb_build_object('numero',cambio.numero,'fecha',ev.fecha,'local_nombre',(select l.nombre from mgk_private.locales l where l.id=ev.local_id));
 if cambio.guardado_en is not null then
  if cambio.solicitud is distinct from p_solicitud then raise exception '%',no_disponible; end if;
 elsif p_accion='ver' then
  return base||jsonb_build_object('estado','pendiente');
 else
  if p_solicitud is null or p_solicitud=p_token then raise exception 'Actualiza la página e inténtalo otra vez.'; end if;
  nombre:=btrim(regexp_replace(p_nombre,'[[:space:]]+',' ','g'));
  if nombre is null or char_length(nombre) not between 1 and 120 or nombre ~ '[[:cntrl:]]'
     or nombre ~ U&'[\202A-\202E\2066-\2069\200B-\200F\FEFF]' then raise exception 'Escribe tu nombre y apellidos.'; end if;
  update public.entradas set invitado_v15=nombre,envio_revision_v220=gen_random_uuid()
   where id=t.id returning * into t;
  update mgk_private.cambios_nombre_v259 set guardado_en=now(),solicitud=p_solicitud,revision=t.envio_revision_v220
   where token=p_token;
 end if;
 return base||jsonb_build_object('estado','guardado','reserva',g.nombre,'ticket',
  jsonb_build_object('nombre',t.invitado_v15,'codigo',t.codigo,'consumiciones',t.consumiciones,
   'tipo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),'responsable',t.responsable_v16));
end $fn$;

create function public.mgk_nombre_admin_v259(p_grupo uuid,p_entrada uuid,p_revision uuid,p_accion text,p_token uuid default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select mgk_private.nombre_admin_v259(p_grupo,p_entrada,p_revision,p_accion,p_token)
$fn$;
create function public.mgk_nombre_invitado_v259(p_token uuid,p_accion text,p_nombre text default null,p_solicitud uuid default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select mgk_private.nombre_invitado_v259(p_token,p_accion,p_nombre,p_solicitud)
$fn$;
revoke all on function mgk_private.nombre_admin_v259(uuid,uuid,uuid,text,uuid),public.mgk_nombre_admin_v259(uuid,uuid,uuid,text,uuid),
 mgk_private.nombre_invitado_v259(uuid,text,text,uuid),public.mgk_nombre_invitado_v259(uuid,text,text,uuid) from public, anon, authenticated;
grant execute on function mgk_private.nombre_admin_v259(uuid,uuid,uuid,text,uuid),public.mgk_nombre_admin_v259(uuid,uuid,uuid,text,uuid) to authenticated;
grant execute on function mgk_private.nombre_invitado_v259(uuid,text,text,uuid),public.mgk_nombre_invitado_v259(uuid,text,text,uuid) to anon;
