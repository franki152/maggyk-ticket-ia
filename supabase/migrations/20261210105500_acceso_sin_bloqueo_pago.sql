CREATE OR REPLACE FUNCTION mgk_private.mgk_validar(p_evento uuid, p_codigo uuid, p_accion text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.entradas; ev public.eventos; estado text; g mgk_private.grupos_v15;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 if p_accion not in ('entrada','consumicion','ropero') or p_accion is null then raise exception 'Acción inválida'; end if;
 select * into ev from public.eventos where id=p_evento for share;
 select * into t from public.entradas where codigo=p_codigo and evento_id=p_evento;
 if found and t.grupo_v15 is not null then select * into g from mgk_private.grupos_v15 where id=t.grupo_v15 for share; end if;
 select * into t from public.entradas where codigo=p_codigo and evento_id=p_evento for update;
 if not found then return jsonb_build_object('estado','NO_EXISTE'); end if;
 select * into ev from public.eventos where id=p_evento;
 if t.anulada is true then estado:='ANULADA';
 elsif ev.activo is not true then estado:='FUERA_HORARIO';
 elsif p_accion<>'entrada' and t.grupo_v15 is not null and (g.id is null or g.abonado<g.total) then estado:='PENDIENTE_PAGO';
 elsif p_accion<>'entrada' and t.pagada is not true then estado:='PENDIENTE_PAGO';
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
end $function$
;
CREATE OR REPLACE FUNCTION mgk_private.mgk_puerta_reservas()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.fecha,x.reserva) from (
 select coalesce(g.id,e.id) as id,e.id as evento_id,e.nombre as evento,coalesce(g.nombre,e.nombre) as reserva,e.fecha,
 count(*) filter(where t.anulada is not true) as total,
 count(*) filter(where t.utilizada is true and t.anulada is not true) as accesos,
 case when g.id is not null then g.total-g.abonado else coalesce(sum(t.precio) filter(where t.anulada is not true and t.pagada is not true),0) end as pendiente
 from public.eventos e join public.entradas t on t.evento_id=e.id
 left join mgk_private.grupos_v15 g on g.id=t.grupo_v15
 where e.activo is true and (e.fecha_fin is null or e.fecha_fin>now()) and g.cancelada_en is null
 group by e.id,e.nombre,e.fecha,g.id,g.nombre,g.total,g.abonado
 having count(*) filter(where t.anulada is not true)>0
 ) x),'[]'::jsonb);
end $function$
;
