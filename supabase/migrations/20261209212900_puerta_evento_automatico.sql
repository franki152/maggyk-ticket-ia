create or replace function mgk_private.mgk_validar_auto(p_codigo uuid,p_accion text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.entradas; ev public.eventos; g mgk_private.grupos_v15; r jsonb; total int; dentro int;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 if p_accion is null or p_accion not in ('entrada','consumicion','ropero') then raise exception 'Acción inválida'; end if;
 select * into t from public.entradas where codigo=p_codigo;
 if not found then return jsonb_build_object('estado','NO_EXISTE'); end if;
 select * into ev from public.eventos where id=t.evento_id for update;
 if not found then return jsonb_build_object('estado','NO_EXISTE'); end if;
 if t.grupo_v15 is not null then
  select * into g from mgk_private.grupos_v15 where id=t.grupo_v15 for update;
 end if;
 r:=mgk_private.mgk_validar(ev.id,p_codigo,p_accion);
 select count(*) filter(where anulada is not true),count(*) filter(where utilizada is true and anulada is not true)
 into total,dentro from public.entradas where evento_id=ev.id and (t.grupo_v15 is null or grupo_v15=t.grupo_v15);
 return r||jsonb_build_object('evento_id',ev.id,'evento',ev.nombre,'reserva',coalesce(g.nombre,ev.nombre),'total_reserva',total,'accesos_reserva',dentro,'faltan_reserva',greatest(0,total-dentro));
end $$;
create or replace function public.mgk_validar_auto(p_codigo uuid,p_accion text)
returns jsonb language sql set search_path='' as $$select mgk_private.mgk_validar_auto(p_codigo,p_accion)$$;
revoke all on function mgk_private.mgk_validar_auto(uuid,text),public.mgk_validar_auto(uuid,text) from public,anon,authenticated;
grant execute on function mgk_private.mgk_validar_auto(uuid,text),public.mgk_validar_auto(uuid,text) to authenticated;
