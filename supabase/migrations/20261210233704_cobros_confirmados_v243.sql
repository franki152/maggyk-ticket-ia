-- V243: acknowledge each received-payment attempt exactly once. No existing
-- balances, payments, invitations, access decisions or QR codes are rewritten.
-- A rejected financial snapshot is terminal for that request UUID: retrying it
-- after a later correction must never turn a review into a new payment.
create table mgk_private.cobros_solicitudes_v243 (
 solicitud uuid primary key,
 local_id uuid not null references mgk_private.locales(id),
 grupo_id uuid not null references mgk_private.grupos_v15(id),
 registrado_por uuid not null,
 datos jsonb not null,
 estado text not null check(estado in ('registrado','revisar')),
 motivo text not null default '',
 resuelta timestamptz not null default now()
);
create index cobros_solicitudes_v243_local_idx on mgk_private.cobros_solicitudes_v243(local_id);
create index cobros_solicitudes_v243_grupo_idx on mgk_private.cobros_solicitudes_v243(grupo_id);
alter table mgk_private.cobros_solicitudes_v243 enable row level security;
revoke all on mgk_private.cobros_solicitudes_v243 from public,anon,authenticated;

-- Keep every unrelated legacy action in the existing implementation. The old
-- implementation is private so a caller cannot bypass request-payload checks.
alter function mgk_private.v15_admin(text,jsonb) rename to v15_admin_pre_cobros_v243;
revoke all on function mgk_private.v15_admin_pre_cobros_v243(text,jsonb) from public,anon,authenticated;

create function mgk_private.v15_admin(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare lid uuid; gid uuid; req uuid; cantidad numeric; forma text;
 pago mgk_private.pagos_v15; intento mgk_private.cobros_solicitudes_v243;
begin
 if p_accion is distinct from 'pagar' then
  return mgk_private.v15_admin_pre_cobros_v243(p_accion,p_datos);
 end if;
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 gid:=(p_datos->>'grupo')::uuid; req:=(p_datos->>'solicitud')::uuid;
 cantidad:=(p_datos->>'importe')::numeric; forma:=p_datos->>'metodo';
 if req is null or cantidad is null or cantidad<=0 or cantidad>9999999999.99
  or cantidad<>round(cantidad,2) or forma is null or forma not in ('efectivo','tarjeta','transferencia','otro')
 then raise exception 'Pago inválido'; end if;
 if not exists(select 1 from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id where g.id=gid and e.local_id=lid)
 then raise exception 'Reserva no autorizada en este local'; end if;
 perform pg_advisory_xact_lock(hashtextextended(req::text,0));
 select * into intento from mgk_private.cobros_solicitudes_v243 where solicitud=req;
 if found then
  if intento.grupo_id<>gid or intento.local_id<>lid or intento.registrado_por<>auth.uid()
   or (intento.datos->>'importe')::numeric<>cantidad or intento.datos->>'metodo'<>forma
  then raise exception 'Solicitud de cobro incompatible'; end if;
  if intento.estado='revisar' then raise exception 'El saldo cambió. Revisa la reserva y confirma un nuevo cobro.'; end if;
 end if;
 select * into pago from mgk_private.pagos_v15 where solicitud=req;
 if found and (pago.grupo_id<>gid or pago.importe<>cantidad or pago.metodo<>forma or pago.registrado_por<>auth.uid())
 then raise exception 'Solicitud de cobro incompatible'; end if;
 return mgk_private.v15_admin_pre_cobros_v243(p_accion,p_datos);
end $f$;
revoke all on function mgk_private.v15_admin(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.v15_admin(text,jsonb) to authenticated;

create function mgk_private.reserva_cobrar_v243(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare
 lid uuid; gid uuid; eid uuid; req uuid; cantidad numeric; forma text;
 esperado_total numeric; esperado_abonado numeric; datos jsonb;
 g mgk_private.grupos_v15; pago mgk_private.pagos_v15; intento mgk_private.cobros_solicitudes_v243;
 estado text; motivo text:=''; activa boolean; disponible boolean; detalle jsonb;
begin
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Solo el jefe puede registrar o comprobar un cobro'; end if;
 lid:=mgk_private.local_exigir();
 if p_accion is null or p_accion not in ('registrar','consultar') then raise exception 'Acción de cobro inválida'; end if;
 gid:=(p_datos->>'grupo')::uuid; req:=(p_datos->>'solicitud')::uuid;
 cantidad:=(p_datos->>'importe')::numeric; forma:=p_datos->>'metodo';
 esperado_total:=(p_datos->>'total_esperado')::numeric; esperado_abonado:=(p_datos->>'abonado_esperado')::numeric;
 if gid is null or req is null or cantidad is null or cantidad<=0 or cantidad>9999999999.99 or cantidad<>round(cantidad,2)
  or forma is null or forma not in ('efectivo','tarjeta','transferencia','otro')
  or esperado_total is null or esperado_total<0 or esperado_total>9999999999.99 or esperado_total<>round(esperado_total,2)
  or esperado_abonado is null or esperado_abonado<0 or esperado_abonado>esperado_total or esperado_abonado<>round(esperado_abonado,2)
 then raise exception 'Datos de cobro inválidos'; end if;
 datos:=jsonb_build_object('grupo',gid,'importe',cantidad,'metodo',forma,'total_esperado',esperado_total,'abonado_esperado',esperado_abonado);
 select x.* into g from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=gid and e.local_id=lid;
 if not found then raise exception 'Reserva no autorizada en este local'; end if;
 -- Also serializes a legacy retry while a new caller resolves the same UUID.
 perform pg_advisory_xact_lock(hashtextextended(req::text,0));
 select * into intento from mgk_private.cobros_solicitudes_v243 where solicitud=req;
 if found then
  if intento.local_id<>lid or intento.grupo_id<>gid or intento.registrado_por<>auth.uid() or intento.datos<>datos
  then raise exception 'Solicitud de cobro incompatible'; end if;
  estado:=intento.estado; motivo:=intento.motivo;
 else
  select * into pago from mgk_private.pagos_v15 where solicitud=req;
  if found then
   if pago.grupo_id<>gid or pago.importe<>cantidad or pago.metodo<>forma or pago.registrado_por<>auth.uid()
   then raise exception 'Solicitud de cobro incompatible'; end if;
   estado:='registrado';
   if p_accion='registrar' then
    insert into mgk_private.cobros_solicitudes_v243(solicitud,local_id,grupo_id,registrado_por,datos,estado)
    values(req,lid,gid,auth.uid(),datos,estado);
   end if;
  elsif p_accion='consultar' then
   -- This action never writes a payment, acknowledgment or rejected request.
   -- Absence is not a cancellation: the caller keeps the same UUID for retry.
   estado:='sin_confirmar';
  else
   eid:=g.evento_id;
   -- Same event -> group order as reservation edits, merges and legacy pagar.
   select e.activo into activa from public.eventos e where e.id=eid and e.local_id=lid for share;
   select * into g from mgk_private.grupos_v15 where id=gid for update;
   if g.evento_id<>eid or g.cancelada_en is not null or g.fusionada_en is not null or activa is not true then
    estado:='revisar';motivo:='La reserva ya no admite este cobro. Actualiza la lista de reservas.';
   elsif g.total<>esperado_total or g.abonado<>esperado_abonado then
    estado:='revisar';motivo:='El saldo cambió. Revisa el total recibido antes de confirmar un nuevo cobro.';
   elsif cantidad>g.total-g.abonado then
    estado:='revisar';motivo:='El importe supera lo pendiente. Revisa la reserva antes de confirmar un nuevo cobro.';
   else
    detalle:=mgk_private.v15_admin('pagar',p_datos);
    estado:='registrado';
   end if;
   insert into mgk_private.cobros_solicitudes_v243(solicitud,local_id,grupo_id,registrado_por,datos,estado,motivo)
   values(req,lid,gid,auth.uid(),datos,estado,motivo);
  end if;
 end if;
 select x.* into g from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=gid and e.local_id=lid;
 if not found then raise exception 'Reserva no autorizada en este local'; end if;
 disponible:=g.cancelada_en is null and g.fusionada_en is null and exists(select 1 from public.eventos where id=g.evento_id and activo is true);
 return jsonb_build_object('estado',estado,'solicitud',req,'grupo',gid,'importe',cantidad,'metodo',forma,
  'motivo',motivo,'disponible',disponible,'reserva',mgk_private.v15_detalle(gid));
end $f$;

create function public.mgk_reserva_cobrar(p_accion text,p_datos jsonb) returns jsonb
language sql set search_path='' as $f$ select mgk_private.reserva_cobrar_v243(p_accion,p_datos) $f$;
revoke all on function mgk_private.reserva_cobrar_v243(text,jsonb),public.mgk_reserva_cobrar(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.reserva_cobrar_v243(text,jsonb),public.mgk_reserva_cobrar(text,jsonb) to authenticated;

comment on function public.mgk_reserva_cobrar(text,jsonb) is
 'Jefe del local: registrar un cobro recibido con solicitud UUID y total/abonado esperados; consultar sólo resuelve su estado. Repetir exactamente la solicitud nunca duplica el pago. No realiza cargos bancarios.';
comment on table mgk_private.cobros_solicitudes_v243 is
 'Resoluciones privadas de intentos de cobro. Revisar es terminal para esa solicitud; sólo un nuevo cobro confirmado usa otro UUID. No altera el historial previo.';
