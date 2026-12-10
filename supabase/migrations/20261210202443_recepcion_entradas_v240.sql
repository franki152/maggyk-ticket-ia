-- V24: explicit acknowledgement by the holder of an individual invitation.
-- Sharing channels and opening/saving a QR never prove delivery or identity.
-- QR identity, original invitation, prices and admission fields remain unchanged.
-- Supabase CLI was unavailable in the build environment; timestamp is UTC.
create table mgk_private.entrega_actual_v240 (
 entrada_id uuid primary key references public.entradas(id),
 entrega uuid not null unique default gen_random_uuid(),
 acepta_legacy boolean not null default true,
 creada timestamptz not null default now(),
 aceptada_en timestamptz
);
create table mgk_private.recepciones_auditoria_v240 (
 solicitud uuid primary key,
 entrada_id uuid not null references public.entradas(id),
 entrega uuid not null,
 aceptada_en timestamptz not null default now(),
 unique(entrada_id,entrega)
);
create table mgk_private.entrada_numeros_v240 (
 entrada_id uuid primary key references public.entradas(id),
 grupo_id uuid not null references mgk_private.grupos_v15(id),
 numero integer not null check(numero>0),
 numero_anterior integer,
 grupo_origen uuid not null references mgk_private.grupos_v15(id),
 constraint entrada_numeros_grupo_numero_v240 unique(grupo_id,numero) deferrable initially deferred
);
alter table mgk_private.entrega_actual_v240 enable row level security;
alter table mgk_private.recepciones_auditoria_v240 enable row level security;
alter table mgk_private.entrada_numeros_v240 enable row level security;
revoke all on mgk_private.entrega_actual_v240,mgk_private.recepciones_auditoria_v240,mgk_private.entrada_numeros_v240 from public,anon,authenticated;
insert into mgk_private.entrega_actual_v240(entrada_id) select id from public.entradas;
-- Existing published ordinals stay the same except the single collision at 001:
-- the responsible takes 001 and former guest 001 moves to the last package slot.
-- This preserves support references such as the already shared 021/022/036.
with anteriores as (
 select t.id,t.grupo_v15,propia.id as propia,
 count(*) over(partition by t.grupo_v15)::int as total,
 case when t.id=propia.id then null else count(*) filter(where t.id is distinct from propia.id)
  over(partition by t.grupo_v15 order by t.cliente,t.id rows unbounded preceding)::int end as anterior
 from public.entradas t
 left join lateral(select q.id from public.entradas q where q.grupo_v15=t.grupo_v15 and q.responsable_v16 and q.anulada is not true order by q.creada,q.id limit 1) propia on true
 where t.grupo_v15 is not null
), numeradas as (
 select *,case when id=propia then 1 when propia is not null and anterior=1 then total else anterior end as numero from anteriores
) insert into mgk_private.entrada_numeros_v240(entrada_id,grupo_id,numero,numero_anterior,grupo_origen)
 select id,grupo_v15,numero,anterior,grupo_v15 from numeradas;

-- Only new entries or entries moved to a different reservation receive a new
-- package number. Renaming, adding guests, payment and scans cannot reorder it.
create function mgk_private.entrada_identidad_v240() returns trigger
language plpgsql security definer set search_path='' as $f$
declare anterior mgk_private.entrada_numeros_v240; elegido int; ocupado uuid;
begin
 if TG_OP='INSERT' then insert into mgk_private.entrega_actual_v240(entrada_id) values(new.id); end if;
 if new.grupo_v15 is null then return new; end if;
 -- Existing reservation editing already locks the group; this also serializes
 -- direct inserts and future callers while allocating an ordinal.
 perform pg_advisory_xact_lock(hashtextextended(new.grupo_v15::text,240));
 select * into anterior from mgk_private.entrada_numeros_v240 where entrada_id=new.id;
 if found and anterior.grupo_id=new.grupo_v15 and (not new.responsable_v16 or anterior.numero=1) then return new; end if;
 if new.responsable_v16 then
  elegido:=1;
  select entrada_id into ocupado from mgk_private.entrada_numeros_v240 where grupo_id=new.grupo_v15 and numero=1 and entrada_id<>new.id;
  if ocupado is not null then
   if anterior.grupo_id=new.grupo_v15 then
    update mgk_private.entrada_numeros_v240 set numero=anterior.numero where entrada_id=ocupado;
   else
    update mgk_private.entrada_numeros_v240 set numero=(select greatest(1,coalesce(max(numero),1))+1 from mgk_private.entrada_numeros_v240 where grupo_id=new.grupo_v15) where entrada_id=ocupado;
   end if;
  end if;
 else
  select greatest(1,coalesce(max(numero),1))+1 into elegido from mgk_private.entrada_numeros_v240 where grupo_id=new.grupo_v15;
 end if;
 if anterior.entrada_id is null then
  insert into mgk_private.entrada_numeros_v240(entrada_id,grupo_id,numero,grupo_origen) values(new.id,new.grupo_v15,elegido,new.grupo_v15);
 else
  update mgk_private.entrada_numeros_v240 set grupo_id=new.grupo_v15,numero=elegido where entrada_id=new.id;
 end if;
 return new;
end $f$;
revoke all on function mgk_private.entrada_identidad_v240() from public,anon,authenticated;
create trigger entrada_identidad_insertar_v240 after insert on public.entradas for each row execute function mgk_private.entrada_identidad_v240();
create trigger entrada_identidad_mover_v240 after update of grupo_v15,responsable_v16 on public.entradas for each row execute function mgk_private.entrada_identidad_v240();

create function mgk_private.entrega_datos_v240(p_entrada uuid) returns jsonb
language sql stable set search_path='' as $f$
 select jsonb_build_object('entrega',e.entrega,'numero_paquete',n.numero)
 from mgk_private.entrega_actual_v240 e left join mgk_private.entrada_numeros_v240 n on n.entrada_id=e.entrada_id where e.entrada_id=p_entrada
$f$;
revoke all on function mgk_private.entrega_datos_v240(uuid) from public,anon,authenticated;

create function mgk_private.ticket_recepcion_v240(p_token uuid,p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare t public.entradas; g mgk_private.grupos_v15; ev public.eventos;
 e mgk_private.entrega_actual_v240; aud mgk_private.recepciones_auditoria_v240;
 intento uuid; req uuid; num int; estado text;
begin
 if p_accion is null or p_accion not in ('ver','aceptar') then raise exception 'Acción inválida'; end if;
 intento:=nullif(p_datos->>'entrega','')::uuid;
 select * into t from public.entradas where invitacion_v15=p_token;
 if not found then raise exception 'Entrada no disponible'; end if;
 -- Lock the canonical group before the ticket, as the public/owner workflows do.
 if p_accion='aceptar' then
  select * into g from mgk_private.grupos_v15 where id=t.grupo_v15 for update;
  select * into t from public.entradas where id=t.id for update;
 else select * into g from mgk_private.grupos_v15 where id=t.grupo_v15; end if;
 select * into ev from public.eventos where id=t.evento_id;
 if g.id is null or g.cancelada_en is not null or g.fusionada_en is not null or t.anulada is true or ev.activo is not true then raise exception 'Entrada no disponible'; end if;
 select * into e from mgk_private.entrega_actual_v240 where entrada_id=t.id;
 select numero into num from mgk_private.entrada_numeros_v240 where entrada_id=t.id;
 if e.entrada_id is null then raise exception 'No se pudo comprobar esta entrada'; end if;
 if p_accion='ver' and intento is null and e.acepta_legacy then intento:=e.entrega; end if;
 if intento is distinct from e.entrega then
  if p_accion='aceptar' then raise exception 'Este enlace corresponde a un envío anterior. Pide el enlace actualizado.'; end if;
  return jsonb_build_object('estado','enlace_anterior','entrega',null,'aceptada_en',null,'puede_aceptar',false,'numero_paquete',num,'responsable',t.responsable_v16);
 end if;
 if p_accion='aceptar' then
  if t.utilizada is true then raise exception 'Esta entrada ya se utilizó'; end if;
  req:=nullif(p_datos->>'solicitud','')::uuid;
  if req is null then raise exception 'Solicitud necesaria. Actualiza la pantalla.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(req::text,240));
  select * into aud from mgk_private.recepciones_auditoria_v240 where solicitud=req;
  if found and (aud.entrada_id<>t.id or aud.entrega<>e.entrega) then raise exception 'Solicitud incompatible'; end if;
  if e.aceptada_en is null then
   update mgk_private.entrega_actual_v240 set aceptada_en=now() where entrada_id=t.id returning * into e;
   insert into mgk_private.recepciones_auditoria_v240(solicitud,entrada_id,entrega,aceptada_en) values(req,t.id,e.entrega,e.aceptada_en);
   -- Invalidate an owner's stale edit without changing the share nonce or QR.
   update public.entradas set envio_revision_v220=gen_random_uuid() where id=t.id;
  end if;
 end if;
 estado:=case when e.aceptada_en is null then 'pendiente' else 'aceptada' end;
 return jsonb_build_object('estado',estado,'entrega',e.entrega,'aceptada_en',e.aceptada_en,'puede_aceptar',e.aceptada_en is null and t.utilizada is not true,'numero_paquete',num,'responsable',t.responsable_v16);
end $f$;
create function public.mgk_ticket_recepcion(p_token uuid,p_accion text,p_datos jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$select mgk_private.ticket_recepcion_v240(p_token,p_accion,p_datos)$$;
revoke all on function mgk_private.ticket_recepcion_v240(uuid,text,jsonb),public.mgk_ticket_recepcion(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.ticket_recepcion_v240(uuid,text,jsonb),public.mgk_ticket_recepcion(uuid,text,jsonb) to anon,authenticated;

create or replace function mgk_private.envio_ficha_v220(t public.entradas) returns jsonb
language sql stable set search_path='' as $f$
 with estado as (
  select t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 g where g.entrada_propia_enlace=t.id) as personal,
   case when t.estado_envio_v15='confirmado' and t.envio_confirmado_en_v220 is not null then 'confirmado'
    when t.estado_envio_v15='confirmado' then 'anterior' else t.estado_envio_v15 end as envio,
   (select aceptada_en from mgk_private.entrega_actual_v240 where entrada_id=t.id) as aceptada
 ), visible as (
  select *,case when t.anulada is true then 'anulada' when t.utilizada is true then 'utilizada' when aceptada is not null then 'recibida' when personal then 'personal'
   when envio='confirmado' then 'confirmada' when envio='anterior' then 'anterior'
   when envio='preparado' then 'preparada' else 'disponible' end as estado from estado
 ) select jsonb_build_object('envio',envio,'envio_estado',estado,'envio_revision',t.envio_revision_v220,
  'envio_etiqueta',case estado when 'anulada' then 'Anulada' when 'utilizada' then 'QR utilizado' when 'personal' then 'Entrada personal'
   when 'recibida' then 'Recepción confirmada' when 'confirmada' then 'Marcada como enviada' when 'anterior' then 'Sin confirmar (anterior)'
   when 'preparada' then 'Preparada · sin confirmar' else 'Disponible' end,
  'envio_preparado_en',t.envio_preparado_en_v220,'envio_confirmado_en',t.envio_confirmado_en_v220,
  'envio_confirmacion',t.envio_confirmacion_v220,
  'recepcion_estado',case when aceptada is null then 'pendiente' else 'aceptada' end,'recepcion_aceptada_en',aceptada,
  'numero_paquete',(select numero from mgk_private.entrada_numeros_v240 where entrada_id=t.id),
  'numero_anterior',(select numero_anterior from mgk_private.entrada_numeros_v240 where entrada_id=t.id),
  'qr_guardado_en',(select solicitado_en from mgk_private.qr_guardado_v230 where entrada_id=t.id),
  'puede_reactivar',t.anulada is not true and t.utilizada is not true and (personal or aceptada is not null or envio in ('preparado','confirmado','anterior')),
  'puede_confirmar',not personal and t.anulada is not true and t.utilizada is not true and aceptada is null and envio<>'confirmado') from visible
$f$;
create or replace function mgk_private.envio_snapshot_v220(t public.entradas) returns jsonb
language sql stable set search_path='' as $f$
 select jsonb_build_object('estado',t.estado_envio_v15,'enviada',t.enviada,'fecha_envio',t.fecha_envio,
  'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'preparado_en',t.envio_preparado_en_v220,
  'confirmado_en',t.envio_confirmado_en_v220,'confirmado_por',t.envio_confirmado_por_v220,'confirmacion',t.envio_confirmacion_v220,
  'invitado',t.invitado_v15,'telefono',t.telefono_v15,
  'recepcion',(select to_jsonb(e)-'entrada_id' from mgk_private.entrega_actual_v240 e where e.entrada_id=t.id))
$f$;
alter table mgk_private.envios_auditoria_v220 drop constraint envios_auditoria_v220_accion_check;
alter table mgk_private.envios_auditoria_v220 add constraint envios_auditoria_v220_accion_check check(accion in ('preparar','confirmar','reactivar','asignar','confirmar_anterior'));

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
  'cliente',t.cliente,'precio',t.precio,'pagada',x.abonado=x.total,'consumiciones',t.consumiciones,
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
   (x-'invitacion'-'telefono'-'invitado'-'precio'-'pagada'-'puede_reactivar'-'puede_confirmar'-'recepcion_entrega')
   ||jsonb_build_object('numero_principal',x->'numero_publico','numero_publico',numero) order by ord) from numeradas),'[]'::jsonb)),
  '{evento}',(d->'evento')-'aforo')||jsonb_build_object('entrada_propia',p_propia,'enlace_limitado',p_enlace<>p_grupo)
 from detalle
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
   return jsonb_build_object('entrada',t.id,'invitacion',t.invitacion_v15,'cliente',coalesce(t.invitado_v15,t.cliente),'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','preparada','bloqueada',false)||mgk_private.entrega_datos_v240(t.id);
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
  return jsonb_build_object('entrada',t.id,'invitacion',t.invitacion_v15,'cliente',coalesce(t.invitado_v15,t.cliente),'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,'estado','preparada','bloqueada',false)||mgk_private.entrega_datos_v240(t.id);
 end if;
 return jsonb_build_object('entrada',t.id,'revision',t.envio_revision_v220,'preparacion',t.envio_preparacion_v220,
  'estado',case when p_accion in ('confirmar','confirmar_anterior') then 'confirmada' else 'disponible' end,'bloqueada',p_accion in ('confirmar','confirmar_anterior'));
end $f$;
revoke all on function mgk_private.envio_mutar_v220(text,uuid,uuid,jsonb,text,uuid,boolean) from public,anon,authenticated;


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
  return jsonb_build_object('invitacion',t.invitacion_v15,'utilizada',t.utilizada)||mgk_private.entrega_datos_v240(t.id);
 end if;
 if p_accion='confirmar' then raise exception 'Actualiza el enlace y utiliza la confirmación manual de envío'; end if;
 if p_accion is null or p_accion not in ('preparar_envio','confirmar_envio','confirmar_anterior','repartir_una_vez','asignar') then raise exception 'Acción inválida'; end if;
 tid:=(p_datos->>'entrada')::uuid;
 if not exists(select 1 from public.entradas where id=tid and grupo_v15=gid
  and (enlace.id=gid or exists(select 1 from mgk_private.reserva_enlaces_v210 a where a.grupo_id=enlace.id and a.entrada_id=tid))) then raise exception 'Entrada no modificable'; end if;
 result:=mgk_private.envio_mutar_v220(case p_accion when 'confirmar_envio' then 'confirmar' when 'confirmar_anterior' then 'confirmar_anterior' when 'asignar' then 'asignar' else 'preparar' end,
  gid,tid,p_datos,'enlace',enlace.id,p_accion in ('repartir_una_vez','asignar'));
 if p_accion='asignar' then return mgk_private.reserva_publica_v210(gid,enlace.id,propia); end if;
 -- V21 pages use bloqueada as a gate before opening sharing channels. For that
 -- legacy action only, it means reserved, never a V22 manual confirmation.
 if p_accion='repartir_una_vez' then return result||jsonb_build_object('bloqueada',true,'estado','preparada'); end if;
 return result;
end $f$;


create or replace function mgk_private.v15_ticket(p_token uuid) returns jsonb
language sql stable security definer set search_path='' as $f$
 select jsonb_build_object('recepcion_version',240,'seguimiento_version',240,
 'codigo',t.codigo,'responsable',t.responsable_v16,
 'responsable_nombre',case when t.responsable_v16 then g.nombre else null end,'nombre_reserva',g.nombre,
 'numero_paquete',(select numero from mgk_private.entrada_numeros_v240 where entrada_id=t.id),
 'cliente',coalesce(t.invitado_v15,t.cliente),'consumiciones',t.consumiciones,
 'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),
 'ropero',t.ropero,'utilizada',t.utilizada,
 'evento',jsonb_build_object('nombre',e.nombre,'fecha',e.fecha,'local_nombre',(select nombre from mgk_private.locales where id=e.local_id),'local_tema',(select tema from mgk_private.locales where id=e.local_id)))
 from public.entradas t join mgk_private.grupos_v15 g on g.id=t.grupo_v15 join public.eventos e on e.id=t.evento_id
 where t.invitacion_v15=p_token and t.anulada is not true and e.activo is true and g.cancelada_en is null
$f$;
