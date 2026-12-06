
create table mgk_private.grupos_v15 (
 id uuid primary key default gen_random_uuid(), evento_id uuid not null references public.eventos(id),
 nombre text not null, total numeric(12,2) not null check(total>=0),
 abonado numeric(12,2) not null check(abonado>=0 and abonado<=total),
 solicitud uuid not null unique, token uuid not null unique default gen_random_uuid(),
 creado timestamptz not null default now(), creado_por uuid not null
);
alter table mgk_private.grupos_v15 enable row level security;
create table mgk_private.pagos_v15 (
 solicitud uuid primary key, grupo_id uuid not null references mgk_private.grupos_v15(id),
 importe numeric(12,2) not null check(importe>0), metodo text not null,
 registrado_por uuid not null, fecha timestamptz not null default now()
);
alter table mgk_private.pagos_v15 enable row level security;
alter table public.entradas add column grupo_v15 uuid references mgk_private.grupos_v15(id),
 add column invitacion_v15 uuid unique, add column invitado_v15 text,
 add column telefono_v15 text, add column estado_envio_v15 text not null default 'pendiente' check(estado_envio_v15 in ('pendiente','preparado','confirmado'));
create index entradas_grupo_v15_idx on public.entradas(grupo_v15);
create unique index entradas_grupo_invitado_v15_idx on public.entradas(grupo_v15,telefono_v15) where telefono_v15 is not null;
revoke all on mgk_private.grupos_v15,mgk_private.pagos_v15 from public,anon,authenticated;

create function mgk_private.v15_detalle(g uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',x.id,'token',x.token,'nombre',x.nombre,'total',x.total,'abonado',x.abonado,'pendiente',x.total-x.abonado,
 'evento',jsonb_build_object('id',e.id,'nombre',e.nombre,'fecha',e.fecha,'activo',e.activo),
 'entradas',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'cliente',t.cliente,'precio',t.precio,'pagada',x.abonado=x.total,'consumiciones',t.consumiciones,'ropero',t.ropero,'invitacion',t.invitacion_v15,'invitado',t.invitado_v15,'telefono',t.telefono_v15,'envio',t.estado_envio_v15,'utilizada',t.utilizada,'anulada',t.anulada) order by t.cliente) from public.entradas t where t.grupo_v15=x.id),'[]'::jsonb))
 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.id=g
$$;
revoke all on function mgk_private.v15_detalle(uuid) from public,anon,authenticated;

create function mgk_private.v15_admin(p_accion text,p_datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare g mgk_private.grupos_v15; ev public.eventos; gid uuid; eid uuid; req uuid; a int; b int; pa numeric; pb numeric; ant numeric; suma numeric; n int; i int; nom text; rop boolean; metodo text;
begin
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 if p_accion='listar' then
  return coalesce((select jsonb_agg(mgk_private.v15_detalle(x.id) order by x.creado desc) from mgk_private.grupos_v15 x where x.evento_id=(p_datos->>'evento')::uuid),'[]'::jsonb);
 elsif p_accion='crear' then
  eid:=(p_datos->>'evento')::uuid; req:=(p_datos->>'solicitud')::uuid; a:=(p_datos->>'copas')::int; b:=(p_datos->>'bebidas')::int;
  pa:=(p_datos->>'precio_copas')::numeric; pb:=(p_datos->>'precio_bebidas')::numeric; ant:=(p_datos->>'anticipo')::numeric;
  nom:=trim(p_datos->>'nombre'); rop:=(p_datos->>'ropero')::boolean;
  if req is null or a is null or b is null or a<0 or b<0 or a+b not between 1 and 100 or pa is null or pb is null or pa<0 or pb<0 or pa>10000 or pb>10000 or pa<>round(pa,2) or pb<>round(pb,2) or ant is null or ant<0 or ant<>round(ant,2) or nom is null or length(nom) not between 1 and 120 or rop is null then raise exception 'Datos de reserva inválidos'; end if;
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
   insert into public.entradas(evento_id,cliente,precio,consumiciones,ropero,pagada,utilizada,anulada,grupo_v15,invitacion_v15)
   values(eid,nom||' · '||lpad(i::text,3,'0'),case when i<=a then pa else pb end,case when i<=a then 3 else 2 end,rop,ant=suma,false,false,g.id,gen_random_uuid());
  end loop;
  return mgk_private.v15_detalle(g.id);
 elsif p_accion='pagar' then
  gid:=(p_datos->>'grupo')::uuid; req:=(p_datos->>'solicitud')::uuid; ant:=(p_datos->>'importe')::numeric; metodo:=p_datos->>'metodo';
  if req is null or ant is null or ant<=0 or ant<>round(ant,2) or metodo is null or metodo not in ('efectivo','tarjeta','transferencia','otro') then raise exception 'Pago inválido'; end if;
  select evento_id into eid from mgk_private.grupos_v15 where id=gid;
  perform 1 from public.eventos where id=eid and activo is true for share;
  if not found then raise exception 'Evento inactivo o reserva inexistente'; end if;
  select * into g from mgk_private.grupos_v15 where id=gid for update;
  if not found then raise exception 'Reserva inexistente'; end if;
  if exists(select 1 from mgk_private.pagos_v15 where solicitud=req and grupo_id=gid) then return mgk_private.v15_detalle(gid); end if;
  if not exists(select 1 from public.eventos where id=g.evento_id and activo is true) then raise exception 'Evento inactivo'; end if;
  if ant>g.total-g.abonado then raise exception 'El importe supera el saldo pendiente'; end if;
  insert into mgk_private.pagos_v15 values(req,gid,ant,metodo,auth.uid(),now());
  update mgk_private.grupos_v15 set abonado=abonado+ant where id=gid returning * into g;
  update public.entradas set pagada=(g.abonado=g.total) where grupo_v15=gid;
  return mgk_private.v15_detalle(gid);
 else raise exception 'Acción inválida'; end if;
end $$;

create function mgk_private.v15_reparto(p_token uuid,p_accion text,p_datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare g mgk_private.grupos_v15; t public.entradas; nom text; tel text;
begin
 select x.* into g from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.token=p_token and e.activo is true and (e.fecha_fin is null or e.fecha_fin>now()) for update of x;
 if not found then raise exception 'Enlace no válido o evento cerrado'; end if;
 if p_accion='ver' then return mgk_private.v15_detalle(g.id) - 'total' - 'abonado' - 'pendiente' - 'token'; end if;
 select * into t from public.entradas where grupo_v15=g.id and id=(p_datos->>'entrada')::uuid for update;
 if not found or t.anulada is true or t.utilizada is true then raise exception 'Entrada no modificable'; end if;
 if p_accion='asignar' then
  nom:=trim(p_datos->>'nombre'); tel:=p_datos->>'telefono';
  if nom is null or length(nom) not between 1 and 120 or tel is null or tel !~ '^[0-9]{8,15}$' then raise exception 'Datos del invitado inválidos'; end if;
  if t.estado_envio_v15='confirmado' then raise exception 'Entrada ya enviada. Usa reenviar al mismo invitado.'; end if;
  if exists(select 1 from public.entradas where grupo_v15=g.id and id<>t.id and telefono_v15=tel) then raise exception 'Este teléfono ya tiene una entrada asignada'; end if;
  update public.entradas set invitado_v15=nom,telefono_v15=tel,estado_envio_v15='preparado' where id=t.id;
 elsif p_accion='confirmar' then
  if t.estado_envio_v15 not in ('preparado','confirmado') then raise exception 'Primero prepara el envío'; end if;
  update public.entradas set estado_envio_v15='confirmado',enviada=true,fecha_envio=coalesce(fecha_envio,now()) where id=t.id;
 else raise exception 'Acción inválida'; end if;
 return mgk_private.v15_detalle(g.id) - 'total' - 'abonado' - 'pendiente' - 'token';
end $$;

create function mgk_private.v15_ticket(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('codigo',t.codigo,'cliente',coalesce(t.invitado_v15,t.cliente),'precio',t.precio,'pagada',g.abonado=g.total,'consumiciones',t.consumiciones,'ropero',t.ropero,'utilizada',t.utilizada,'evento',jsonb_build_object('nombre',e.nombre,'fecha',e.fecha))
 from public.entradas t join mgk_private.grupos_v15 g on g.id=t.grupo_v15 join public.eventos e on e.id=t.evento_id
 where t.invitacion_v15=p_token and t.anulada is not true and e.activo is true and (e.fecha_fin is null or e.fecha_fin>now())
$$;

create function public.mgk_v15_admin(p_accion text,p_datos jsonb) returns jsonb language sql set search_path='' as $$ select mgk_private.v15_admin(p_accion,p_datos) $$;
create function public.mgk_v15_reparto(p_token uuid,p_accion text,p_datos jsonb) returns jsonb language sql set search_path='' as $$ select mgk_private.v15_reparto(p_token,p_accion,p_datos) $$;
create function public.mgk_v15_ticket(p_token uuid) returns jsonb language sql stable set search_path='' as $$ select mgk_private.v15_ticket(p_token) $$;
revoke all on function public.mgk_v15_admin(text,jsonb),mgk_private.v15_admin(text,jsonb) from public,anon,authenticated;
grant execute on function public.mgk_v15_admin(text,jsonb),mgk_private.v15_admin(text,jsonb) to authenticated;
revoke all on function public.mgk_v15_reparto(uuid,text,jsonb),mgk_private.v15_reparto(uuid,text,jsonb),public.mgk_v15_ticket(uuid),mgk_private.v15_ticket(uuid) from public,anon,authenticated;
grant usage on schema mgk_private to anon;
grant execute on function public.mgk_v15_reparto(uuid,text,jsonb),mgk_private.v15_reparto(uuid,text,jsonb),public.mgk_v15_ticket(uuid),mgk_private.v15_ticket(uuid) to anon,authenticated;

CREATE OR REPLACE FUNCTION mgk_private.mgk_validar(p_evento uuid, p_codigo uuid, p_accion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.entradas; ev public.eventos; estado text; g mgk_private.grupos_v15;
begin
 if mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 if p_accion not in ('entrada','consumicion','ropero') or p_accion is null then raise exception 'Acción inválida'; end if;
 select * into ev from public.eventos where id=p_evento for share;
 select * into t from public.entradas where codigo=p_codigo and evento_id=p_evento;
 if found and t.grupo_v15 is not null then select * into g from mgk_private.grupos_v15 where id=t.grupo_v15 for share; end if;
 select * into t from public.entradas where codigo=p_codigo and evento_id=p_evento for update;
 if not found then return jsonb_build_object('estado','NO_EXISTE'); end if;
 select * into ev from public.eventos where id=p_evento;
 if t.anulada is true then estado:='ANULADA';
 elsif ev.activo is not true then estado:='FUERA_HORARIO';
 elsif t.grupo_v15 is not null and (g.id is null or g.abonado<g.total) then estado:='PENDIENTE_PAGO';
 elsif t.pagada is not true then estado:='PENDIENTE_PAGO';
 elsif ev.activo is not true or now()<ev.fecha or (ev.fecha_fin is not null and now()>=ev.fecha_fin) then estado:='FUERA_HORARIO';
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
 return jsonb_build_object('estado',estado,'cliente',coalesce(t.invitado_v15,t.cliente),'grupo',g.nombre,'pendiente',case when g.id is not null then g.total-g.abonado else case when t.pagada is true then 0 else t.precio end end,'fecha_acceso',t.fecha_acceso,'restantes',greatest(0,coalesce(t.consumiciones,0)-coalesce(t.consumiciones_utilizadas,0)));
end $function$;


create function mgk_private.v15_aforo(p_evento uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ev public.eventos; emitidas int; accesos int;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 select * into ev from public.eventos where id=p_evento;
 if not found or ev.activo is not true then raise exception 'Evento no activo'; end if;
 select count(*),count(*) filter(where utilizada is true) into emitidas,accesos from public.entradas where evento_id=p_evento and anulada is not true;
 return jsonb_build_object('aforo',ev.aforo,'emitidas',emitidas,'accesos',accesos);
end $$;
create function public.mgk_v15_aforo(p_evento uuid) returns jsonb language sql stable set search_path='' as $$ select mgk_private.v15_aforo(p_evento) $$;
revoke all on function mgk_private.v15_aforo(uuid),public.mgk_v15_aforo(uuid) from public,anon,authenticated;
grant execute on function mgk_private.v15_aforo(uuid),public.mgk_v15_aforo(uuid) to authenticated;
