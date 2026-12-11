-- V244: cancel one unused guest entry, keeping its identity and every other QR.
-- Existing payments and prior reservation rows are not rewritten by this DDL.
alter table mgk_private.reserva_cambios_v210
 drop constraint reserva_cambios_v210_accion_check;
alter table mgk_private.reserva_cambios_v210
 add constraint reserva_cambios_v210_accion_check
 check(accion in ('editar','anadir','oferta','fusionar','anular'));

-- A single stable SQL snapshot supplies both the displayed figures and revision.
-- This helper is private; its caller first checks the owner and selected venue.
create function mgk_private.reserva_anulacion_previa_v244(p_grupo uuid,p_entrada uuid)
returns jsonb language sql stable set search_path='' as $f$
 with entrada as (
  select g.id as grupo,g.total,g.abonado,g.cancelada_en,g.fusionada_en,e.activo,
   t.id,t.precio,t.anulada,t.responsable_v16,t.utilizada,t.fecha_acceso,
   coalesce(t.consumiciones_utilizadas,0) as consumidas,coalesce(t.ropero_utilizado,false) as ropero_usado,
   exists(select 1 from public.accesos a where a.entrada_id=t.id) as tiene_acceso,
   (select count(*) from public.entradas x where x.grupo_v15=g.id and x.anulada is not true) as personas,
   mgk_private.v15_detalle(g.id) as reserva
  from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id
  join public.entradas t on t.grupo_v15=g.id and t.id=p_entrada
  where g.id=p_grupo
 ), revision as (
  select *,case
   when cancelada_en is not null or fusionada_en is not null or activo is not true then 'Esta reserva ya no está disponible.'
   when anulada is true then 'Esta entrada ya está anulada.'
   when responsable_v16 is true then 'Es la entrada del responsable. Conserva su entrada y revisa el responsable antes de eliminarla.'
   when utilizada is true or fecha_acceso is not null or tiene_acceso then 'Esta entrada ya registró un acceso y no se puede eliminar.'
   when consumidas>0 then 'Esta entrada ya utilizó consumiciones y no se puede eliminar.'
   when ropero_usado then 'Esta entrada ya utilizó el ropero y no se puede eliminar.'
   when precio is null or precio<0 or precio>total or precio<>round(precio,2) then 'Revisa el importe de esta entrada antes de eliminarla.'
   else null end as bloqueo_previo
  from entrada
 ), resumen as (
  select *,coalesce(bloqueo_previo,case when abonado>total-precio then
   'El dinero recibido supera el nuevo total. Revisa y registra primero la devolución o la corrección del cobro; no se descontará dinero recibido automáticamente.' end) as bloqueo,
   jsonb_build_object('personas',personas,'total',total,'abonado',abonado,'pendiente',total-abonado) as antes
  from revision
 ) select jsonb_build_object(
  'reserva',reserva,
  'entrada',(select x from jsonb_array_elements(reserva->'entradas') x where (x->>'id')::uuid=r.id),
  'revision',reserva->>'revision','puede_anular',bloqueo is null,'motivo_bloqueo',bloqueo,'importe',precio,
  'antes',antes,'despues',case when bloqueo is null then
   jsonb_build_object('personas',personas-1,'total',total-precio,'abonado',abonado,'pendiente',total-precio-abonado)
   else antes end,
  'a_devolver',case when bloqueo_previo is null then greatest(0,abonado-(total-precio)) else 0 end)
 from resumen r
$f$;
revoke all on function mgk_private.reserva_anulacion_previa_v244(uuid,uuid) from public,anon,authenticated;

-- All previous edit actions keep their existing implementation. The retired
-- helper cannot be called directly by authenticated clients.
alter function mgk_private.reserva_editar_v210(text,jsonb) rename to reserva_editar_pre_anulacion_v244;
revoke all on function mgk_private.reserva_editar_pre_anulacion_v244(text,jsonb) from public,anon,authenticated;

create function mgk_private.reserva_editar_v210(p_accion text,p_datos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare
 lid uuid;gid uuid;tid uuid;eid uuid;req uuid;cod uuid;motivo text;payload jsonb;
 g mgk_private.grupos_v15;t public.entradas;ev public.eventos;
 anterior mgk_private.reserva_cambios_v210;previa jsonb;antes jsonb;despues jsonb;
begin
 if p_accion is null or p_accion not in ('preparar_anulacion','anular','buscar_qr') then
  return mgk_private.reserva_editar_pre_anulacion_v244(p_accion,p_datos);
 end if;
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Solo el jefe puede eliminar entradas'; end if;
 lid:=mgk_private.local_exigir();gid:=(p_datos->>'grupo')::uuid;
 if gid is null then raise exception 'Indica la reserva'; end if;
 select x.* into g from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=gid and e.local_id=lid;
 if not found then raise exception 'Reserva no autorizada en este local'; end if;
 if p_accion='buscar_qr' then
  cod:=(p_datos->>'codigo')::uuid;
  select x.id into tid from public.entradas x where x.grupo_v15=gid and x.codigo=cod;
  -- The same response covers nonexistent, other-reservation and other-venue QR.
  -- Never scan/validate an access merely to identify a guest entry.
  if tid is null then raise exception 'Este QR no pertenece a esta reserva'; end if;
  return jsonb_build_object('reserva',mgk_private.v15_detalle(gid),'entrada_id',tid);
 end if;
 tid:=(p_datos->>'entrada')::uuid;
 if tid is null then raise exception 'Selecciona la entrada'; end if;
 if p_accion='preparar_anulacion' then
  previa:=mgk_private.reserva_anulacion_previa_v244(gid,tid);
  if previa is null then raise exception 'Esta entrada no pertenece a esta reserva'; end if;
  return previa;
 end if;
 req:=(p_datos->>'solicitud')::uuid;motivo:=trim(p_datos->>'motivo');
 if req is null then raise exception 'Solicitud necesaria'; end if;
 if motivo is null or length(motivo) not between 3 and 300 then raise exception 'Escribe el motivo de la eliminación'; end if;
 payload:=p_datos-'revision';
 perform pg_advisory_xact_lock(hashtextextended(req::text,210));
 select * into anterior from mgk_private.reserva_cambios_v210 where solicitud=req;
 if found then
  if anterior.local_id<>lid or anterior.grupo_id<>gid or anterior.actor<>auth.uid()
   or anterior.accion<>'anular' or anterior.datos<>payload then raise exception 'Solicitud incompatible'; end if;
  return mgk_private.v15_detalle(gid);
 end if;
 eid:=g.evento_id;
 -- Same event -> group -> entries order as edit, payment and admission paths.
 perform 1 from public.eventos where id=eid and local_id=lid for update;
 perform 1 from mgk_private.grupos_v15 where id=gid for update;
 perform 1 from public.entradas where grupo_v15=gid order by id for update;
 select * into g from mgk_private.grupos_v15 where id=gid;
 select * into ev from public.eventos where id=g.evento_id;
 if g.evento_id<>eid or ev.local_id<>lid then raise exception 'La reserva cambió. Actualiza y vuelve a revisar.'; end if;
 if g.fusionada_en is not null or g.cancelada_en is not null or ev.activo is not true then raise exception 'Reserva no disponible'; end if;
 if p_datos->>'revision' is distinct from mgk_private.reserva_revision_v210(gid) then raise exception 'La reserva cambió. Actualiza y revisa antes de eliminar la entrada.'; end if;
 select * into t from public.entradas where id=tid and grupo_v15=gid;
 if not found then raise exception 'Esta entrada no pertenece a esta reserva'; end if;
 previa:=mgk_private.reserva_anulacion_previa_v244(gid,tid);
 if (previa->>'puede_anular')::boolean is not true then raise exception '%',coalesce(previa->>'motivo_bloqueo','Entrada no disponible'); end if;
 antes:=jsonb_build_object('destino',mgk_private.reserva_resumen_v210(gid),'entrada',to_jsonb(t),
  'numero_paquete',(select numero from mgk_private.entrada_numeros_v240 where entrada_id=tid));
 update public.entradas set anulada=true where id=tid returning * into t;
 update mgk_private.grupos_v15 set total=total-t.precio where id=gid returning * into g;
 update public.entradas set pagada=(g.abonado=g.total)
  where grupo_v15=gid and anulada is not true and pagada is distinct from (g.abonado=g.total);
 -- evento.aforo remains its physical capacity. Door counts and reservation
 -- totals use active rows, and cancellation must not shrink a shared event.
 despues:=mgk_private.reserva_resumen_v210(gid)||jsonb_build_object('entrada',to_jsonb(t),
  'numero_paquete',(select numero from mgk_private.entrada_numeros_v240 where entrada_id=tid));
 insert into mgk_private.reserva_cambios_v210(solicitud,local_id,grupo_id,accion,actor,datos,antes,despues,ajuste_abonado)
 values(req,lid,gid,'anular',auth.uid(),payload,antes,despues,0);
 return mgk_private.v15_detalle(gid);
end $f$;
revoke all on function mgk_private.reserva_editar_v210(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.reserva_editar_v210(text,jsonb) to authenticated;

-- Refresh the public wrapper too, invalidating a pooled SQL plan that may have
-- resolved the old private function before it was renamed above.
create or replace function public.mgk_reserva_editar(p_accion text,p_datos jsonb) returns jsonb
language sql security invoker set search_path='' as $$select mgk_private.reserva_editar_v210(p_accion,p_datos)$$;
revoke all on function public.mgk_reserva_editar(text,jsonb) from public,anon,authenticated;
grant execute on function public.mgk_reserva_editar(text,jsonb) to authenticated;

comment on function mgk_private.reserva_editar_v210(text,jsonb) is
 'V244: owner-only preview, read-only QR lookup and audited cancellation of one unused guest ticket. Existing editing actions are preserved; received money is never silently reduced.';
