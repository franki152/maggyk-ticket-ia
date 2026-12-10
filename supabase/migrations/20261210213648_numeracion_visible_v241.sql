-- V241: one visible ticket number, using the existing immutable package number.
-- No ticket, QR, invitation, delivery, acceptance, price or admission row is changed.
-- Public group lists retain their previous privacy boundary: they do not expose
-- assigned guest names through the normalized client label.

create function mgk_private.entrada_cliente_generado_v241(t public.entradas,p_incluir_invitado boolean default true) returns boolean
language sql stable set search_path='' as $f$
 select not (p_incluir_invitado and t.invitado_v15 is not null) and exists(
  select 1 from mgk_private.entrada_numeros_v240 n
  join mgk_private.grupos_v15 g on g.id=n.grupo_id
  left join mgk_private.grupos_v15 origen on origen.id=n.grupo_origen
  where n.entrada_id=t.id and n.grupo_id=t.grupo_v15
   and (t.responsable_v16 is true or
    (t.cliente ~ '^.+ · [0-9]{3}$' and (
     regexp_replace(t.cliente,' · [0-9]{3}$','') in (g.nombre,origen.nombre)
     -- Merges made before V240 have grupo_origen backfilled to the destination.
     -- Their preserved source links identify the generated prefix without
     -- classifying arbitrary custom client names as generated labels.
     or exists(select 1 from mgk_private.reserva_enlaces_v210 enlace
      join mgk_private.grupos_v15 fuente on fuente.id=enlace.grupo_id
      where enlace.entrada_id=t.id and
       regexp_replace(t.cliente,' · [0-9]{3}$','')=fuente.nombre)
    )))
 )
$f$;
revoke all on function mgk_private.entrada_cliente_generado_v241(public.entradas,boolean) from public,anon,authenticated;

create function mgk_private.entrada_rotulo_v241(t public.entradas,p_incluir_invitado boolean default true) returns text
language sql stable set search_path='' as $f$
 select case
  when p_incluir_invitado and t.invitado_v15 is not null then t.invitado_v15
  when mgk_private.entrada_cliente_generado_v241(t,p_incluir_invitado) then (
   select g.nombre||' · '||lpad(n.numero::text,3,'0')
   from mgk_private.entrada_numeros_v240 n join mgk_private.grupos_v15 g on g.id=n.grupo_id
   where n.entrada_id=t.id and n.grupo_id=t.grupo_v15
  )
  else t.cliente
 end
$f$;
revoke all on function mgk_private.entrada_rotulo_v241(public.entradas,boolean) from public,anon,authenticated;


create or replace function mgk_private.v15_detalle(g uuid) returns jsonb
language sql stable set search_path='' as $f$
 select jsonb_build_object('seguimiento_version',240,'id',x.id,'token',x.token,'nombre',x.nombre,'total',x.total,'abonado',x.abonado,'pendiente',x.total-x.abonado,
 'revision',mgk_private.reserva_revision_v210(x.id),
 'evento',jsonb_build_object('id',e.id,'nombre',e.nombre,'fecha',e.fecha,'fecha_fin',e.fecha_fin,'activo',e.activo,'aforo',e.aforo,
  'fecha_local',to_char(e.fecha at time zone 'Europe/Madrid','YYYY-MM-DD'),
  'inicio_local',to_char(e.fecha at time zone 'Europe/Madrid','HH24:MI'),
  'fin_local',to_char(e.fecha_fin at time zone 'Europe/Madrid','HH24:MI'),
  'local_nombre',(select nombre from mgk_private.locales where id=e.local_id),'local_tema',(select tema from mgk_private.locales where id=e.local_id)),
 'entradas',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'responsable',t.responsable_v16,
  'personal',t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 v where v.entrada_propia_enlace=t.id),
  'cliente',mgk_private.entrada_rotulo_v241(t,false),'cliente_generado',mgk_private.entrada_cliente_generado_v241(t,false),'precio',t.precio,'pagada',x.abonado=x.total,'consumiciones',t.consumiciones,
  'consumidas',coalesce(t.consumiciones_utilizadas,0),'ropero_utilizado',coalesce(t.ropero_utilizado,false),
  'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),
  'ropero',t.ropero,'invitacion',t.invitacion_v15,'invitado',t.invitado_v15,'telefono',t.telefono_v15,
  'utilizada',t.utilizada,'anulada',t.anulada,
  'responsable_nombre',case when t.responsable_v16 then x.nombre else null end,
  'recepcion_entrega',(select entrega from mgk_private.entrega_actual_v240 where entrada_id=t.id),
  'numero_publico',case when t.id=propia.id then null else (select count(*) from public.entradas q
   where q.grupo_v15=x.id and q.id is distinct from propia.id and (q.cliente,q.id)<=(t.cliente,t.id)) end)
  ||mgk_private.envio_ficha_v220(t) order by t.cliente,t.id) from public.entradas t where t.grupo_v15=x.id),'[]'::jsonb))
 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id
 left join lateral(select id from public.entradas where grupo_v15=x.id and responsable_v16 and anulada is not true order by creada,id limit 1) propia on true
 where x.id=mgk_private.reserva_canonica_v210(g)
$f$;

create or replace function mgk_private.v15_ticket(p_token uuid) returns jsonb
language sql stable security definer set search_path='' as $f$
 select jsonb_build_object('recepcion_version',240,'seguimiento_version',240,
 'codigo',t.codigo,'responsable',t.responsable_v16,
 'responsable_nombre',case when t.responsable_v16 then g.nombre else null end,'nombre_reserva',g.nombre,
 'numero_paquete',(select numero from mgk_private.entrada_numeros_v240 where entrada_id=t.id),
 'cliente',mgk_private.entrada_rotulo_v241(t),'cliente_generado',mgk_private.entrada_cliente_generado_v241(t),'consumiciones',t.consumiciones,
 'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),
 'ropero',t.ropero,'utilizada',t.utilizada,
 'evento',jsonb_build_object('nombre',e.nombre,'fecha',e.fecha,'local_nombre',(select nombre from mgk_private.locales where id=e.local_id),'local_tema',(select tema from mgk_private.locales where id=e.local_id)))
 from public.entradas t join mgk_private.grupos_v15 g on g.id=t.grupo_v15 join public.eventos e on e.id=t.evento_id
 where t.invitacion_v15=p_token and t.anulada is not true and e.activo is true and g.cancelada_en is null
$f$;

create or replace function mgk_private.envio_mutar_v220(p_accion text,p_grupo uuid,p_entrada uuid,p_datos jsonb,p_canal text,p_enlace uuid,p_legacy boolean default false) returns jsonb
language plpgsql set search_path='' as $f$
declare
 t public.entradas; anterior mgk_private.envios_auditoria_v220; req uuid; revision uuid; intento uuid;
 payload jsonb; antes jsonb; motivo text; nom text; tel text; lid uuid; es_personal boolean; recibido timestamptz;
begin
 if p_canal not in ('jefe','enlace') or p_accion not in ('preparar','confirmar','reactivar','asignar','confirmar_anterior') then raise exception 'Acción inválida'; end if;
 req:=nullif(p_datos->>'solicitud','')::uuid;
 if req is null then if p_legacy then req:=gen_random_uuid(); else raise exception 'Solicitud necesaria. Actualiza la pantalla.'; end if; end if;
 payload:=p_datos-'revision'-'solicitud';
 perform pg_advisory_xact_lock(hashtextextended(req::text,220));
 select * into t from public.entradas where id=p_entrada and grupo_v15=p_grupo for update;
 if not found or t.anulada is true then raise exception 'Entrada no disponible'; end if;
 if t.utilizada is true then raise exception 'La entrada ya se utilizó. No se puede modificar su envío.'; end if;
 es_personal:=t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 x where x.entrada_propia_enlace=t.id);
 if es_personal and not (p_accion='reactivar' and p_canal='jefe') then raise exception 'Es una entrada personal. Solo el jefe puede recuperarla.'; end if;
 select aceptada_en into recibido from mgk_private.entrega_actual_v240 where entrada_id=t.id;
 select * into anterior from mgk_private.envios_auditoria_v220 where solicitud=req;
 if found then
  if anterior.entrada_id<>t.id or anterior.canal<>p_canal or anterior.enlace_id is distinct from p_enlace
   or (p_canal='jefe' and anterior.actor is distinct from auth.uid()) or anterior.accion<>p_accion or anterior.datos<>payload then raise exception 'Solicitud incompatible'; end if;
  if recibido is not null and p_accion<>'reactivar' then
   if p_accion in ('confirmar','confirmar_anterior') then return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'estado','recibida','bloqueada',true); end if;
   raise exception 'Esta entrada ya tiene recepción confirmada. El jefe debe reactivarla para enviarla otra vez.';
  end if;
  if p_accion='reactivar' then return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'estado',(mgk_private.envio_ficha_v220(t)->>'envio_estado'),'bloqueada',t.estado_envio_v15='confirmado'); end if;
  if anterior.preparacion is null or t.envio_preparacion_v220 is distinct from anterior.preparacion then raise exception 'El intento de envío cambió. Actualiza antes de continuar.'; end if;
  if p_accion in ('preparar','asignar') and t.estado_envio_v15='preparado' then
   return jsonb_build_object('entrada',t.id,'invitacion',t.invitacion_v15,'cliente',mgk_private.entrada_rotulo_v241(t),'cliente_generado',mgk_private.entrada_cliente_generado_v241(t),'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','preparada','bloqueada',false)||mgk_private.entrega_datos_v240(t.id);
  elsif p_accion in ('confirmar','confirmar_anterior') and t.estado_envio_v15='confirmado' and t.envio_confirmado_en_v220 is not null then
   return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','confirmada','bloqueada',true);
  end if;
  raise exception 'El estado del envío cambió. Actualiza antes de continuar.';
 end if;
 revision:=nullif(p_datos->>'revision','')::uuid;
 if not p_legacy and revision is distinct from t.envio_revision_v220 then raise exception 'El envío cambió. Actualiza antes de continuar.'; end if;
 if p_legacy and revision is not null and revision is distinct from t.envio_revision_v220 then raise exception 'El envío cambió. Actualiza antes de continuar.'; end if;
 if recibido is not null and p_accion<>'reactivar' then
  if p_accion in ('confirmar','confirmar_anterior') then return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'estado','recibida','bloqueada',true); end if;
  raise exception 'Esta entrada ya tiene recepción confirmada. El jefe debe reactivarla para enviarla otra vez.';
 end if;
 antes:=mgk_private.envio_snapshot_v220(t);
 if p_canal='jefe' then
  motivo:=trim(p_datos->>'motivo');
  if motivo is null or length(motivo) not between 3 and 500 then raise exception 'Indica el motivo de la modificación del envío'; end if;
 else motivo:=case p_accion when 'confirmar' then 'Marcado manualmente desde el enlace de reparto; entrega no verificada' when 'confirmar_anterior' then 'El responsable declara que envió esta entrada anteriormente; entrega no verificada' when 'asignar' then 'Preparación con asignación; envío no confirmado' else 'Enlace preparado; envío no confirmado' end; end if;
 if p_accion='reactivar' then
  if p_canal<>'jefe' then raise exception 'Solo el jefe puede reactivar un envío'; end if;
  if t.estado_envio_v15='pendiente' and recibido is null and not es_personal then raise exception 'La entrada ya está disponible para preparar'; end if;
  update mgk_private.entrega_actual_v240 set entrega=gen_random_uuid(),acepta_legacy=false,creada=now(),aceptada_en=null where entrada_id=t.id;
  update public.entradas set estado_envio_v15='pendiente',enviada=false,fecha_envio=null,
   envio_revision_v220=gen_random_uuid(),envio_preparacion_v220=null,envio_preparado_en_v220=null,
   envio_confirmado_en_v220=null,envio_confirmado_por_v220=null,envio_confirmacion_v220=null
   where id=t.id returning * into t;
 elsif p_accion in ('preparar','asignar') then
  if t.estado_envio_v15='confirmado' then
   if t.envio_confirmado_en_v220 is null then raise exception 'Este envío anterior no está confirmado. Pide al jefe que lo reactive.';
   else raise exception 'La entrada está marcada como enviada. El jefe debe reactivarla para intentarlo otra vez.'; end if;
  end if;
  if p_accion='asignar' then
   nom:=trim(p_datos->>'nombre'); tel:=p_datos->>'telefono';
   if nom is null or length(nom) not between 1 and 120 or tel is null or tel !~ '^[0-9]{8,15}$' then raise exception 'Datos del invitado inválidos'; end if;
   if exists(select 1 from public.entradas where grupo_v15=p_grupo and id<>t.id and telefono_v15=tel) then raise exception 'Este teléfono ya tiene una entrada asignada'; end if;
  end if;
  if t.estado_envio_v15<>'preparado' or t.envio_preparacion_v220 is null
   or (p_accion='asignar' and (nom is distinct from t.invitado_v15 or tel is distinct from t.telefono_v15)) then
   if p_accion='asignar' and (nom is distinct from t.invitado_v15 or tel is distinct from t.telefono_v15) then
    update mgk_private.entrega_actual_v240 set entrega=gen_random_uuid(),acepta_legacy=false,creada=now(),aceptada_en=null where entrada_id=t.id;
   end if;
   update public.entradas set estado_envio_v15='preparado',enviada=false,fecha_envio=null,
    invitado_v15=case when p_accion='asignar' then nom else invitado_v15 end,
    telefono_v15=case when p_accion='asignar' then tel else telefono_v15 end,
    envio_revision_v220=gen_random_uuid(),envio_preparacion_v220=gen_random_uuid(),envio_preparado_en_v220=now(),
    envio_confirmado_en_v220=null,envio_confirmado_por_v220=null,envio_confirmacion_v220=null
    where id=t.id returning * into t;
  end if;
 else
  if p_accion='confirmar_anterior' then
   if p_canal<>'enlace' or t.estado_envio_v15<>'confirmado' or t.envio_confirmado_en_v220 is not null then raise exception 'Solo se puede confirmar un envío anterior sin confirmar'; end if;
  elsif p_canal='enlace' then
   intento:=nullif(p_datos->>'preparacion','')::uuid;
   if t.estado_envio_v15<>'preparado' or intento is null or intento is distinct from t.envio_preparacion_v220 then raise exception 'Prepara de nuevo esta entrada antes de confirmar el envío'; end if;
  elsif t.estado_envio_v15='confirmado' and t.envio_confirmado_en_v220 is not null then raise exception 'La entrada ya está marcada como enviada'; end if;
  update public.entradas set estado_envio_v15='confirmado',enviada=true,fecha_envio=now(),
   envio_revision_v220=gen_random_uuid(),envio_preparacion_v220=coalesce(envio_preparacion_v220,gen_random_uuid()),
   envio_confirmado_en_v220=now(),envio_confirmado_por_v220=case when p_canal='jefe' then auth.uid() else null end,
   envio_confirmacion_v220=case when p_canal='jefe' then 'manual_jefe' else 'manual_publico' end
   where id=t.id returning * into t;
 end if;
 select e.local_id into lid from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id where g.id=p_grupo;
 insert into mgk_private.envios_auditoria_v220(solicitud,local_id,grupo_id,entrada_id,enlace_id,canal,actor,accion,motivo,datos,antes,despues,preparacion)
 values(req,lid,p_grupo,t.id,p_enlace,p_canal,case when p_canal='jefe' then auth.uid() else null end,p_accion,motivo,payload,antes,mgk_private.envio_snapshot_v220(t),t.envio_preparacion_v220);
 if p_accion in ('preparar','asignar') then
  return jsonb_build_object('entrada',t.id,'invitacion',t.invitacion_v15,'cliente',mgk_private.entrada_rotulo_v241(t),'cliente_generado',mgk_private.entrada_cliente_generado_v241(t),'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','preparada','bloqueada',false)||mgk_private.entrega_datos_v240(t.id);
 end if;
 return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,
  'estado',case when p_accion in ('confirmar','confirmar_anterior') then 'confirmada' else 'disponible' end,'bloqueada',p_accion in ('confirmar','confirmar_anterior'));
end $f$;

CREATE OR REPLACE FUNCTION mgk_private.mgk_validar(p_evento uuid, p_codigo uuid, p_accion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lid uuid; t public.entradas; ev public.eventos; estado text; g mgk_private.grupos_v15;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 if not exists(select 1 from public.eventos where id=p_evento and local_id=lid) then return jsonb_build_object('estado','NO_EXISTE'); end if;
 if p_accion not in ('entrada','consumicion','ropero') or p_accion is null then raise exception 'Acción inválida'; end if;
 select * into ev from public.eventos where id=p_evento for share;
 select * into t from public.entradas where codigo=p_codigo and evento_id=p_evento;
 if found and t.grupo_v15 is not null then select * into g from mgk_private.grupos_v15 where id=t.grupo_v15 for share; end if;
 select * into t from public.entradas where codigo=p_codigo and evento_id=p_evento for update;
 if not found then return jsonb_build_object('estado','NO_EXISTE'); end if;
 select * into ev from public.eventos where id=p_evento;
 if t.anulada is true or g.cancelada_en is not null then estado:='ANULADA';
 elsif ev.activo is not true then estado:='EVENTO_INACTIVO';
 elsif p_accion<>'entrada' and t.grupo_v15 is not null and (g.id is null or g.abonado<g.total) then estado:='PENDIENTE_PAGO';
 elsif p_accion<>'entrada' and t.pagada is not true then estado:='PENDIENTE_PAGO';
 -- El horario es informativo para puerta; cada QR permite un solo acceso.
 elsif p_accion<>'entrada' and (now()<ev.fecha or (ev.fecha_fin is not null and now()>=ev.fecha_fin)) then estado:='FUERA_HORARIO';
 elsif p_accion='entrada' then
  if t.utilizada is true then estado:='DUPLICADA';
  else update public.entradas set utilizada=true,fecha_acceso=now() where id=t.id returning * into t;
   insert into public.accesos(entrada_id,empleado_id,fecha_acceso) values(t.id,(select id from public.empleados where id=auth.uid()),t.fecha_acceso); estado:='VALIDA'; end if;
 elsif t.utilizada is not true then estado:='SIN_ACCESO';
 elsif p_accion='consumicion' then
  if coalesce(t.consumiciones_utilizadas,0)>=coalesce(t.consumiciones,0) then estado:='SIN_CONSUMICIONES';
  else update public.entradas set consumiciones_utilizadas=coalesce(consumiciones_utilizadas,0)+1 where id=t.id returning * into t; estado:='VALIDA'; end if;
 else
  if t.ropero is not true or t.ropero_utilizado is true then estado:='SIN_ROPERO';
  else update public.entradas set ropero_utilizado=true where id=t.id returning * into t; estado:='VALIDA'; end if;
 end if;
 return jsonb_build_object('estado',estado,'responsable',t.responsable_v16,'cliente',mgk_private.entrada_rotulo_v241(t),'cliente_generado',mgk_private.entrada_cliente_generado_v241(t),'numero_paquete',(select numero from mgk_private.entrada_numeros_v240 where entrada_id=t.id),'nombre_reserva',g.nombre,'grupo',g.nombre,'pendiente',case when g.id is not null then g.total-g.abonado else case when t.pagada is true then 0 else t.precio end end,'fecha_acceso',t.fecha_acceso,'restantes',greatest(0,coalesce(t.consumiciones,0)-coalesce(t.consumiciones_utilizadas,0)));
end $function$;
