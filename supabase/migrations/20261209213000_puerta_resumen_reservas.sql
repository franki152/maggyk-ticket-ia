create or replace function mgk_private.mgk_puerta_reservas()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.fecha,x.reserva) from (
 select coalesce(g.id,e.id) as id,e.id as evento_id,e.nombre as evento,coalesce(g.nombre,e.nombre) as reserva,e.fecha,
 count(*) filter(where t.anulada is not true) as total,
 count(*) filter(where t.utilizada is true and t.anulada is not true) as accesos
 from public.eventos e join public.entradas t on t.evento_id=e.id
 left join mgk_private.grupos_v15 g on g.id=t.grupo_v15
 where e.activo is true and (e.fecha_fin is null or e.fecha_fin>now()) and g.cancelada_en is null
 group by e.id,e.nombre,e.fecha,g.id,g.nombre
 having count(*) filter(where t.anulada is not true)>0
 ) x),'[]'::jsonb);
end $$;
create or replace function public.mgk_puerta_reservas() returns jsonb language sql stable set search_path='' as $$select mgk_private.mgk_puerta_reservas()$$;
revoke all on function mgk_private.mgk_puerta_reservas(),public.mgk_puerta_reservas() from public,anon,authenticated;
grant execute on function mgk_private.mgk_puerta_reservas(),public.mgk_puerta_reservas() to authenticated;
