-- Ropero compartido. No importa ni modifica ninguna reserva o prueba existente.
create table mgk_private.ropero_real (
 codigo uuid primary key default gen_random_uuid(),
 solicitud uuid not null unique,
 percha integer not null check (percha between 1 and 999),
 tipo text not null check (tipo in ('Abrigo','Cazadora','Bolso','Otro')),
 creada timestamptz not null default now(),
 guardada_por uuid not null,
 entregada timestamptz,
 entregada_por uuid
);
alter table mgk_private.ropero_real enable row level security;
revoke all on mgk_private.ropero_real from public,anon,authenticated;
create unique index ropero_real_percha_ocupada on mgk_private.ropero_real(percha) where entregada is null;

create function mgk_private.ropero_operar(p_accion text,p_datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r mgk_private.ropero_real; num int; clase text; req uuid; cod uuid;
begin
 if auth.uid() is null or mgk_private.mgk_rol() not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 if p_accion='listar' then
  return coalesce((select jsonb_agg(jsonb_build_object('percha',percha,'tipo',tipo,'creada',creada) order by percha) from mgk_private.ropero_real where entregada is null),'[]'::jsonb);
 elsif p_accion='guardar' then
  num:=(p_datos->>'percha')::int; clase:=p_datos->>'tipo'; req:=(p_datos->>'solicitud')::uuid;
  if num is null or num not between 1 and 999 or clase is null or clase not in ('Abrigo','Cazadora','Bolso','Otro') or req is null then raise exception 'Datos inválidos'; end if;
  select * into r from mgk_private.ropero_real where solicitud=req;
  if found then
   if r.guardada_por<>auth.uid() or r.percha<>num or r.tipo<>clase then raise exception 'Solicitud incompatible'; end if;
  else
   insert into mgk_private.ropero_real(solicitud,percha,tipo,guardada_por) values(req,num,clase,auth.uid()) on conflict do nothing returning * into r;
   if not found then
    select * into r from mgk_private.ropero_real where solicitud=req and guardada_por=auth.uid() and percha=num and tipo=clase;
    if not found then raise exception 'Percha ocupada o solicitud incompatible'; end if;
   end if;
  end if;
 elsif p_accion in ('consultar','entregar') then
  cod:=(p_datos->>'codigo')::uuid;
  select * into r from mgk_private.ropero_real where codigo=cod for update;
  if not found then raise exception 'Resguardo desconocido'; end if;
  if p_accion='entregar' then
   if r.entregada is not null then raise exception 'Esta prenda ya fue entregada'; end if;
   update mgk_private.ropero_real set entregada=now(),entregada_por=auth.uid() where codigo=cod returning * into r;
  end if;
 else raise exception 'Acción inválida'; end if;
 return jsonb_build_object('codigo',r.codigo,'percha',r.percha,'tipo',r.tipo,'entregada',r.entregada is not null);
end $$;

create function mgk_private.ropero_resguardo(p_codigo uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('percha',percha,'tipo',tipo,'entregada',entregada is not null)
 from mgk_private.ropero_real where codigo=p_codigo
$$;
create function public.mgk_ropero_operar(p_accion text,p_datos jsonb) returns jsonb language sql set search_path='' as $$ select mgk_private.ropero_operar(p_accion,p_datos) $$;
create function public.mgk_ropero_resguardo(p_codigo uuid) returns jsonb language sql stable set search_path='' as $$ select mgk_private.ropero_resguardo(p_codigo) $$;
revoke all on function mgk_private.ropero_operar(text,jsonb),public.mgk_ropero_operar(text,jsonb),mgk_private.ropero_resguardo(uuid),public.mgk_ropero_resguardo(uuid) from public,anon,authenticated;
grant execute on function mgk_private.ropero_operar(text,jsonb),public.mgk_ropero_operar(text,jsonb) to authenticated;
grant execute on function mgk_private.ropero_resguardo(uuid),public.mgk_ropero_resguardo(uuid) to anon,authenticated;
