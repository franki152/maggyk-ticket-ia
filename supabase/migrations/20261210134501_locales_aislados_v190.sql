-- V190: independent venues, with legacy records retained in the original MAGGYK venue.
-- Created by Supabase CLI; ordered after the already existing V187 dependency.
-- No ticket IDs, invitation tokens, balances, access counts or wardrobe codes change.
create table mgk_private.locales (
 id uuid primary key default gen_random_uuid(),
 nombre text not null check(length(trim(nombre)) between 1 and 80),
 creado_por uuid,
 creado timestamptz not null default now(),
 solicitud uuid unique,
 legado boolean not null default false
);
create unique index locales_unico_legado on mgk_private.locales(legado) where legado;
create table mgk_private.local_miembros (
 usuario uuid not null,
 local_id uuid not null references mgk_private.locales(id),
 primary key(usuario,local_id)
);
create table mgk_private.local_sesiones (
 usuario uuid not null,
 sesion text not null,
 local_id uuid not null references mgk_private.locales(id),
 actualizado timestamptz not null default now(),
 primary key(usuario,sesion),
 foreign key(usuario,local_id) references mgk_private.local_miembros(usuario,local_id)
);
create table mgk_private.activacion_intentos (
 origen text not null,
 puesto text not null,
 inicio timestamptz not null default now(),
 intentos integer not null default 0,
 primary key(origen,puesto)
);
create index local_miembros_local_idx on mgk_private.local_miembros(local_id);
create index local_sesiones_miembro_idx on mgk_private.local_sesiones(usuario,local_id);
create index local_sesiones_local_idx on mgk_private.local_sesiones(local_id);
alter table mgk_private.locales enable row level security;
alter table mgk_private.local_miembros enable row level security;
alter table mgk_private.local_sesiones enable row level security;
alter table mgk_private.activacion_intentos enable row level security;
revoke all on mgk_private.locales,mgk_private.local_miembros,mgk_private.local_sesiones,mgk_private.activacion_intentos from public,anon,authenticated;

alter table public.empleados add column local_id uuid references mgk_private.locales(id);
alter table public.eventos add column local_id uuid references mgk_private.locales(id);
alter table public.mgk_equipos add column local_id uuid references mgk_private.locales(id);
alter table public.mgk_codigos_equipo add column local_id uuid references mgk_private.locales(id);
alter table public.mgk_solicitudes_equipo add column local_id uuid references mgk_private.locales(id);
alter table mgk_private.ropero_real add column local_id uuid references mgk_private.locales(id);
alter table mgk_private.ropero_archivo add column local_id uuid references mgk_private.locales(id);

do $backfill$
declare lid uuid;
begin
 insert into mgk_private.locales(nombre,legado) values('MAGGYK',true) returning id into lid;
 update public.empleados set local_id=lid;
 insert into mgk_private.local_miembros(usuario,local_id) select id,lid from public.empleados where rol='administrador';
 update public.eventos set local_id=lid;
 update public.mgk_equipos set local_id=lid;
 update public.mgk_codigos_equipo set local_id=lid;
 update public.mgk_solicitudes_equipo set local_id=lid;
 update mgk_private.ropero_real set local_id=lid;
 update mgk_private.ropero_archivo set local_id=lid;
end $backfill$;
alter table public.empleados alter column local_id set not null;
alter table public.eventos alter column local_id set not null;
alter table public.mgk_equipos alter column local_id set not null;
alter table public.mgk_codigos_equipo alter column local_id set not null;
alter table public.mgk_solicitudes_equipo alter column local_id set not null;
alter table mgk_private.ropero_real alter column local_id set not null;
alter table mgk_private.ropero_archivo alter column local_id set not null;
create index eventos_local_idx on public.eventos(local_id);
create index empleados_local_idx on public.empleados(local_id);
create index equipos_responsable_local_idx on public.mgk_equipos(responsable,local_id,puesto);
create index codigos_responsable_local_idx on public.mgk_codigos_equipo(responsable,local_id,puesto);
create index solicitudes_responsable_local_idx on public.mgk_solicitudes_equipo(responsable,local_id,puesto);
create index equipos_local_idx on public.mgk_equipos(local_id);
create index codigos_local_idx on public.mgk_codigos_equipo(local_id);
create index solicitudes_local_idx on public.mgk_solicitudes_equipo(local_id);
drop index mgk_private.ropero_real_percha_ocupada;
create unique index ropero_real_percha_ocupada on mgk_private.ropero_real(local_id,percha) where entregada is null;
create index ropero_real_local_idx on mgk_private.ropero_real(local_id);
create index ropero_archivo_local_idx on mgk_private.ropero_archivo(local_id);

create function mgk_private.local_contexto() returns uuid
language plpgsql stable security definer set search_path='' as $f$
declare emp public.empleados; lid uuid; sid text;
begin
 if auth.uid() is null then return null; end if;
 select * into emp from public.empleados where id=auth.uid() and activo is true;
 if not found then return null; end if;
 if emp.rol='puerta' then return emp.local_id; end if;
 if emp.rol<>'administrador' then return null; end if;
 sid:=coalesce(nullif(auth.jwt()->>'session_id',''),'legacy');
 select s.local_id into lid from mgk_private.local_sesiones s
 join mgk_private.local_miembros m on m.usuario=s.usuario and m.local_id=s.local_id
 where s.usuario=auth.uid() and s.sesion=sid;
 if lid is not null then return lid; end if;
 select m.local_id into lid from mgk_private.local_miembros m where m.usuario=auth.uid() and m.local_id=emp.local_id;
 return lid;
end $f$;

create function mgk_private.local_actual() returns uuid
language plpgsql stable security definer set search_path='' as $f$
declare lid uuid; esperado text;
begin
 lid:=mgk_private.local_contexto();
 esperado:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'x-mgk-local';
 if esperado is not null and esperado is distinct from lid::text then
  raise exception 'El local cambió. Actualiza la pantalla antes de continuar.';
 end if;
 return lid;
end $f$;

create function mgk_private.local_exigir() returns uuid
language plpgsql stable security definer set search_path='' as $f$
declare lid uuid;
begin
 lid:=mgk_private.local_actual();
 if lid is null then raise exception 'Sin local autorizado'; end if;
 return lid;
end $f$;

create function mgk_private.locales_operar(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare lid uuid; req uuid; nom text; sid text; creado uuid; es_jefe boolean; items jsonb;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 es_jefe:=mgk_private.mgk_rol()='admin';
 lid:=mgk_private.local_contexto();
 if lid is null then raise exception 'Sin local autorizado'; end if;
 sid:=coalesce(nullif(auth.jwt()->>'session_id',''),'legacy');
 if p_accion='crear' then
  if not es_jefe then raise exception 'Solo el jefe'; end if;
  nom:=trim(p_datos->>'nombre'); req:=(p_datos->>'solicitud')::uuid;
  if nom is null or length(nom) not between 1 and 80 or req is null then raise exception 'Indica el nombre del local'; end if;
  perform pg_advisory_xact_lock(hashtextextended(req::text,188));
  select id into creado from mgk_private.locales where solicitud=req and creado_por=auth.uid() and nombre=nom;
  if creado is null then
   if exists(select 1 from mgk_private.locales l join mgk_private.local_miembros m on m.local_id=l.id where m.usuario=auth.uid() and lower(l.nombre)=lower(nom)) then raise exception 'Ya tienes un local con ese nombre'; end if;
   insert into mgk_private.locales(nombre,creado_por,solicitud) values(nom,auth.uid(),req) returning id into creado;
   insert into mgk_private.local_miembros(usuario,local_id) values(auth.uid(),creado);
  end if;
  lid:=creado;
 elsif p_accion='seleccionar' then
  if not es_jefe then raise exception 'El móvil está asignado a su local'; end if;
  lid:=(p_datos->>'local')::uuid;
  if not exists(select 1 from mgk_private.local_miembros where usuario=auth.uid() and local_id=lid) then raise exception 'Local no autorizado'; end if;
 elsif p_accion is distinct from 'listar' then raise exception 'Acción inválida'; end if;
 if p_accion in ('crear','seleccionar') then
  insert into mgk_private.local_sesiones(usuario,sesion,local_id) values(auth.uid(),sid,lid)
  on conflict(usuario,sesion) do update set local_id=excluded.local_id,actualizado=now();
 end if;
 if es_jefe then
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'nombre',l.nombre) order by l.creado,l.id),'[]'::jsonb) into items
  from mgk_private.locales l join mgk_private.local_miembros m on m.local_id=l.id where m.usuario=auth.uid();
 else select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre)) into items from mgk_private.locales where id=lid; end if;
 return jsonb_build_object('actual',(select jsonb_build_object('id',id,'nombre',nombre) from mgk_private.locales where id=lid),'locales',items,'puede_crear',es_jefe);
end $f$;
create function public.mgk_locales(p_accion text default 'listar',p_datos jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select mgk_private.locales_operar(p_accion,p_datos)$$;
revoke all on function mgk_private.local_contexto(),mgk_private.local_actual(),mgk_private.local_exigir(),mgk_private.locales_operar(text,jsonb),public.mgk_locales(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.local_contexto(),mgk_private.local_actual(),mgk_private.local_exigir(),mgk_private.locales_operar(text,jsonb),public.mgk_locales(text,jsonb) to authenticated;
alter table public.eventos alter column local_id set default mgk_private.local_exigir();
alter table mgk_private.ropero_real alter column local_id set default mgk_private.local_exigir();
-- New venues must not inherit the original venue's postal address.
alter table public.eventos alter column ubicacion drop default;

create function mgk_private.local_inmutable() returns trigger
language plpgsql set search_path='' as $$begin
 if new.local_id is distinct from old.local_id then raise exception 'No se puede trasladar un registro a otro local'; end if;
 return new;
end$$;
revoke all on function mgk_private.local_inmutable() from public,anon,authenticated;
create trigger eventos_local_inmutable before update of local_id on public.eventos for each row execute function mgk_private.local_inmutable();
create trigger ropero_local_inmutable before update of local_id on mgk_private.ropero_real for each row execute function mgk_private.local_inmutable();
create trigger equipos_local_inmutable before update of local_id on public.mgk_equipos for each row execute function mgk_private.local_inmutable();
create trigger empleados_local_inmutable before update of local_id on public.empleados for each row execute function mgk_private.local_inmutable();

-- Restrictive policies compose with existing admin policies; they cannot be bypassed
-- by one of the older permissive policies left from previous releases.
alter table public.eventos enable row level security;
alter table public.entradas enable row level security;
alter table public.accesos enable row level security;
alter table public.empleados enable row level security;
create policy mgk_eventos_local_aislado on public.eventos as restrictive for all to authenticated
 using(local_id=(select mgk_private.local_actual())) with check(local_id=(select mgk_private.local_actual()));
create policy mgk_entradas_local_aislado on public.entradas as restrictive for all to authenticated
 using(exists(select 1 from public.eventos e where e.id=evento_id and e.local_id=(select mgk_private.local_actual())))
 with check(exists(select 1 from public.eventos e where e.id=evento_id and e.local_id=(select mgk_private.local_actual())));
create policy mgk_accesos_local_aislado on public.accesos as restrictive for all to authenticated
 using(exists(select 1 from public.entradas t join public.eventos e on e.id=t.evento_id where t.id=entrada_id and e.local_id=(select mgk_private.local_actual())))
 with check(exists(select 1 from public.entradas t join public.eventos e on e.id=t.evento_id where t.id=entrada_id and e.local_id=(select mgk_private.local_actual())));
-- Activation uses the service-only path; unassigned accounts never gain a venue implicitly.
grant insert(local_id),select(local_id) on public.empleados to service_role;

create function mgk_private.canjear_directo_local(p_puesto text,p_hash text,p_origen text)
returns table(responsable uuid,local_id uuid) language plpgsql security definer set search_path='' as $f$
declare origen_key text; intentos_actuales integer;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'Sin permiso'; end if;
 if p_puesto not in ('puerta','ropero') or p_hash is null or length(p_hash)<>64 then return; end if;
 origen_key:=case when p_origen ~ '^[0-9a-f]{64}$' then p_origen else 'legacy' end;
 perform pg_advisory_xact_lock(hashtextextended(origen_key||':'||p_puesto,189));
 delete from mgk_private.activacion_intentos where inicio<now()-interval '10 minutes';
 insert into mgk_private.activacion_intentos(origen,puesto) values(origen_key,p_puesto) on conflict do nothing;
 update mgk_private.activacion_intentos i set intentos=case when i.inicio<now()-interval '2 minutes' then 1 else i.intentos+1 end,
 inicio=case when i.inicio<now()-interval '2 minutes' then now() else i.inicio end where i.origen=origen_key and i.puesto=p_puesto returning intentos into intentos_actuales;
 if intentos_actuales>5 then return; end if;
 return query delete from public.mgk_codigos_equipo c using public.empleados e,mgk_private.local_miembros m
 where c.puesto=p_puesto and c.hash=p_hash and c.caduca>now() and c.intentos<6
 and e.id=c.responsable and e.activo is true and e.rol='administrador' and m.usuario=e.id and m.local_id=c.local_id
 returning c.responsable,c.local_id;
 -- Successful activation must not consume the failed-attempt allowance for the
 -- venue's shared Wi-Fi: a batch of legitimate phones can activate consecutively.
 if found then
  delete from mgk_private.activacion_intentos where origen=origen_key and puesto=p_puesto;
 end if;
end $f$;
create function public.mgk_canjear_directo_local(p_puesto text,p_hash text,p_origen text default '')
returns table(responsable uuid,local_id uuid) language sql security invoker set search_path='' as $$select * from mgk_private.canjear_directo_local(p_puesto,p_hash,p_origen)$$;
revoke all on function mgk_private.canjear_directo_local(text,text,text),public.mgk_canjear_directo_local(text,text,text) from public,anon,authenticated;
grant usage on schema mgk_private to service_role;
grant execute on function mgk_private.canjear_directo_local(text,text,text),public.mgk_canjear_directo_local(text,text,text) to service_role;
create or replace function public.mgk_canjear_directo(p_puesto text,p_hash text) returns table(responsable uuid)
language sql security invoker set search_path='' as $$select x.responsable from public.mgk_canjear_directo_local(p_puesto,p_hash,'') x$$;
revoke all on function public.mgk_canjear_directo(text,text) from public,anon,authenticated;
grant execute on function public.mgk_canjear_directo(text,text) to service_role;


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
  return coalesce((select jsonb_agg(mgk_private.v15_detalle(x.id) order by e.fecha desc,x.creado desc) from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where e.local_id=lid and e.activo is true and x.cancelada_en is null),'[]'::jsonb);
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
  if exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where e.local_id=lid and lower(x.nombre)=lower(nom) and (e.fecha at time zone 'Europe/Madrid')::date=dia and e.activo is true and x.cancelada_en is null) then raise exception 'Ya existe esa reserva para el día indicado. Ábrela en Reservas guardadas.'; end if;
  insert into public.eventos(nombre,fecha,fecha_fin,aforo,precio,activo,local_id) values(nom,desde,hasta,a+b,0,true,lid) returning id into eid;
  return mgk_private.v15_admin('crear',p_datos||jsonb_build_object('evento',eid,'ropero',false));
 elsif p_accion='listar' then
  return coalesce((select jsonb_agg(mgk_private.v15_detalle(x.id) order by x.creado desc) from mgk_private.grupos_v15 x where x.evento_id=(p_datos->>'evento')::uuid and x.cancelada_en is null),'[]'::jsonb);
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
  if exists(select 1 from mgk_private.grupos_v15 where evento_id=eid and lower(nombre)=lower(nom)) then raise exception 'Ya existe una reserva con ese nombre en el evento. Recupérala de la lista.'; end if;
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

CREATE OR REPLACE FUNCTION mgk_private.v15_detalle(g uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',x.id,'token',x.token,'nombre',x.nombre,'total',x.total,'abonado',x.abonado,'pendiente',x.total-x.abonado,
 'evento',jsonb_build_object('id',e.id,'nombre',e.nombre,'fecha',e.fecha,'activo',e.activo,'local_nombre',(select nombre from mgk_private.locales where id=e.local_id)),
 'entradas',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'responsable',t.responsable_v16,'cliente',t.cliente,'precio',t.precio,'pagada',x.abonado=x.total,'consumiciones',t.consumiciones,'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),'ropero',t.ropero,'invitacion',t.invitacion_v15,'invitado',t.invitado_v15,'telefono',t.telefono_v15,'envio',t.estado_envio_v15,'utilizada',t.utilizada,'anulada',t.anulada) order by t.cliente) from public.entradas t where t.grupo_v15=x.id),'[]'::jsonb))
 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=g
$function$;

revoke all on function mgk_private.v15_detalle(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION mgk_private.v15_ticket(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('codigo',t.codigo,'responsable',t.responsable_v16,'cliente',coalesce(t.invitado_v15,t.cliente),'consumiciones',t.consumiciones,'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),'ropero',t.ropero,'utilizada',t.utilizada,'evento',jsonb_build_object('nombre',e.nombre,'fecha',e.fecha,'local_nombre',(select nombre from mgk_private.locales where id=e.local_id)))
 from public.entradas t join mgk_private.grupos_v15 g on g.id=t.grupo_v15 join public.eventos e on e.id=t.evento_id
 where t.invitacion_v15=p_token and t.anulada is not true and e.activo is true and g.cancelada_en is null
$function$;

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
 return jsonb_build_object('estado',estado,'responsable',t.responsable_v16,'cliente',coalesce(t.invitado_v15,t.cliente),'grupo',g.nombre,'pendiente',case when g.id is not null then g.total-g.abonado else case when t.pagada is true then 0 else t.precio end end,'fecha_acceso',t.fecha_acceso,'restantes',greatest(0,coalesce(t.consumiciones,0)-coalesce(t.consumiciones_utilizadas,0)));
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.mgk_validar_auto(p_codigo uuid, p_accion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lid uuid; t public.entradas; ev public.eventos; g mgk_private.grupos_v15; r jsonb; total int; dentro int;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 if p_accion is null or p_accion not in ('entrada','consumicion','ropero') then raise exception 'Acción inválida'; end if;
 select t1.* into t from public.entradas t1 join public.eventos e1 on e1.id=t1.evento_id where t1.codigo=p_codigo and e1.local_id=lid;
 if not found then return jsonb_build_object('estado','NO_EXISTE'); end if;
 select * into ev from public.eventos where id=t.evento_id for update;
 if not found then return jsonb_build_object('estado','NO_EXISTE'); end if;
 if t.grupo_v15 is not null then
  select * into g from mgk_private.grupos_v15 where id=t.grupo_v15 for update;
 end if;
 r:=mgk_private.mgk_validar(ev.id,p_codigo,p_accion);
 select count(*) filter(where anulada is not true),count(*) filter(where utilizada is true and anulada is not true)
 into total,dentro from public.entradas where evento_id=ev.id and (t.grupo_v15 is null or grupo_v15=t.grupo_v15);
 return r||jsonb_build_object('local_nombre',(select nombre from mgk_private.locales where id=ev.local_id),'evento_id',ev.id,'evento',ev.nombre,'reserva',coalesce(g.nombre,ev.nombre),'total_reserva',total,'accesos_reserva',dentro,'faltan_reserva',greatest(0,total-dentro));
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.mgk_puerta_reservas()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lid uuid;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.fecha,x.reserva) from (
 select coalesce(g.id,e.id) as id,e.id as evento_id,e.nombre as evento,coalesce(g.nombre,e.nombre) as reserva,e.fecha,
 count(*) filter(where t.anulada is not true) as total,
 count(*) filter(where t.utilizada is true and t.anulada is not true) as accesos,
 case when g.id is not null then g.total-g.abonado else coalesce(sum(t.precio) filter(where t.anulada is not true and t.pagada is not true),0) end as pendiente
 from public.eventos e join public.entradas t on t.evento_id=e.id
 left join mgk_private.grupos_v15 g on g.id=t.grupo_v15
 where e.local_id=lid and e.activo is true and g.cancelada_en is null
 group by e.id,e.nombre,e.fecha,g.id,g.nombre,g.total,g.abonado
 having count(*) filter(where t.anulada is not true)>0
 ) x),'[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.mgk_eventos_puerta()
 RETURNS TABLE(id uuid, nombre text, fecha timestamp with time zone, fecha_fin timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lid uuid;
begin
 if mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 return query select e.id,e.nombre,e.fecha,e.fecha_fin from public.eventos e where e.local_id=lid and e.activo is true order by e.fecha desc;
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.v15_aforo(p_evento uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ev public.eventos; emitidas int; accesos int;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 select * into ev from public.eventos where id=p_evento and local_id=mgk_private.local_exigir();
 if not found or ev.activo is not true then raise exception 'Evento no activo'; end if;
 select count(*),count(*) filter(where utilizada is true) into emitidas,accesos from public.entradas where evento_id=p_evento and anulada is not true;
 return jsonb_build_object('aforo',ev.aforo,'emitidas',emitidas,'accesos',accesos);
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.mgk_emitir(p_evento uuid, p_cliente text, p_telefono text, p_precio numeric, p_consumiciones integer, p_ropero boolean, p_pagada boolean, p_solicitud uuid)
 RETURNS entradas
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ev public.eventos; t public.entradas; n integer;
begin
 if mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 if p_solicitud is null or p_cliente is null or length(trim(p_cliente)) not between 1 and 160
 or length(coalesce(p_telefono,''))>30 or p_precio is null or p_precio<0 or p_precio>99999999.99 or p_consumiciones is null or p_consumiciones not between 0 and 99
 or p_ropero is null or p_pagada is null then raise exception 'Datos inválidos'; end if;
 select * into ev from public.eventos where id=p_evento and local_id=mgk_private.local_exigir() for update;
 if not found then raise exception 'Evento inexistente'; end if;
 select * into t from public.entradas where mgk_solicitud=p_solicitud;
 if found then
  if t.evento_id<>p_evento then raise exception 'Solicitud de otro evento'; end if;
  return t;
 end if;
 if ev.activo is not true or (ev.fecha_fin is not null and ev.fecha_fin<=now()) then raise exception 'Evento cerrado'; end if;
 select count(*) into n from public.entradas where evento_id=p_evento and anulada is not true;
 if n>=ev.aforo then raise exception 'Aforo agotado'; end if;
 insert into public.entradas(id,evento_id,codigo,cliente,telefono,precio,consumiciones,ropero,pagada,utilizada,anulada,creada,mgk_solicitud)
 values(gen_random_uuid(),p_evento,gen_random_uuid(),trim(p_cliente),nullif(trim(p_telefono),''),p_precio,p_consumiciones,p_ropero,p_pagada,false,false,now(),p_solicitud)
 returning * into t;
 return t;
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.mgk_gestionar(p_id uuid, p_accion text)
 RETURNS entradas
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.entradas;
begin
 if mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 select t1.* into t from public.entradas t1 join public.eventos e on e.id=t1.evento_id where t1.id=p_id and e.local_id=mgk_private.local_exigir() for update of t1;
 if not found or t.anulada is true or t.utilizada is true then raise exception 'Entrada no modificable'; end if;
 if p_accion='pagar' then update public.entradas set pagada=true where id=p_id returning * into t;
 elsif p_accion='anular' then update public.entradas set anulada=true where id=p_id returning * into t;
 elsif p_accion='reemitir' then update public.entradas set codigo=gen_random_uuid() where id=p_id returning * into t;
 else raise exception 'Acción inválida'; end if;
 return t;
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.rosa_prueba_enlace()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or public.es_admin() is not true then raise exception 'Solo administración'; end if;
 return (select l.token from mgk_private.rosa_prueba_enlaces l join public.eventos e on e.id=l.evento_id where e.local_id=mgk_private.local_exigir() and l.entrada_id is null and e.nombre='ROSA — PRUEBA V12' and e.activo is false);
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.ropero_operar(p_accion text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lid uuid; r mgk_private.ropero_real; num int; clase text; req uuid; cod uuid;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 perform pg_advisory_xact_lock(hashtextextended(lid::text,190));
 if p_accion='listar' then
  return coalesce((select jsonb_agg(jsonb_build_object('percha',percha,'tipo',tipo,'creada',creada) order by percha) from mgk_private.ropero_real where local_id=lid and entregada is null),'[]'::jsonb);
 elsif p_accion='liberar' then
 if jsonb_typeof(p_datos->'perchas') is distinct from 'array' or jsonb_array_length(p_datos->'perchas') not between 1 and 200 then raise exception 'Selección inválida'; end if;
 with elegidas as (select distinct (x->>'percha')::int as percha,(x->>'creada')::timestamptz as creada from jsonb_array_elements(p_datos->'perchas') x), liberadas as (update mgk_private.ropero_real t set entregada=now(),entregada_por=auth.uid() from elegidas e where t.local_id=lid and t.percha=e.percha and t.creada=e.creada and t.entregada is null returning t.percha) select count(*) into num from liberadas;
 if num<>jsonb_array_length(p_datos->'perchas') then raise exception 'La selección cambió. Actualiza las perchas'; end if;
 return jsonb_build_object('liberadas',num);
 elsif p_accion='guardar' then
  num:=(p_datos->>'percha')::int; clase:=p_datos->>'tipo'; req:=(p_datos->>'solicitud')::uuid;
  if num is null or num not between 1 and 200 or clase is null or clase not in ('Abrigo','Cazadora','Bolso','Otro') or req is null then raise exception 'Datos inválidos'; end if;
  select * into r from mgk_private.ropero_real where local_id=lid and solicitud=req;
  if found then
   if r.guardada_por<>auth.uid() or r.percha<>num or r.tipo<>clase then raise exception 'Solicitud incompatible'; end if;
  else
   insert into mgk_private.ropero_real(solicitud,percha,tipo,guardada_por,local_id) values(req,num,clase,auth.uid(),lid) on conflict do nothing returning * into r;
   if not found then
    select * into r from mgk_private.ropero_real where local_id=lid and solicitud=req and guardada_por=auth.uid() and percha=num and tipo=clase;
    if not found then raise exception 'Percha ocupada o solicitud incompatible'; end if;
   end if;
  end if;
 elsif p_accion in ('consultar','entregar') then
  cod:=(p_datos->>'codigo')::uuid;
  select * into r from mgk_private.ropero_real where local_id=lid and codigo=cod for update;
  if not found then raise exception 'Resguardo desconocido'; end if;
  if p_accion='entregar' then
   if r.entregada is not null then raise exception 'Esta prenda ya fue entregada'; end if;
   update mgk_private.ropero_real set entregada=now(),entregada_por=auth.uid() where local_id=lid and codigo=cod returning * into r;
  end if;
 else raise exception 'Acción inválida'; end if;
 return jsonb_build_object('local_nombre',(select nombre from mgk_private.locales where id=lid),'codigo',r.codigo,'percha',r.percha,'tipo',r.tipo,'creada',r.creada,'entregada',r.entregada is not null);
end $function$;

CREATE OR REPLACE FUNCTION mgk_private.ropero_resguardo(p_codigo uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select jsonb_build_object('local_nombre',(select nombre from mgk_private.locales where id=local_id),'percha',percha,'tipo',tipo,'creada',creada,'entregada',entregada is not null) from mgk_private.ropero_real where codigo=p_codigo $function$;

CREATE OR REPLACE FUNCTION mgk_private.ropero_vaciar(p_prev text, p_confirmacion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lid uuid; total bigint; ocupadas bigint; prev text; lote uuid;
begin
 if auth.uid() is null or mgk_private.mgk_rol() is distinct from 'admin' then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 perform pg_advisory_xact_lock(hashtextextended(lid::text,190));
 if p_confirmacion is not null then
  if p_confirmacion <> 'VACIAR' or p_prev is null then raise exception 'Escribe VACIAR para confirmar'; end if;
  -- The per-venue advisory lock serializes wardrobe writes and the reset.
 end if;
 select count(*), count(*) filter(where r.entregada is null),
   md5(coalesce(string_agg(r.codigo::text||':'||(r.entregada is null)::text, ',' order by r.codigo),''))
 into total,ocupadas,prev from mgk_private.ropero_real r where r.local_id=lid;
 if p_confirmacion is null then return jsonb_build_object('total',total,'ocupadas',ocupadas,'prev',prev); end if;
 if p_prev is distinct from prev then raise exception 'El ropero cambió. Vuelve a revisar la lista antes de continuar.'; end if;
 lote:=gen_random_uuid();
 with retiradas as (delete from mgk_private.ropero_real where local_id=lid returning *)
 insert into mgk_private.ropero_archivo(codigo,lote,archivada_por,registro,local_id)
 select r.codigo,lote,auth.uid(),to_jsonb(r),lid from retiradas r;
 return jsonb_build_object('archivadas',total);
end
$function$;

-- The DDL trigger is not an application RPC.
revoke all on function public.rls_auto_enable() from public,anon,authenticated;
