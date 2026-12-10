-- V20: verified owners can register a separate business without staff privileges
-- carrying over. Access codes are login identifiers and always require a password.
alter table mgk_private.locales add column tema text not null default 'noche'
 check(tema in ('noche','elegante','neon'));

create table mgk_private.negocio_accesos (
 usuario uuid primary key references auth.users(id) on delete cascade,
 codigo text not null unique check(codigo ~ '^MGK-([A-F0-9]{4}-){3}[A-F0-9]{4}$'),
 creado timestamptz not null default now()
);
create unique index negocio_acceso_normalizado on mgk_private.negocio_accesos((replace(codigo,'-','')));
create table mgk_private.negocio_login_intentos (
 origen text primary key,
 inicio timestamptz not null default now(),
 intentos integer not null default 0
);
create table mgk_private.negocio_cuenta_intentos (
 usuario uuid primary key references auth.users(id) on delete cascade,
 inicio timestamptz not null default now(),
 intentos integer not null default 0
);
alter table mgk_private.negocio_accesos enable row level security;
alter table mgk_private.negocio_login_intentos enable row level security;
alter table mgk_private.negocio_cuenta_intentos enable row level security;
revoke all on mgk_private.negocio_accesos,mgk_private.negocio_login_intentos,mgk_private.negocio_cuenta_intentos from public,anon,authenticated;

create function mgk_private.negocio_asegurar_codigo(p_usuario uuid) returns text
language plpgsql security definer set search_path='' as $f$
declare cod text; aleatorio text; i integer;
begin
 select codigo into cod from mgk_private.negocio_accesos where usuario=p_usuario;
 if cod is not null then return cod; end if;
 for i in 1..10 loop
  aleatorio:=upper(encode(extensions.gen_random_bytes(8),'hex'));
  cod:='MGK-'||substr(aleatorio,1,4)||'-'||substr(aleatorio,5,4)||'-'||substr(aleatorio,9,4)||'-'||substr(aleatorio,13,4);
  insert into mgk_private.negocio_accesos(usuario,codigo) values(p_usuario,cod) on conflict do nothing returning codigo into cod;
  if cod is not null then return cod; end if;
  select codigo into cod from mgk_private.negocio_accesos where usuario=p_usuario;
  if cod is not null then return cod; end if;
 end loop;
 raise exception 'No se pudo generar el código de acceso. Vuelve a intentarlo.';
end $f$;
revoke all on function mgk_private.negocio_asegurar_codigo(uuid) from public,anon,authenticated,service_role;

-- Existing owners keep their original business, records and design.
do $codes$
declare u record;
begin
 for u in select e.id from public.empleados e join auth.users a on a.id=e.id where e.rol='administrador' and e.activo is true loop
  perform mgk_private.negocio_asegurar_codigo(u.id);
 end loop;
end $codes$;

create function mgk_private.negocio_estado() returns jsonb
language plpgsql stable security definer set search_path='' as $f$
declare usr jsonb; emp public.empleados; es_personal boolean; confirmado boolean; lid uuid; registrado boolean;
begin
 if auth.uid() is null then raise exception 'Inicia sesión'; end if;
 select to_jsonb(u) into usr from auth.users u where u.id=auth.uid();
 if usr is null or (nullif(usr->>'banned_until','')::timestamptz>now()) then raise exception 'Cuenta no disponible'; end if;
 select * into emp from public.empleados where id=auth.uid();
 es_personal:=exists(select 1 from public.mgk_equipos where id=auth.uid())
  or coalesce(usr->'raw_app_meta_data','{}'::jsonb) ?| array['mgk_puesto','mgk_responsable','mgk_local'];
 confirmado:=nullif(usr->>'email','') is not null and nullif(usr->>'email_confirmed_at','') is not null
  and coalesce((usr->>'is_anonymous')::boolean,false) is false;
 registrado:=emp.rol='administrador' and emp.activo is true and not es_personal;
 if registrado then lid:=mgk_private.local_contexto(); end if;
 return jsonb_build_object(
  'registrado',coalesce(registrado,false),
  'puede_registrar',emp.id is null and not es_personal and confirmado,
  'requiere_confirmacion',emp.id is null and not es_personal and not confirmado,
  'actual',(select jsonb_build_object('id',id,'nombre',nombre,'tema',tema) from mgk_private.locales where id=lid),
  'codigo_acceso',case when registrado then (select codigo from mgk_private.negocio_accesos where usuario=auth.uid()) else null end
 );
end $f$;
revoke all on function mgk_private.negocio_estado() from public,anon,authenticated,service_role;

create function mgk_private.negocio_operar(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare estado jsonb; usr jsonb; emp public.empleados; lid uuid; req uuid; nom text; diseno text; sid text; anterior mgk_private.locales;
begin
 if auth.uid() is null then raise exception 'Inicia sesión'; end if;
 estado:=mgk_private.negocio_estado();
 if p_accion='ver' then return estado; end if;
 if p_accion not in ('crear','actualizar') or p_accion is null then raise exception 'Acción inválida'; end if;
 nom:=trim(p_datos->>'nombre'); diseno:=coalesce(p_datos->>'tema','noche');
 if nom is null or length(nom) not between 1 and 80 or nom ~ '[[:cntrl:]]' then raise exception 'Escribe un nombre de negocio de 1 a 80 caracteres'; end if;
 if diseno not in ('noche','elegante','neon') then raise exception 'Elige un diseño disponible'; end if;
 if p_accion='crear' then
  req:=(p_datos->>'solicitud')::uuid;
  if req is null then raise exception 'Solicitud de registro necesaria'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,200));
  select to_jsonb(u) into usr from auth.users u where u.id=auth.uid();
  if nullif(usr->>'email_confirmed_at','') is null or nullif(usr->>'email','') is null
   or coalesce((usr->>'is_anonymous')::boolean,false) then raise exception 'Confirma tu correo antes de crear el negocio'; end if;
  if exists(select 1 from public.mgk_equipos where id=auth.uid())
   or coalesce(usr->'raw_app_meta_data','{}'::jsonb) ?| array['mgk_puesto','mgk_responsable','mgk_local'] then raise exception 'Esta cuenta es de personal y no puede crear un negocio'; end if;
  select * into emp from public.empleados where id=auth.uid();
  if emp.id is not null then
   select * into anterior from mgk_private.locales where solicitud=req and creado_por=auth.uid();
   if emp.rol='administrador' and emp.activo is true and anterior.id is not null and anterior.nombre=nom and anterior.tema=diseno
    and exists(select 1 from mgk_private.local_miembros where usuario=auth.uid() and local_id=anterior.id) then
    return mgk_private.negocio_estado();
   end if;
   raise exception 'Esta cuenta ya está configurada. Abre tu negocio o consulta al responsable.';
  end if;
  if exists(select 1 from mgk_private.locales where solicitud=req) then raise exception 'Solicitud incompatible'; end if;
  insert into mgk_private.locales(nombre,tema,creado_por,solicitud) values(nom,diseno,auth.uid(),req) returning id into lid;
  insert into public.empleados(id,nombre,rol,activo,local_id) values(auth.uid(),nom,'administrador',true,lid);
  insert into mgk_private.local_miembros(usuario,local_id) values(auth.uid(),lid);
  sid:=coalesce(nullif(auth.jwt()->>'session_id',''),'legacy');
  insert into mgk_private.local_sesiones(usuario,sesion,local_id) values(auth.uid(),sid,lid);
  perform mgk_private.negocio_asegurar_codigo(auth.uid());
 else
  if mgk_private.mgk_rol()<>'admin' or not coalesce((estado->>'registrado')::boolean,false) then raise exception 'Solo el jefe puede modificar el negocio'; end if;
  lid:=mgk_private.local_exigir();
  if p_datos->>'local' is not null and p_datos->>'local' is distinct from lid::text then raise exception 'Local no autorizado'; end if;
  if exists(select 1 from mgk_private.locales l join mgk_private.local_miembros m on m.local_id=l.id where m.usuario=auth.uid() and l.id<>lid and lower(l.nombre)=lower(nom)) then raise exception 'Ya tienes un local con ese nombre'; end if;
  update mgk_private.locales set nombre=nom,tema=diseno where id=lid;
 end if;
 return mgk_private.negocio_estado();
end $f$;
create function public.mgk_negocio(p_accion text default 'ver',p_datos jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select mgk_private.negocio_operar(p_accion,p_datos)$$;
revoke all on function mgk_private.negocio_operar(text,jsonb),public.mgk_negocio(text,jsonb) from public,anon,authenticated;
grant execute on function mgk_private.negocio_operar(text,jsonb),public.mgk_negocio(text,jsonb) to authenticated;

-- Service-only login lookup: the edge authenticates the password with Supabase Auth.
-- Lookup does not grant a role, create a session or make the code a bearer secret.
create function mgk_private.negocio_resolver_codigo(p_codigo text,p_origen text)
returns table(usuario uuid,correo text) language plpgsql security definer set search_path='' as $f$
declare origen_key text; cantidad integer; normalizado text; cuenta uuid; email_cuenta text;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'Sin permiso'; end if;
 origen_key:=case when p_origen ~ '^[0-9a-f]{64}$' then p_origen else 'legacy' end;
 perform pg_advisory_xact_lock(hashtextextended(origen_key,201));
 delete from mgk_private.negocio_login_intentos where inicio<now()-interval '10 minutes';
 insert into mgk_private.negocio_login_intentos(origen,intentos) values(origen_key,1)
 on conflict(origen) do update set
  intentos=case when mgk_private.negocio_login_intentos.inicio<now()-interval '2 minutes' then 1 else mgk_private.negocio_login_intentos.intentos+1 end,
  inicio=case when mgk_private.negocio_login_intentos.inicio<now()-interval '2 minutes' then now() else mgk_private.negocio_login_intentos.inicio end
 returning intentos into cantidad;
 if cantidad>5 then return; end if;
 normalizado:=regexp_replace(upper(coalesce(p_codigo,'')),'[[:space:]-]','','g');
 if normalizado !~ '^MGK[A-F0-9]{16}$' then return; end if;
 select a.usuario,u.email::text into cuenta,email_cuenta from mgk_private.negocio_accesos a
 join public.empleados e on e.id=a.usuario
 join auth.users u on u.id=a.usuario
 where replace(a.codigo,'-','')=normalizado and e.rol='administrador' and e.activo is true
 and u.email_confirmed_at is not null and coalesce((to_jsonb(u)->>'is_anonymous')::boolean,false) is false
 and (nullif(to_jsonb(u)->>'banned_until','')::timestamptz is null or nullif(to_jsonb(u)->>'banned_until','')::timestamptz<=now())
 and not (coalesce(to_jsonb(u)->'raw_app_meta_data','{}'::jsonb) ?| array['mgk_puesto','mgk_responsable','mgk_local'])
 and not exists(select 1 from public.mgk_equipos where id=u.id)
 and exists(select 1 from mgk_private.local_miembros m where m.usuario=e.id and m.local_id=e.local_id);
 if cuenta is null then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(cuenta::text,202));
 delete from mgk_private.negocio_cuenta_intentos where inicio<now()-interval '10 minutes';
 insert into mgk_private.negocio_cuenta_intentos(usuario,intentos) values(cuenta,1)
 on conflict on constraint negocio_cuenta_intentos_pkey do update set
  intentos=case when mgk_private.negocio_cuenta_intentos.inicio<now()-interval '2 minutes' then 1 else mgk_private.negocio_cuenta_intentos.intentos+1 end,
  inicio=case when mgk_private.negocio_cuenta_intentos.inicio<now()-interval '2 minutes' then now() else mgk_private.negocio_cuenta_intentos.inicio end
 returning intentos into cantidad;
 if cantidad>5 then return; end if;
 return query select cuenta,email_cuenta;
end $f$;
create function mgk_private.negocio_acceso_resultado(p_origen text,p_exito boolean,p_usuario uuid) returns boolean
language plpgsql security definer set search_path='' as $f$
declare origen_key text;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise exception 'Sin permiso'; end if;
 origen_key:=case when p_origen ~ '^[0-9a-f]{64}$' then p_origen else 'legacy' end;
 if p_exito is true then
  perform pg_advisory_xact_lock(hashtextextended(origen_key,201));
  delete from mgk_private.negocio_login_intentos where origen=origen_key;
  if p_usuario is not null then
   perform pg_advisory_xact_lock(hashtextextended(p_usuario::text,202));
   delete from mgk_private.negocio_cuenta_intentos where usuario=p_usuario;
  end if;
 end if;
 return true;
end $f$;
create function public.mgk_negocio_resolver_codigo(p_codigo text,p_origen text) returns table(usuario uuid,correo text)
language sql security invoker set search_path='' as $$select * from mgk_private.negocio_resolver_codigo(p_codigo,p_origen)$$;
create function public.mgk_negocio_acceso_resultado(p_origen text,p_exito boolean,p_usuario uuid default null) returns boolean
language sql security invoker set search_path='' as $$select mgk_private.negocio_acceso_resultado(p_origen,p_exito,p_usuario)$$;
revoke all on function mgk_private.negocio_resolver_codigo(text,text),public.mgk_negocio_resolver_codigo(text,text),mgk_private.negocio_acceso_resultado(text,boolean,uuid),public.mgk_negocio_acceso_resultado(text,boolean,uuid) from public,anon,authenticated;
grant execute on function mgk_private.negocio_resolver_codigo(text,text),public.mgk_negocio_resolver_codigo(text,text),mgk_private.negocio_acceso_resultado(text,boolean,uuid),public.mgk_negocio_acceso_resultado(text,boolean,uuid) to service_role;


-- Venue name and design are safe public branding; financial fields remain private.

create or replace function mgk_private.locales_operar(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare lid uuid; req uuid; nom text; diseno text; sid text; creado uuid; es_jefe boolean; items jsonb;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 es_jefe:=mgk_private.mgk_rol()='admin';
 lid:=mgk_private.local_contexto();
 if lid is null then raise exception 'Sin local autorizado'; end if;
 sid:=coalesce(nullif(auth.jwt()->>'session_id',''),'legacy');
 if p_accion='crear' then
  if not es_jefe then raise exception 'Solo el jefe'; end if;
  nom:=trim(p_datos->>'nombre'); req:=(p_datos->>'solicitud')::uuid; diseno:=coalesce(p_datos->>'tema','noche');
  if nom is null or length(nom) not between 1 and 80 or nom ~ '[[:cntrl:]]' or req is null then raise exception 'Indica el nombre del local'; end if;
  if diseno not in ('noche','elegante','neon') then raise exception 'Elige un diseño disponible'; end if;
  perform pg_advisory_xact_lock(hashtextextended(req::text,188));
  select id into creado from mgk_private.locales where solicitud=req and creado_por=auth.uid() and nombre=nom;
  if creado is null then
   if exists(select 1 from mgk_private.locales l join mgk_private.local_miembros m on m.local_id=l.id where m.usuario=auth.uid() and lower(l.nombre)=lower(nom)) then raise exception 'Ya tienes un local con ese nombre'; end if;
   insert into mgk_private.locales(nombre,creado_por,solicitud,tema) values(nom,auth.uid(),req,diseno) returning id into creado;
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
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'nombre',l.nombre,'tema',l.tema) order by l.creado,l.id),'[]'::jsonb) into items
  from mgk_private.locales l join mgk_private.local_miembros m on m.local_id=l.id where m.usuario=auth.uid();
 else select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'tema',tema)) into items from mgk_private.locales where id=lid; end if;
 return jsonb_build_object('actual',(select jsonb_build_object('id',id,'nombre',nombre,'tema',tema) from mgk_private.locales where id=lid),'locales',items,'puede_crear',es_jefe);
end $f$;

CREATE OR REPLACE FUNCTION mgk_private.v15_detalle(g uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',x.id,'token',x.token,'nombre',x.nombre,'total',x.total,'abonado',x.abonado,'pendiente',x.total-x.abonado,
 'evento',jsonb_build_object('id',e.id,'nombre',e.nombre,'fecha',e.fecha,'activo',e.activo,'local_nombre',(select nombre from mgk_private.locales where id=e.local_id),'local_tema',(select tema from mgk_private.locales where id=e.local_id)),
 'entradas',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'responsable',t.responsable_v16,'cliente',t.cliente,'precio',t.precio,'pagada',x.abonado=x.total,'consumiciones',t.consumiciones,'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),'ropero',t.ropero,'invitacion',t.invitacion_v15,'invitado',t.invitado_v15,'telefono',t.telefono_v15,'envio',t.estado_envio_v15,'utilizada',t.utilizada,'anulada',t.anulada) order by t.cliente) from public.entradas t where t.grupo_v15=x.id),'[]'::jsonb))
 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=g
$function$;

CREATE OR REPLACE FUNCTION mgk_private.v15_ticket(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('codigo',t.codigo,'responsable',t.responsable_v16,'cliente',coalesce(t.invitado_v15,t.cliente),'consumiciones',t.consumiciones,'tipo_consumo',coalesce(t.tipo_consumo_v16,case when t.consumiciones=3 then 'copas' else 'bebidas' end),'ropero',t.ropero,'utilizada',t.utilizada,'evento',jsonb_build_object('nombre',e.nombre,'fecha',e.fecha,'local_nombre',(select nombre from mgk_private.locales where id=e.local_id),'local_tema',(select tema from mgk_private.locales where id=e.local_id)))
 from public.entradas t join mgk_private.grupos_v15 g on g.id=t.grupo_v15 join public.eventos e on e.id=t.evento_id
 where t.invitacion_v15=p_token and t.anulada is not true and e.activo is true and g.cancelada_en is null
$function$;

CREATE OR REPLACE FUNCTION mgk_private.ropero_resguardo(p_codigo uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select jsonb_build_object('local_nombre',(select nombre from mgk_private.locales where id=local_id),'local_tema',(select tema from mgk_private.locales where id=local_id),'percha',percha,'tipo',tipo,'creada',creada,'entregada',entregada is not null) from mgk_private.ropero_real where codigo=p_codigo $function$;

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
 return jsonb_build_object('local_nombre',(select nombre from mgk_private.locales where id=lid),'local_tema',(select tema from mgk_private.locales where id=lid),'codigo',r.codigo,'percha',r.percha,'tipo',r.tipo,'creada',r.creada,'entregada',r.entregada is not null);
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
 return r||jsonb_build_object('local_nombre',(select nombre from mgk_private.locales where id=ev.local_id),'local_tema',(select tema from mgk_private.locales where id=ev.local_id),'evento_id',ev.id,'evento',ev.nombre,'reserva',coalesce(g.nombre,ev.nombre),'total_reserva',total,'accesos_reserva',dentro,'faltan_reserva',greatest(0,total-dentro));
end $function$;
