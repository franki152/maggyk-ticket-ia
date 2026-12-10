-- V22: preparing a link is not evidence that a guest received it.
-- Existing sending/use/QR fields stay untouched by this migration. Historical
-- confirmado rows have no V22 manual evidence and are displayed as anterior.
alter table public.entradas
 add column envio_revision_v220 uuid not null default gen_random_uuid(),
 add column envio_preparacion_v220 uuid,
 add column envio_preparado_en_v220 timestamptz,
 add column envio_confirmado_en_v220 timestamptz,
 add column envio_confirmado_por_v220 uuid,
 add column envio_confirmacion_v220 text check(envio_confirmacion_v220 in ('manual_jefe','manual_publico'));

create table mgk_private.envios_auditoria_v220 (
 solicitud uuid primary key,
 local_id uuid not null references mgk_private.locales(id),
 grupo_id uuid not null references mgk_private.grupos_v15(id),
 entrada_id uuid not null references public.entradas(id),
 enlace_id uuid references mgk_private.grupos_v15(id),
 canal text not null check(canal in ('jefe','enlace')),
 actor uuid,
 accion text not null check(accion in ('preparar','confirmar','reactivar','asignar')),
 motivo text not null,
 datos jsonb not null,
 antes jsonb not null,
 despues jsonb not null,
 preparacion uuid,
 creado timestamptz not null default now()
);
create index envios_auditoria_entrada_v220 on mgk_private.envios_auditoria_v220(entrada_id,creado);
create index envios_auditoria_grupo_v220 on mgk_private.envios_auditoria_v220(grupo_id);
create index envios_auditoria_enlace_v220 on mgk_private.envios_auditoria_v220(enlace_id) where enlace_id is not null;
create index envios_auditoria_local_v220 on mgk_private.envios_auditoria_v220(local_id);
alter table mgk_private.envios_auditoria_v220 enable row level security;
revoke all on mgk_private.envios_auditoria_v220 from public,anon,authenticated;

create function mgk_private.envio_ficha_v220(t public.entradas) returns jsonb
language sql stable set search_path='' as $f$
 with estado as (
  select t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 g where g.entrada_propia_enlace=t.id) as personal,
   case when t.estado_envio_v15='confirmado' and t.envio_confirmado_en_v220 is not null then 'confirmado'
    when t.estado_envio_v15='confirmado' then 'anterior' else t.estado_envio_v15 end as envio
 ), visible as (
  select *,case when t.anulada is true then 'anulada' when t.utilizada is true then 'utilizada' when personal then 'personal'
   when envio='confirmado' then 'confirmada' when envio='anterior' then 'anterior'
   when envio='preparado' then 'preparada' else 'disponible' end as estado from estado
 ) select jsonb_build_object('envio',envio,'envio_estado',estado,'envio_revision',t.envio_revision_v220,
  'envio_etiqueta',case estado when 'anulada' then 'Anulada' when 'utilizada' then 'QR utilizado' when 'personal' then 'Entrada personal'
   when 'confirmada' then 'Marcada como enviada' when 'anterior' then 'Sin confirmar (anterior)'
   when 'preparada' then 'Preparada · sin confirmar' else 'Disponible' end,
  'envio_preparado_en',t.envio_preparado_en_v220,'envio_confirmado_en',t.envio_confirmado_en_v220,
  'envio_confirmacion',t.envio_confirmacion_v220,
  'puede_reactivar',not personal and t.anulada is not true and t.utilizada is not true and envio in ('preparado','confirmado','anterior'),
  'puede_confirmar',not personal and t.anulada is not true and t.utilizada is not true and envio<>'confirmado') from visible
$f$;
create function mgk_private.envio_snapshot_v220(t public.entradas) returns jsonb
language sql stable set search_path='' as $f$
 select jsonb_build_object('estado',t.estado_envio_v15,'enviada',t.enviada,'fecha_envio',t.fecha_envio,
  'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'preparado_en',t.envio_preparado_en_v220,
  'confirmado_en',t.envio_confirmado_en_v220,'confirmado_por',t.envio_confirmado_por_v220,'confirmacion',t.envio_confirmacion_v220,
  'invitado',t.invitado_v15,'telefono',t.telefono_v15)
$f$;
revoke all on function mgk_private.envio_ficha_v220(public.entradas),mgk_private.envio_snapshot_v220(public.entradas) from public,anon,authenticated;

create or replace function mgk_private.v15_detalle(g uuid) returns jsonb
language sql stable set search_path='' as $f$
 select jsonb_build_object('id',x.id,'token',x.token,'nombre',x.nombre,'total',x.total,'abonado',x.abonado,'pendiente',x.total-x.abonado,
 'revision',mgk_private.reserva_revision_v210(x.id),
 'evento',jsonb_build_object('id',e.id,'nombre',e.nombre,'fecha',e.fecha,'fecha_fin',e.fecha_fin,'activo',e.activo,'aforo',e.aforo,
  'fecha_local',to_char(e.fecha at time zone 'Europe/Madrid','YYYY-MM-DD'),
  'inicio_local',to_char(e.fecha at time zone 'Europe/Madrid','HH24:MI'),
  'fin_local',to_char(e.fecha_fin at time zone 'Europe/Madrid','HH24:MI'),
  'local_nombre',(select nombre from mgk_private.locales where id=e.local_id),'local_tema',(select tema from mgk_private.locales where id=e.local_id)),
 'entradas',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'responsable',t.responsable_v16,
  'personal',t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 v where v.entrada_propia_enlace=t.id),
  'cliente',t.cliente,'precio',t.precio,'pagada',x.abonado=x.total,'consumiciones',t.consumiciones,
  'consumidas',coalesce(t.consumiciones_utilizadas,0),'ropero_utilizado',coalesce(t.ropero_utilizado,false),
  'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),
  'ropero',t.ropero,'invitacion',t.invitacion_v15,'invitado',t.invitado_v15,'telefono',t.telefono_v15,
  'utilizada',t.utilizada,'anulada',t.anulada,
  'numero_publico',case when t.id=propia.id then null else (select count(*) from public.entradas q
   where q.grupo_v15=x.id and q.id is distinct from propia.id and (q.cliente,q.id)<=(t.cliente,t.id)) end)
  ||mgk_private.envio_ficha_v220(t) order by t.cliente,t.id) from public.entradas t where t.grupo_v15=x.id),'[]'::jsonb))
 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id
 left join lateral(select id from public.entradas where grupo_v15=x.id and responsable_v16 and anulada is not true order by creada,id limit 1) propia on true
 where x.id=mgk_private.reserva_canonica_v210(g)
$f$;

create or replace function mgk_private.reserva_publica_v210(p_grupo uuid,p_enlace uuid,p_propia uuid) returns jsonb
language sql stable set search_path='' as $f$
 with detalle as (select mgk_private.v15_detalle(p_grupo)-'total'-'abonado'-'pendiente'-'token'-'revision' as d),
 filas as (
  select x,ord from detalle,jsonb_array_elements(d->'entradas') with ordinality as items(x,ord)
  where p_enlace=p_grupo or exists(select 1 from mgk_private.reserva_enlaces_v210 a where a.grupo_id=p_enlace and a.entrada_id=(x->>'id')::uuid)
 ), numeradas as (
  select x,ord,case when (x->>'id')::uuid=p_propia then null else
   count(*) filter(where (x->>'id')::uuid is distinct from p_propia) over(order by ord rows unbounded preceding) end as numero from filas
 ) select jsonb_set(jsonb_set(d,'{entradas}',coalesce((select jsonb_agg(
   (x-'invitacion'-'telefono'-'invitado'-'precio'-'pagada'-'puede_reactivar'-'puede_confirmar')
   ||jsonb_build_object('numero_principal',x->'numero_publico','numero_publico',numero) order by ord) from numeradas),'[]'::jsonb)),
  '{evento}',(d->'evento')-'aforo')||jsonb_build_object('entrada_propia',p_propia,'enlace_limitado',p_enlace<>p_grupo)
 from detalle
$f$;

-- Only the authorized owner/public wrappers can call this internal state machine.
-- Every row is re-read under lock; reactivation creates a fresh revision and
-- removes the old preparation, so even an idempotent old confirm cannot revive it.
create function mgk_private.envio_mutar_v220(p_accion text,p_grupo uuid,p_entrada uuid,p_datos jsonb,p_canal text,p_enlace uuid,p_legacy boolean default false) returns jsonb
language plpgsql set search_path='' as $f$
declare
 t public.entradas; anterior mgk_private.envios_auditoria_v220; req uuid; revision uuid; intento uuid;
 payload jsonb; antes jsonb; motivo text; nom text; tel text; lid uuid; es_personal boolean;
begin
 if p_canal not in ('jefe','enlace') or p_accion not in ('preparar','confirmar','reactivar','asignar') then raise exception 'Acción inválida'; end if;
 req:=nullif(p_datos->>'solicitud','')::uuid;
 if req is null then if p_legacy then req:=gen_random_uuid(); else raise exception 'Solicitud necesaria. Actualiza la pantalla.'; end if; end if;
 payload:=p_datos-'revision'-'solicitud';
 perform pg_advisory_xact_lock(hashtextextended(req::text,220));
 select * into t from public.entradas where id=p_entrada and grupo_v15=p_grupo for update;
 if not found or t.anulada is true then raise exception 'Entrada no disponible'; end if;
 if t.utilizada is true then raise exception 'La entrada ya se utilizó. No se puede modificar su envío.'; end if;
 es_personal:=t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 x where x.entrada_propia_enlace=t.id);
 if es_personal then raise exception 'Es una entrada personal. No se reactiva ni se reparte.'; end if;
 select * into anterior from mgk_private.envios_auditoria_v220 where solicitud=req;
 if found then
  if anterior.entrada_id<>t.id or anterior.canal<>p_canal or anterior.enlace_id is distinct from p_enlace
   or (p_canal='jefe' and anterior.actor is distinct from auth.uid()) or anterior.accion<>p_accion or anterior.datos<>payload then raise exception 'Solicitud incompatible'; end if;
  if p_accion='reactivar' then return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'estado',(mgk_private.envio_ficha_v220(t)->>'envio_estado'),'bloqueada',t.estado_envio_v15='confirmado'); end if;
  if anterior.preparacion is null or t.envio_preparacion_v220 is distinct from anterior.preparacion then raise exception 'El intento de envío cambió. Actualiza antes de continuar.'; end if;
  if p_accion in ('preparar','asignar') and t.estado_envio_v15='preparado' then
   return jsonb_build_object('entrada',t.id,'invitacion',t.invitacion_v15,'cliente',coalesce(t.invitado_v15,t.cliente),'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','preparada','bloqueada',false);
  elsif p_accion='confirmar' and t.estado_envio_v15='confirmado' and t.envio_confirmado_en_v220 is not null then
   return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','confirmada','bloqueada',true);
  end if;
  raise exception 'El estado del envío cambió. Actualiza antes de continuar.';
 end if;
 revision:=nullif(p_datos->>'revision','')::uuid;
 if not p_legacy and revision is distinct from t.envio_revision_v220 then raise exception 'El envío cambió. Actualiza antes de continuar.'; end if;
 if p_legacy and revision is not null and revision is distinct from t.envio_revision_v220 then raise exception 'El envío cambió. Actualiza antes de continuar.'; end if;
 antes:=mgk_private.envio_snapshot_v220(t);
 if p_canal='jefe' then
  motivo:=trim(p_datos->>'motivo');
  if motivo is null or length(motivo) not between 3 and 500 then raise exception 'Indica el motivo de la modificación del envío'; end if;
 else motivo:=case p_accion when 'confirmar' then 'Marcado manualmente desde el enlace de reparto; entrega no verificada' when 'asignar' then 'Preparación con asignación; envío no confirmado' else 'Enlace preparado; envío no confirmado' end; end if;
 if p_accion='reactivar' then
  if p_canal<>'jefe' then raise exception 'Solo el jefe puede reactivar un envío'; end if;
  if t.estado_envio_v15='pendiente' then raise exception 'La entrada ya está disponible para preparar'; end if;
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
   update public.entradas set estado_envio_v15='preparado',enviada=false,fecha_envio=null,
    invitado_v15=case when p_accion='asignar' then nom else invitado_v15 end,
    telefono_v15=case when p_accion='asignar' then tel else telefono_v15 end,
    envio_revision_v220=gen_random_uuid(),envio_preparacion_v220=gen_random_uuid(),envio_preparado_en_v220=now(),
    envio_confirmado_en_v220=null,envio_confirmado_por_v220=null,envio_confirmacion_v220=null
    where id=t.id returning * into t;
  end if;
 else
  if p_canal='enlace' then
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
  return jsonb_build_object('entrada',t.id,'invitacion',t.invitacion_v15,'cliente',coalesce(t.invitado_v15,t.cliente),'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','preparada','bloqueada',false);
 end if;
 return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,
  'estado',case when p_accion='confirmar' then 'confirmada' else 'disponible' end,'bloqueada',p_accion='confirmar');
end $f$;
revoke all on function mgk_private.envio_mutar_v220(text,uuid,uuid,jsonb,text,uuid,boolean) from public,anon,authenticated;

create function mgk_private.reserva_envios_v220(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare lid uuid; gid uuid; eid uuid; tid uuid; g mgk_private.grupos_v15;
begin
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Solo el jefe puede revisar o modificar envíos'; end if;
 lid:=mgk_private.local_exigir(); gid:=(p_datos->>'grupo')::uuid;
 if not exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=gid and e.local_id=lid) then raise exception 'Reserva no autorizada en este local'; end if;
 gid:=mgk_private.reserva_canonica_v210(gid);
 if p_accion='ver' then return mgk_private.v15_detalle(gid)||jsonb_build_object('grupo',gid); end if;
 if p_accion is null or p_accion not in ('reactivar','confirmar') then raise exception 'Acción inválida'; end if;
 select evento_id into eid from mgk_private.grupos_v15 where id=gid;
 perform 1 from public.eventos where id=eid and local_id=lid and activo is true for update;
 if not found then raise exception 'Reserva no disponible'; end if;
 select * into g from mgk_private.grupos_v15 where id=gid for update;
 if g.cancelada_en is not null or g.fusionada_en is not null then raise exception 'La reserva cambió. Actualiza la lista.'; end if;
 tid:=(p_datos->>'entrada')::uuid;
 perform mgk_private.envio_mutar_v220(p_accion,gid,tid,p_datos,'jefe',null,false);
 return mgk_private.v15_detalle(gid)||jsonb_build_object('grupo',gid);
end $f$;
create function public.mgk_reserva_envios(p_accion text,p_datos jsonb) returns jsonb
language sql security invoker set search_path='' as $$select mgk_private.reserva_envios_v220(p_accion,p_datos)$$;
revoke all on function mgk_private.reserva_envios_v220(text,jsonb),public.mgk_reserva_envios(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.reserva_envios_v220(text,jsonb),public.mgk_reserva_envios(text,jsonb) to authenticated;

create or replace function mgk_private.v15_reparto(p_token uuid,p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare enlace mgk_private.grupos_v15; g mgk_private.grupos_v15; t public.entradas;
 gid uuid; propia uuid; tid uuid; intentos integer; result jsonb;
begin
 select * into enlace from mgk_private.grupos_v15 where token=p_token;
 if not found then raise exception 'Enlace no válido o evento cerrado'; end if;
 for intentos in 1..100 loop
  gid:=mgk_private.reserva_canonica_v210(enlace.id);
  select * into g from mgk_private.grupos_v15 where id=gid for update;
  if not found then raise exception 'Enlace no válido o evento cerrado'; end if;
  exit when g.fusionada_en is null;
 end loop;
 if g.fusionada_en is not null or g.cancelada_en is not null or not exists(select 1 from public.eventos where id=g.evento_id and activo is true) then raise exception 'Enlace no válido o evento cerrado'; end if;
 select * into enlace from mgk_private.grupos_v15 where id=enlace.id;
 if enlace.id=gid then
  select id into propia from public.entradas where grupo_v15=gid and responsable_v16 and anulada is not true order by creada,id limit 1;
 else propia:=enlace.entrada_propia_enlace; end if;
 if p_accion='ver' then return mgk_private.reserva_publica_v210(gid,enlace.id,propia); end if;
 if p_accion='mi_entrada' then
  select * into t from public.entradas where id=propia and grupo_v15=gid and anulada is not true
   and (enlace.id=gid or exists(select 1 from mgk_private.reserva_enlaces_v210 a where a.grupo_id=enlace.id and a.entrada_id=propia));
  if not found then raise exception 'No hay entrada personal disponible'; end if;
  return jsonb_build_object('invitacion',t.invitacion_v15,'utilizada',t.utilizada);
 end if;
 if p_accion='confirmar' then raise exception 'Actualiza el enlace y utiliza la confirmación manual de envío'; end if;
 if p_accion is null or p_accion not in ('preparar_envio','confirmar_envio','repartir_una_vez','asignar') then raise exception 'Acción inválida'; end if;
 tid:=(p_datos->>'entrada')::uuid;
 if not exists(select 1 from public.entradas where id=tid and grupo_v15=gid
  and (enlace.id=gid or exists(select 1 from mgk_private.reserva_enlaces_v210 a where a.grupo_id=enlace.id and a.entrada_id=tid))) then raise exception 'Entrada no modificable'; end if;
 result:=mgk_private.envio_mutar_v220(case p_accion when 'confirmar_envio' then 'confirmar' when 'asignar' then 'asignar' else 'preparar' end,
  gid,tid,p_datos,'enlace',enlace.id,p_accion in ('repartir_una_vez','asignar'));
 if p_accion='asignar' then return mgk_private.reserva_publica_v210(gid,enlace.id,propia); end if;
 -- V21 pages use bloqueada as a gate before opening sharing channels. For that
 -- legacy action only, it means reserved, never a V22 manual confirmation.
 if p_accion='repartir_una_vez' then return result||jsonb_build_object('bloqueada',true,'estado','preparada'); end if;
 return result;
end $f$;
