-- V21: edit and combine reservations without replacing ticket identities.
-- Depends on V19 isolation and V20 branding. Historical payment rows stay intact.
alter table mgk_private.grupos_v15
 add column fusionada_en uuid references mgk_private.grupos_v15(id),
 add column fusionada_fecha timestamptz,
 add column fusionada_por uuid,
 add column entrada_propia_enlace uuid references public.entradas(id),
 add constraint grupo_fusion_no_propio check(fusionada_en is null or fusionada_en<>id);
create index grupos_fusion_destino_v210 on mgk_private.grupos_v15(fusionada_en) where fusionada_en is not null;
create index grupos_entrada_propia_enlace_v210 on mgk_private.grupos_v15(entrada_propia_enlace) where entrada_propia_enlace is not null;

create table mgk_private.reserva_enlaces_v210 (
 grupo_id uuid not null references mgk_private.grupos_v15(id),
 entrada_id uuid not null references public.entradas(id),
 primary key(grupo_id,entrada_id)
);
create index reserva_enlaces_entrada_v210 on mgk_private.reserva_enlaces_v210(entrada_id);
create table mgk_private.reserva_cambios_v210 (
 solicitud uuid primary key,
 local_id uuid not null references mgk_private.locales(id),
 grupo_id uuid not null references mgk_private.grupos_v15(id),
 origen_id uuid references mgk_private.grupos_v15(id),
 accion text not null check(accion in ('editar','anadir','oferta','fusionar')),
 actor uuid not null,
 datos jsonb not null,
 antes jsonb not null,
 despues jsonb not null,
 ajuste_abonado numeric(12,2) not null default 0,
 creado timestamptz not null default now()
);
create index reserva_cambios_grupo_v210 on mgk_private.reserva_cambios_v210(grupo_id,creado);
create index reserva_cambios_local_v210 on mgk_private.reserva_cambios_v210(local_id);
create index reserva_cambios_origen_v210 on mgk_private.reserva_cambios_v210(origen_id) where origen_id is not null;
alter table mgk_private.reserva_enlaces_v210 enable row level security;
alter table mgk_private.reserva_cambios_v210 enable row level security;
revoke all on mgk_private.reserva_enlaces_v210,mgk_private.reserva_cambios_v210 from public,anon,authenticated;

create function mgk_private.reserva_canonica_v210(p_grupo uuid) returns uuid
language sql stable set search_path='' as $f$
 with recursive camino as (
  select id,fusionada_en,1 as nivel from mgk_private.grupos_v15 where id=p_grupo
  union all
  select g.id,g.fusionada_en,c.nivel+1 from mgk_private.grupos_v15 g join camino c on g.id=c.fusionada_en where c.nivel<100
 ) select id from camino where fusionada_en is null limit 1
$f$;
create function mgk_private.reserva_revision_v210(p_grupo uuid) returns text
language sql stable set search_path='' as $f$
 select md5(to_jsonb(g)::text||'|'||to_jsonb(e)::text||'|'||coalesce((select jsonb_agg(to_jsonb(t) order by t.id)::text from public.entradas t where t.grupo_v15=g.id),'[]'))
 from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id where g.id=p_grupo
$f$;
create function mgk_private.reserva_resumen_v210(p_grupo uuid) returns jsonb
language sql stable set search_path='' as $f$
 select jsonb_build_object('nombre',g.nombre,'total',g.total,'abonado',g.abonado,'pendiente',g.total-g.abonado,
  'evento',e.id,'fecha',e.fecha,'fecha_fin',e.fecha_fin,'aforo',e.aforo,
  'personas',(select count(*) from public.entradas t where t.grupo_v15=g.id and t.anulada is not true))
 from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id where g.id=p_grupo
$f$;
revoke all on function mgk_private.reserva_canonica_v210(uuid),mgk_private.reserva_revision_v210(uuid),mgk_private.reserva_resumen_v210(uuid) from public,anon,authenticated;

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
  'ropero',t.ropero,'invitacion',t.invitacion_v15,'invitado',t.invitado_v15,'telefono',t.telefono_v15,'envio',t.estado_envio_v15,'utilizada',t.utilizada,'anulada',t.anulada)
  order by t.cliente,t.id) from public.entradas t where t.grupo_v15=x.id),'[]'::jsonb))
 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=mgk_private.reserva_canonica_v210(g)
$f$;

create function mgk_private.reserva_editar_v210(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare
 lid uuid; gid uuid; sid uuid; req uuid; eid uuid; seid uuid; nuevo_eid uuid;
 g mgk_private.grupos_v15; s mgk_private.grupos_v15; ev public.eventos; sev public.eventos;
 anterior mgk_private.reserva_cambios_v210; payload jsonb; antes jsonb; despues jsonb;
 nom text; motivo text; dia date; ini time; fin time; desde timestamptz; hasta timestamptz;
 recibido numeric; nuevo_total numeric; ajuste numeric:=0; pc numeric; pb numeric; nuevo_precio numeric;
 a integer; b integer; nc integer; nb integer; num integer; cnt integer; base integer; i integer;
 propio integer; fuente integer; otros integer; capacidad integer; ids uuid[]; persona uuid;
 rop boolean; tipo text; cambiar_evento boolean; compartido boolean;
begin
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Solo el jefe puede modificar reservas'; end if;
 lid:=mgk_private.local_exigir(); gid:=(p_datos->>'grupo')::uuid;
 if gid is null then raise exception 'Indica la reserva'; end if;
 if not exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=gid and e.local_id=lid) then raise exception 'Reserva no autorizada en este local'; end if;
 if p_accion='ver' then return mgk_private.v15_detalle(gid); end if;
 if p_accion is null or p_accion not in ('editar','anadir','oferta','fusionar') then raise exception 'Acción inválida'; end if;
 req:=(p_datos->>'solicitud')::uuid;
 if req is null then raise exception 'Solicitud necesaria'; end if;
 payload:=p_datos-'revision'-'revision_origen';
 perform pg_advisory_xact_lock(hashtextextended(req::text,210));
 select * into anterior from mgk_private.reserva_cambios_v210 where solicitud=req;
 if found then
  if anterior.local_id<>lid or anterior.grupo_id<>gid or anterior.actor<>auth.uid() or anterior.accion<>p_accion or anterior.datos<>payload then raise exception 'Solicitud incompatible'; end if;
  return mgk_private.v15_detalle(gid);
 end if;
 select evento_id into eid from mgk_private.grupos_v15 where id=gid;
 if p_accion='fusionar' then
  sid:=(p_datos->>'origen')::uuid;
  if sid is null or sid=gid then raise exception 'Elige otra reserva para unir'; end if;
  select x.evento_id into seid from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=sid and e.local_id=lid;
  if seid is null then raise exception 'Reserva de origen no autorizada en este local'; end if;
 end if;
 -- Existing scan/payment paths lock event, then group, then ticket. Same order here.
 perform 1 from public.eventos where id in (eid,seid) order by id for update;
 perform 1 from mgk_private.grupos_v15 where id in (gid,sid) order by id for update;
 perform 1 from public.entradas where grupo_v15 in (gid,sid) order by id for update;
 select * into g from mgk_private.grupos_v15 where id=gid;
 select * into ev from public.eventos where id=g.evento_id;
 if g.fusionada_en is not null then raise exception 'Esta reserva ya se ha unido a otra. Actualiza la lista.'; end if;
 if g.cancelada_en is not null or ev.activo is not true then raise exception 'Reserva no disponible'; end if;
 if p_datos->>'revision' is distinct from mgk_private.reserva_revision_v210(gid) then raise exception 'La reserva cambió. Actualiza y revisa los datos antes de guardar.'; end if;
 antes:=jsonb_build_object('destino',mgk_private.reserva_resumen_v210(gid));
 select count(*) filter(where anulada is not true),count(*) into propio,base from public.entradas where grupo_v15=gid;
 if p_accion='editar' then
  nom:=case when p_datos ? 'nombre' then trim(p_datos->>'nombre') else g.nombre end;
  if nom is null or length(nom) not between 1 and 120 or nom ~ '[[:cntrl:]]' then raise exception 'Nombre de reserva inválido'; end if;
  desde:=ev.fecha; hasta:=ev.fecha_fin;
  if p_datos ?| array['fecha','inicio','fin'] then
   dia:=coalesce(p_datos->>'fecha',to_char(ev.fecha at time zone 'Europe/Madrid','YYYY-MM-DD'))::date;
   ini:=coalesce(p_datos->>'inicio',to_char(ev.fecha at time zone 'Europe/Madrid','HH24:MI'))::time;
   fin:=coalesce(p_datos->>'fin',to_char(ev.fecha_fin at time zone 'Europe/Madrid','HH24:MI'))::time;
   if dia is null or ini is null or fin is null then raise exception 'Indica fecha y horario completos'; end if;
   desde:=(dia+ini) at time zone 'Europe/Madrid';
   hasta:=((dia+case when fin<=ini then 1 else 0 end)+fin) at time zone 'Europe/Madrid';
  end if;
  recibido:=case when p_datos ? 'abonado' then (p_datos->>'abonado')::numeric else g.abonado end;
  if recibido is null or recibido<0 or recibido>g.total or recibido<>round(recibido,2) then raise exception 'El total recibido debe estar entre cero y el total de la reserva, con dos decimales como máximo'; end if;
  ajuste:=recibido-g.abonado;
  if ajuste<>0 then
   motivo:=trim(p_datos->>'motivo');
   if motivo is null or length(motivo) not between 3 and 500 then raise exception 'Indica el motivo de la corrección del importe recibido'; end if;
  end if;
  cambiar_evento:=nom is distinct from g.nombre or desde is distinct from ev.fecha or hasta is distinct from ev.fecha_fin;
  if cambiar_evento then
   perform pg_advisory_xact_lock(hashtextextended(lid::text||'|'||lower(nom)||'|'||(desde at time zone 'Europe/Madrid')::date::text,1));
   if exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id
    where e.local_id=lid and x.id<>gid and x.cancelada_en is null and x.fusionada_en is null and e.activo is true
     and lower(x.nombre)=lower(nom) and (e.fecha at time zone 'Europe/Madrid')::date=(desde at time zone 'Europe/Madrid')::date) then raise exception 'Ya existe esa reserva en esa fecha. Puedes unirlas desde Modificar.'; end if;
   compartido:=exists(select 1 from public.entradas where evento_id=ev.id and grupo_v15 is distinct from gid)
    or exists(select 1 from mgk_private.grupos_v15 where evento_id=ev.id and id<>gid and fusionada_en is null and cancelada_en is null);
   if compartido then
    insert into public.eventos(nombre,fecha,fecha_fin,aforo,precio,activo,ubicacion,local_id)
     values(nom,desde,hasta,greatest(1,propio),ev.precio,true,ev.ubicacion,lid) returning id into nuevo_eid;
    update mgk_private.grupos_v15 set evento_id=nuevo_eid where id=gid;
    update public.entradas set evento_id=nuevo_eid where grupo_v15=gid;
   else
    update public.eventos set nombre=nom,fecha=desde,fecha_fin=hasta,aforo=greatest(1,propio) where id=ev.id;
   end if;
  end if;
  if nom is distinct from g.nombre then
   update public.entradas set cliente=nom||substr(cliente,length(g.nombre)+1)
    where grupo_v15=gid and left(cliente,length(g.nombre)+3)=g.nombre||' · ';
  end if;
  update mgk_private.grupos_v15 set nombre=nom,abonado=recibido where id=gid;
 elsif p_accion='anadir' then
  a:=(p_datos->>'copas')::integer; b:=(p_datos->>'bebidas')::integer;
  nc:=coalesce((p_datos->>'num_copas')::integer,3); nb:=coalesce((p_datos->>'num_bebidas')::integer,2);
  pc:=(p_datos->>'precio_copas')::numeric; pb:=(p_datos->>'precio_bebidas')::numeric; rop:=coalesce((p_datos->>'ropero')::boolean,false);
  if a is null or b is null or a<0 or b<0 or a+b<1 or propio+a+b>100 then raise exception 'Añade personas sin superar 100 en la reserva'; end if;
  if nc not between 1 and 3 or nb not between 1 and 3 or pc is null or pb is null or pc<0 or pb<0 or pc>10000 or pb>10000 or pc<>round(pc,2) or pb<>round(pb,2) then raise exception 'Revisa los precios y las consumiciones de las nuevas entradas'; end if;
  select count(*) into otros from public.entradas where evento_id=ev.id and grupo_v15 is distinct from gid and anulada is not true;
  if otros>0 and propio+otros+a+b>ev.aforo then raise exception 'Aforo insuficiente en el evento compartido'; end if;
  update mgk_private.grupos_v15 set total=total+a*pc+b*pb where id=gid returning * into g;
  for i in 1..a+b loop
   insert into public.entradas(evento_id,cliente,precio,consumiciones,ropero,pagada,utilizada,anulada,grupo_v15,invitacion_v15,tipo_consumo_v16,responsable_v16)
   values(ev.id,g.nombre||' · '||lpad((base+i)::text,3,'0'),case when i<=a then pc else pb end,case when i<=a then nc else nb end,rop,g.abonado=g.total,false,false,gid,gen_random_uuid(),case when i<=a then 'copas' else 'bebidas' end,false);
  end loop;
  if otros=0 then update public.eventos set aforo=propio+a+b where id=ev.id; end if;
 elsif p_accion='oferta' then
  if jsonb_typeof(p_datos->'entradas') is distinct from 'array' or jsonb_array_length(p_datos->'entradas') not between 1 and 100 then raise exception 'Selecciona las entradas que deseas modificar'; end if;
  select array_agg(value::uuid) into ids from jsonb_array_elements_text(p_datos->'entradas');
  if (select count(distinct x) from unnest(ids) x)<>cardinality(ids) then raise exception 'Selección de entradas repetida'; end if;
  select count(*) into cnt from public.entradas where id=any(ids) and grupo_v15=gid and anulada is not true;
  if cnt<>cardinality(ids) then raise exception 'Hay entradas no disponibles o de otra reserva'; end if;
  if not (p_datos ?| array['consumiciones','precio','ropero','tipo_consumo']) then raise exception 'Indica qué quieres modificar de la oferta'; end if;
  if p_datos ? 'consumiciones' then
   num:=(p_datos->>'consumiciones')::integer;
   if num is null or num not between 1 and 3 then raise exception 'Elige entre una y tres consumiciones'; end if;
   if exists(select 1 from public.entradas where id=any(ids) and coalesce(consumiciones_utilizadas,0)>num) then raise exception 'No puedes dejar menos consumiciones que las ya utilizadas'; end if;
  end if;
  if p_datos ? 'precio' then
   nuevo_precio:=(p_datos->>'precio')::numeric;
   if nuevo_precio is null or nuevo_precio<0 or nuevo_precio>10000 or nuevo_precio<>round(nuevo_precio,2) then raise exception 'Precio inválido'; end if;
  end if;
  if p_datos ? 'ropero' then
   rop:=(p_datos->>'ropero')::boolean;
   if rop is null then raise exception 'Indica si incluye ropero'; end if;
   if not rop and exists(select 1 from public.entradas where id=any(ids) and ropero_utilizado is true) then raise exception 'No puedes quitar un ropero ya utilizado'; end if;
  end if;
  if p_datos ? 'tipo_consumo' then
   tipo:=p_datos->>'tipo_consumo';
   if tipo is null or tipo not in ('copas','bebidas') then raise exception 'Tipo de consumición inválido'; end if;
   if exists(select 1 from public.entradas where id=any(ids) and coalesce(consumiciones_utilizadas,0)>0 and coalesce(tipo_consumo_v16,case when consumiciones=3 then 'copas' else 'bebidas' end)<>tipo) then raise exception 'No puedes cambiar el tipo después de utilizar consumiciones'; end if;
  end if;
  select g.total+coalesce(sum(coalesce(nuevo_precio,0)-coalesce(t.precio,0)),0) into nuevo_total from public.entradas t where t.id=any(ids);
  if nuevo_precio is null then nuevo_total:=g.total; end if;
  if nuevo_total<g.abonado then raise exception 'El total quedaría por debajo de lo recibido. Corrige primero el importe recibido si corresponde.'; end if;
  update public.entradas t set consumiciones=coalesce(num,t.consumiciones),precio=coalesce(nuevo_precio,t.precio),ropero=coalesce(rop,t.ropero),tipo_consumo_v16=coalesce(tipo,t.tipo_consumo_v16) where t.id=any(ids);
  update mgk_private.grupos_v15 set total=nuevo_total where id=gid;
 else
  select * into s from mgk_private.grupos_v15 where id=sid;
  select * into sev from public.eventos where id=s.evento_id;
  if s.fusionada_en is not null or s.cancelada_en is not null or sev.activo is not true then raise exception 'Reserva de origen no disponible'; end if;
  if p_datos->>'revision_origen' is distinct from mgk_private.reserva_revision_v210(sid) then raise exception 'La reserva de origen cambió. Actualiza y revisa antes de unir.'; end if;
  select count(*) into fuente from public.entradas where grupo_v15=sid and anulada is not true;
  if propio+fuente>100 then raise exception 'La reserva unida no puede superar 100 personas'; end if;
  if exists(select 1 from public.entradas a join public.entradas b on a.telefono_v15=b.telefono_v15 where a.grupo_v15=gid and b.grupo_v15=sid and a.telefono_v15 is not null) then raise exception 'Ambas reservas tienen entradas asignadas al mismo teléfono. Revisa esas asignaciones antes de unir.'; end if;
  select id into persona from public.entradas where grupo_v15=gid and responsable_v16 and anulada is not true order by creada,id limit 1;
  if persona is null then select id into persona from public.entradas where grupo_v15=sid and responsable_v16 and anulada is not true order by creada,id limit 1; end if;
  if persona is null then raise exception 'Asigna primero una entrada de responsable en una de las reservas'; end if;
  select count(*) into otros from public.entradas where evento_id=ev.id and grupo_v15 is distinct from gid and grupo_v15 is distinct from sid and anulada is not true;
  if otros>0 and propio+fuente+otros>ev.aforo then raise exception 'Aforo insuficiente en el evento compartido'; end if;
  antes:=antes||jsonb_build_object('origen',mgk_private.reserva_resumen_v210(sid));
  insert into mgk_private.reserva_enlaces_v210(grupo_id,entrada_id) select sid,id from public.entradas where grupo_v15=sid;
  update mgk_private.grupos_v15 set entrada_propia_enlace=(select id from public.entradas where grupo_v15=sid and responsable_v16 and anulada is not true order by creada,id limit 1),fusionada_en=gid,fusionada_fecha=now(),fusionada_por=auth.uid() where id=sid;
  -- The one-responsible unique index is immediate: clear the source flag first.
  update public.entradas set responsable_v16=(id=persona) where grupo_v15 in (gid,sid) and responsable_v16 is distinct from (id=persona);
  update public.entradas set grupo_v15=gid,evento_id=ev.id where grupo_v15=sid;
  update mgk_private.grupos_v15 set total=g.total+s.total,abonado=g.abonado+s.abonado where id=gid;
  if otros=0 then update public.eventos set aforo=greatest(1,propio+fuente) where id=ev.id; end if;
  if sev.id<>ev.id and not exists(select 1 from public.entradas where evento_id=sev.id)
   and not exists(select 1 from mgk_private.grupos_v15 where evento_id=sev.id and fusionada_en is null and cancelada_en is null) then
   update public.eventos set activo=false where id=sev.id;
  end if;
 end if;
 select * into g from mgk_private.grupos_v15 where id=gid;
 update public.entradas set pagada=(g.abonado=g.total) where grupo_v15=gid and pagada is distinct from (g.abonado=g.total);
 despues:=mgk_private.reserva_resumen_v210(gid);
 insert into mgk_private.reserva_cambios_v210(solicitud,local_id,grupo_id,origen_id,accion,actor,datos,antes,despues,ajuste_abonado)
 values(req,lid,gid,sid,p_accion,auth.uid(),payload,antes,despues,ajuste);
 return mgk_private.v15_detalle(gid);
end $f$;
create function public.mgk_reserva_editar(p_accion text,p_datos jsonb) returns jsonb
language sql security invoker set search_path='' as $$select mgk_private.reserva_editar_v210(p_accion,p_datos)$$;
revoke all on function public.mgk_reserva_editar(text,jsonb),mgk_private.reserva_editar_v210(text,jsonb) from public,anon,authenticated;
grant execute on function public.mgk_reserva_editar(text,jsonb),mgk_private.reserva_editar_v210(text,jsonb) to authenticated;

-- A merged source link keeps its original audience, never the whole destination.
create function mgk_private.reserva_publica_v210(p_grupo uuid,p_enlace uuid,p_propia uuid) returns jsonb
language sql stable set search_path='' as $f$
 with detalle as (select mgk_private.v15_detalle(p_grupo)-'total'-'abonado'-'pendiente'-'token'-'revision' as d)
 select jsonb_set(jsonb_set(d,'{entradas}',coalesce((select jsonb_agg(x-'invitacion'-'telefono'-'invitado'-'precio'-'pagada')
   from jsonb_array_elements(d->'entradas') x
   where p_enlace=p_grupo or exists(select 1 from mgk_private.reserva_enlaces_v210 a where a.grupo_id=p_enlace and a.entrada_id=(x->>'id')::uuid)),'[]'::jsonb)),
  '{evento}',(d->'evento')-'aforo')||jsonb_build_object('entrada_propia',p_propia,'enlace_limitado',p_enlace<>p_grupo)
 from detalle
$f$;
revoke all on function mgk_private.reserva_publica_v210(uuid,uuid,uuid) from public,anon,authenticated;

create or replace function mgk_private.v15_reparto(p_token uuid,p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare enlace mgk_private.grupos_v15; g mgk_private.grupos_v15; t public.entradas;
 gid uuid; propia uuid; nom text; tel text; intentos integer;
begin
 select * into enlace from mgk_private.grupos_v15 where token=p_token;
 if not found then raise exception 'Enlace no válido o evento cerrado'; end if;
 -- A concurrent merge can move the canonical group while a link is opening.
 for intentos in 1..100 loop
  gid:=mgk_private.reserva_canonica_v210(enlace.id);
  select * into g from mgk_private.grupos_v15 where id=gid for update;
  if not found then raise exception 'Enlace no válido o evento cerrado'; end if;
  exit when g.fusionada_en is null;
 end loop;
 if g.fusionada_en is not null or g.cancelada_en is not null or not exists(select 1 from public.eventos where id=g.evento_id and activo is true) then raise exception 'Enlace no válido o evento cerrado'; end if;
 -- Refresh alias metadata if the first read happened just before a merge committed.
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
 select * into t from public.entradas where grupo_v15=gid and id=(p_datos->>'entrada')::uuid
  and (enlace.id=gid or exists(select 1 from mgk_private.reserva_enlaces_v210 a where a.grupo_id=enlace.id and a.entrada_id=(p_datos->>'entrada')::uuid)) for update;
 if not found or t.anulada is true or t.utilizada is true then raise exception 'Entrada no modificable'; end if;
 if t.responsable_v16 or exists(select 1 from mgk_private.grupos_v15 x where x.entrada_propia_enlace=t.id) then raise exception 'Entrada personal ya vinculada: no se reparte'; end if;
 if p_accion='repartir_una_vez' then
  if t.estado_envio_v15='confirmado' then raise exception 'Esta entrada ya está repartida y bloqueada'; end if;
  update public.entradas set estado_envio_v15='confirmado',enviada=true,fecha_envio=coalesce(fecha_envio,now()) where id=t.id returning * into t;
  return jsonb_build_object('invitacion',t.invitacion_v15,'cliente',coalesce(t.invitado_v15,t.cliente),'bloqueada',true);
 elsif p_accion='asignar' then
  nom:=trim(p_datos->>'nombre'); tel:=p_datos->>'telefono';
  if nom is null or length(nom) not between 1 and 120 or tel is null or tel !~ '^[0-9]{8,15}$' then raise exception 'Datos del invitado inválidos'; end if;
  if t.estado_envio_v15='confirmado' then raise exception 'Entrada ya enviada. Usa reenviar al mismo invitado.'; end if;
  if exists(select 1 from public.entradas where grupo_v15=gid and id<>t.id and telefono_v15=tel) then raise exception 'Este teléfono ya tiene una entrada asignada'; end if;
  update public.entradas set invitado_v15=nom,telefono_v15=tel,estado_envio_v15='preparado' where id=t.id;
 elsif p_accion='confirmar' then
  if t.estado_envio_v15 not in ('preparado','confirmado') then raise exception 'Primero prepara el envío'; end if;
  update public.entradas set estado_envio_v15='confirmado',enviada=true,fecha_envio=coalesce(fecha_envio,now()) where id=t.id;
 else raise exception 'Acción inválida'; end if;
 return mgk_private.reserva_publica_v210(gid,enlace.id,propia);
end $f$;

-- Keep existing admin mutations and lists aware of merged reservations.
CREATE OR REPLACE FUNCTION mgk_private.v15_admin(p_accion text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lid uuid; g mgk_private.grupos_v15; ev public.eventos; gid uuid; eid uuid; req uuid; a int; b int; pa numeric; pb numeric; ant numeric; suma numeric; n int; i int; nom text; rop boolean; metodo text; responsable_tipo text; responsable_idx int; nc int; nb int; dia date; ini time; fin time; desde timestamptz; hasta timestamptz;
begin
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 if p_datos->>'grupo' is not null and not exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=(p_datos->>'grupo')::uuid and e.local_id=lid) then raise exception 'Reserva no autorizada en este local'; end if;
 if p_datos->>'grupo' is not null and exists(select 1 from mgk_private.grupos_v15 where id=(p_datos->>'grupo')::uuid and fusionada_en is not null) then raise exception 'Esta reserva ya se ha unido a otra. Actualiza la lista.'; end if;
 if p_accion in ('crear','listar') and not exists(select 1 from public.eventos e where e.id=(p_datos->>'evento')::uuid and e.local_id=lid) then raise exception 'Evento no autorizado en este local'; end if;
 if p_datos->>'solicitud' is not null and exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.solicitud=(p_datos->>'solicitud')::uuid and e.local_id<>lid) then raise exception 'Solicitud incompatible'; end if;
 if p_accion='asignar_responsable' then
  gid:=(p_datos->>'grupo')::uuid;
  select evento_id into eid from mgk_private.grupos_v15 where id=gid;
  perform 1 from public.eventos where id=eid and activo is true for update;
  if not found then raise exception 'Reserva no disponible'; end if;
  select * into g from mgk_private.grupos_v15 where id=gid for update;
  if not found or g.cancelada_en is not null then raise exception 'Reserva no disponible'; end if;
  if exists(select 1 from public.entradas where grupo_v15=gid and responsable_v16) then raise exception 'La reserva ya tiene responsable'; end if;
  update public.entradas set responsable_v16=true where grupo_v15=gid and id=(p_datos->>'entrada')::uuid and anulada is not true and utilizada is not true and estado_envio_v15='pendiente';
  if not found then raise exception 'Elige una entrada aún no repartida ni utilizada'; end if;
  return mgk_private.v15_detalle(gid);
 elsif p_accion='listar_todas' then
  return coalesce((select jsonb_agg(mgk_private.v15_detalle(x.id) order by e.fecha desc,x.creado desc) from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where e.local_id=lid and e.activo is true and x.cancelada_en is null and x.fusionada_en is null),'[]'::jsonb);
 elsif p_accion='crear_fecha' then
  req:=(p_datos->>'solicitud')::uuid; nom:=trim(p_datos->>'nombre'); dia:=(p_datos->>'fecha')::date; ini:=(p_datos->>'inicio')::time; fin:=(p_datos->>'fin')::time;
  a:=(p_datos->>'copas')::int; b:=(p_datos->>'bebidas')::int;
  if req is null or nom is null or length(nom) not between 1 and 120 or dia is null or ini is null or fin is null or a is null or b is null or a<0 or b<0 or a+b not between 1 and 100 then raise exception 'Revisa la fecha, nombre y número de personas'; end if;
  desde:=(dia+ini) at time zone 'Europe/Madrid'; hasta:=((dia+case when fin<=ini then 1 else 0 end)+fin) at time zone 'Europe/Madrid';
  if hasta<=now() then raise exception 'La reserva ya ha terminado'; end if;
  perform pg_advisory_xact_lock(hashtextextended(req::text,0));
  perform pg_advisory_xact_lock(hashtextextended(lid::text||'|'||lower(nom)||'|'||dia::text,1));
  select * into g from mgk_private.grupos_v15 where solicitud=req;
  if found then
   if g.creado_por<>auth.uid() or lower(g.nombre)<>lower(nom) then raise exception 'Solicitud incompatible'; end if;
   return mgk_private.v15_detalle(g.id);
  end if;
  if exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where e.local_id=lid and x.fusionada_en is null and lower(x.nombre)=lower(nom) and (e.fecha at time zone 'Europe/Madrid')::date=dia and e.activo is true and x.cancelada_en is null) then raise exception 'Ya existe esa reserva para el día indicado. Ábrela en Reservas guardadas.'; end if;
  insert into public.eventos(nombre,fecha,fecha_fin,aforo,precio,activo,local_id) values(nom,desde,hasta,a+b,0,true,lid) returning id into eid;
  return mgk_private.v15_admin('crear',p_datos||jsonb_build_object('evento',eid,'ropero',false));
 elsif p_accion='listar' then
  return coalesce((select jsonb_agg(mgk_private.v15_detalle(x.id) order by x.creado desc) from mgk_private.grupos_v15 x where x.evento_id=(p_datos->>'evento')::uuid and x.cancelada_en is null and x.fusionada_en is null),'[]'::jsonb);
 elsif p_accion='crear' then
  eid:=(p_datos->>'evento')::uuid; req:=(p_datos->>'solicitud')::uuid; a:=(p_datos->>'copas')::int; b:=(p_datos->>'bebidas')::int;
  nc:=coalesce((p_datos->>'num_copas')::int,3); nb:=coalesce((p_datos->>'num_bebidas')::int,2);
  if nc not between 1 and 3 or nb not between 1 and 3 then raise exception 'Elige entre 1 y 3 consumiciones por persona'; end if;
  pa:=(p_datos->>'precio_copas')::numeric; pb:=(p_datos->>'precio_bebidas')::numeric; ant:=(p_datos->>'anticipo')::numeric;
  nom:=trim(p_datos->>'nombre'); rop:=(p_datos->>'ropero')::boolean;
  if req is null or a is null or b is null or a<0 or b<0 or a+b not between 1 and 100 or pa is null or pb is null or pa<0 or pb<0 or pa>10000 or pb>10000 or pa<>round(pa,2) or pb<>round(pb,2) or ant is null or ant<0 or ant<>round(ant,2) or nom is null or length(nom) not between 1 and 120 or rop is null then raise exception 'Datos de reserva inválidos'; end if;
  responsable_tipo:=p_datos->>'responsable_tipo';
  if responsable_tipo is not null then
   if responsable_tipo not in ('copas','bebidas') or (responsable_tipo='copas' and a=0) or (responsable_tipo='bebidas' and b=0) then raise exception 'Selecciona una oferta disponible para el responsable'; end if;
   responsable_idx:=case when responsable_tipo='copas' then 1 else a+1 end;
  end if;
  suma:=a*pa+b*pb; if ant>suma then raise exception 'Anticipo superior al total'; end if;
  select * into ev from public.eventos where id=eid for update;
  if not found or ev.activo is not true or (ev.fecha_fin is not null and ev.fecha_fin<=now()) then raise exception 'Evento cerrado'; end if;
  select * into g from mgk_private.grupos_v15 where solicitud=req;
  if found then if g.evento_id<>eid then raise exception 'Solicitud de otro evento'; end if; return mgk_private.v15_detalle(g.id); end if;
  select count(*) into n from public.entradas where evento_id=eid and anulada is not true;
  if n+a+b>ev.aforo then raise exception 'Aforo insuficiente: % plazas disponibles',greatest(0,ev.aforo-n); end if;
  if exists(select 1 from mgk_private.grupos_v15 where evento_id=eid and fusionada_en is null and lower(nombre)=lower(nom)) then raise exception 'Ya existe una reserva con ese nombre en el evento. Recupérala de la lista.'; end if;
  insert into mgk_private.grupos_v15(evento_id,nombre,total,abonado,solicitud,creado_por) values(eid,nom,suma,ant,req,auth.uid()) returning * into g;
  if ant>0 then insert into mgk_private.pagos_v15 values(req,g.id,ant,'anticipo registrado',auth.uid(),now()); end if;
  for i in 1..(a+b) loop
   insert into public.entradas(evento_id,cliente,precio,consumiciones,ropero,pagada,utilizada,anulada,grupo_v15,invitacion_v15,tipo_consumo_v16,responsable_v16)
   values(eid,nom||' · '||lpad(i::text,3,'0'),case when i<=a then pa else pb end,case when i<=a then nc else nb end,rop,ant=suma,false,false,g.id,gen_random_uuid(),case when i<=a then 'copas' else 'bebidas' end,coalesce(i=responsable_idx,false));
  end loop;
  return mgk_private.v15_detalle(g.id);
 elsif p_accion='cancelar' then
  gid:=(p_datos->>'grupo')::uuid;
  if p_datos->>'confirmar' is distinct from 'ELIMINAR' then raise exception 'Confirmación necesaria'; end if;
  select evento_id into eid from mgk_private.grupos_v15 where id=gid;
  perform 1 from public.eventos where id=eid for update;
  select * into g from mgk_private.grupos_v15 where id=gid for update;
  if not found then raise exception 'Reserva inexistente'; end if;
  if g.cancelada_en is null then
   update mgk_private.grupos_v15 set cancelada_en=now(),cancelada_por=auth.uid() where id=gid;
   update public.entradas set anulada=true where grupo_v15=gid;
  end if;
  return jsonb_build_object('cancelada',true,'grupo',gid,'abonado',g.abonado);
 elsif p_accion='pagar' then
  gid:=(p_datos->>'grupo')::uuid; req:=(p_datos->>'solicitud')::uuid; ant:=(p_datos->>'importe')::numeric; metodo:=p_datos->>'metodo';
  if req is null or ant is null or ant<=0 or ant<>round(ant,2) or metodo is null or metodo not in ('efectivo','tarjeta','transferencia','otro') then raise exception 'Pago inválido'; end if;
  select evento_id into eid from mgk_private.grupos_v15 where id=gid;
  perform 1 from public.eventos where id=eid and activo is true for share;
  if not found then raise exception 'Evento inactivo o reserva inexistente'; end if;
  select * into g from mgk_private.grupos_v15 where id=gid for update;
  if not found or g.cancelada_en is not null then raise exception 'Reserva inexistente o cancelada'; end if;
  if exists(select 1 from mgk_private.pagos_v15 where solicitud=req and grupo_id=gid) then return mgk_private.v15_detalle(gid); end if;
  if not exists(select 1 from public.eventos where id=g.evento_id and activo is true) then raise exception 'Evento inactivo'; end if;
  if ant>g.total-g.abonado then raise exception 'El importe supera el saldo pendiente'; end if;
  insert into mgk_private.pagos_v15 values(req,gid,ant,metodo,auth.uid(),now());
  update mgk_private.grupos_v15 set abonado=abonado+ant where id=gid returning * into g;
  update public.entradas set pagada=(g.abonado=g.total) where grupo_v15=gid;
  return mgk_private.v15_detalle(gid);
 else raise exception 'Acción inválida'; end if;
end $function$;
