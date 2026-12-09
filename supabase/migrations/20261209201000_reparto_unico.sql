CREATE OR REPLACE FUNCTION mgk_private.v15_reparto(p_token uuid, p_accion text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g mgk_private.grupos_v15; t public.entradas; nom text; tel text; detalle jsonb;
begin
 select x.* into g from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.token=p_token and x.cancelada_en is null and e.activo is true and (e.fecha_fin is null or e.fecha_fin>now()) for update of x;
 if not found then raise exception 'Enlace no válido o evento cerrado'; end if;
 if p_accion='ver' then
  detalle:=mgk_private.v15_detalle(g.id) - 'total' - 'abonado' - 'pendiente' - 'token';
  return jsonb_set(detalle,'{entradas}',coalesce((select jsonb_agg(x - 'invitacion' - 'telefono' - 'invitado') from jsonb_array_elements(detalle->'entradas') x),'[]'::jsonb));
 end if;
 select * into t from public.entradas where grupo_v15=g.id and id=(p_datos->>'entrada')::uuid for update;
 if not found or t.anulada is true or t.utilizada is true then raise exception 'Entrada no modificable'; end if;
 if p_accion='repartir_una_vez' then
  if t.estado_envio_v15='confirmado' then raise exception 'Esta entrada ya está repartida y bloqueada'; end if;
  update public.entradas set estado_envio_v15='confirmado',enviada=true,fecha_envio=coalesce(fecha_envio,now()) where id=t.id returning * into t;
  return jsonb_build_object('invitacion',t.invitacion_v15,'cliente',coalesce(t.invitado_v15,t.cliente),'bloqueada',true);
 elsif p_accion='asignar' then
  nom:=trim(p_datos->>'nombre'); tel:=p_datos->>'telefono';
  if nom is null or length(nom) not between 1 and 120 or tel is null or tel !~ '^[0-9]{8,15}$' then raise exception 'Datos del invitado inválidos'; end if;
  if t.estado_envio_v15='confirmado' then raise exception 'Entrada ya enviada. Usa reenviar al mismo invitado.'; end if;
  if exists(select 1 from public.entradas where grupo_v15=g.id and id<>t.id and telefono_v15=tel) then raise exception 'Este teléfono ya tiene una entrada asignada'; end if;
  update public.entradas set invitado_v15=nom,telefono_v15=tel,estado_envio_v15='preparado' where id=t.id;
 elsif p_accion='confirmar' then
  if t.estado_envio_v15 not in ('preparado','confirmado') then raise exception 'Primero prepara el envío'; end if;
  update public.entradas set estado_envio_v15='confirmado',enviada=true,fecha_envio=coalesce(fecha_envio,now()) where id=t.id;
 else raise exception 'Acción inválida'; end if;
 detalle:=mgk_private.v15_detalle(g.id) - 'total' - 'abonado' - 'pendiente' - 'token';
 return jsonb_set(detalle,'{entradas}',coalesce((select jsonb_agg(x - 'invitacion' - 'telefono' - 'invitado') from jsonb_array_elements(detalle->'entradas') x),'[]'::jsonb));
end $function$
;
