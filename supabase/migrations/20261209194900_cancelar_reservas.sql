alter table mgk_private.grupos_v15 add column if not exists cancelada_en timestamptz, add column if not exists cancelada_por uuid;
CREATE OR REPLACE FUNCTION mgk_private.v15_admin(p_accion text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g mgk_private.grupos_v15; ev public.eventos; gid uuid; eid uuid; req uuid; a int; b int; pa numeric; pb numeric; ant numeric; suma numeric; n int; i int; nom text; rop boolean; metodo text; dia date; ini time; fin time; desde timestamptz; hasta timestamptz;
begin
 if auth.uid() is null or mgk_private.mgk_rol()<>'admin' then raise exception 'Sin permiso'; end if;
 if p_accion='listar_todas' then
  return coalesce((select jsonb_agg(mgk_private.v15_detalle(x.id) order by e.fecha desc,x.creado desc) from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where e.activo is true and x.cancelada_en is null and (e.fecha_fin is null or e.fecha_fin>now())),'[]'::jsonb);
 elsif p_accion='crear_fecha' then
  req:=(p_datos->>'solicitud')::uuid; nom:=trim(p_datos->>'nombre'); dia:=(p_datos->>'fecha')::date; ini:=(p_datos->>'inicio')::time; fin:=(p_datos->>'fin')::time;
  a:=(p_datos->>'copas')::int; b:=(p_datos->>'bebidas')::int;
  if req is null or nom is null or length(nom) not between 1 and 120 or dia is null or ini is null or fin is null or a is null or b is null or a<0 or b<0 or a+b not between 1 and 100 then raise exception 'Revisa la fecha, nombre y número de personas'; end if;
  desde:=(dia+ini) at time zone 'Europe/Madrid'; hasta:=((dia+case when fin<=ini then 1 else 0 end)+fin) at time zone 'Europe/Madrid';
  if hasta<=now() then raise exception 'La reserva ya ha terminado'; end if;
  perform pg_advisory_xact_lock(hashtextextended(req::text,0));
  perform pg_advisory_xact_lock(hashtextextended(lower(nom)||'|'||dia::text,1));
  select * into g from mgk_private.grupos_v15 where solicitud=req;
  if found then
   if g.creado_por<>auth.uid() or lower(g.nombre)<>lower(nom) then raise exception 'Solicitud incompatible'; end if;
   return mgk_private.v15_detalle(g.id);
  end if;
  if exists(select 1 from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where lower(x.nombre)=lower(nom) and (e.fecha at time zone 'Europe/Madrid')::date=dia and e.activo is true and x.cancelada_en is null) then raise exception 'Ya existe esa reserva para el día indicado. Ábrela en Reservas guardadas.'; end if;
  insert into public.eventos(nombre,fecha,fecha_fin,aforo,precio,activo) values(nom,desde,hasta,a+b,0,true) returning id into eid;
  return mgk_private.v15_admin('crear',p_datos||jsonb_build_object('evento',eid,'ropero',false));
 elsif p_accion='listar' then
  return coalesce((select jsonb_agg(mgk_private.v15_detalle(x.id) order by x.creado desc) from mgk_private.grupos_v15 x where x.evento_id=(p_datos->>'evento')::uuid and x.cancelada_en is null),'[]'::jsonb);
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
end $function$
;
CREATE OR REPLACE FUNCTION mgk_private.v15_reparto(p_token uuid, p_accion text, p_datos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g mgk_private.grupos_v15; t public.entradas; nom text; tel text;
begin
 select x.* into g from mgk_private.grupos_v15 x join public.eventos e on e.id=x.evento_id where x.token=p_token and x.cancelada_en is null and e.activo is true and (e.fecha_fin is null or e.fecha_fin>now()) for update of x;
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
end $function$
;
