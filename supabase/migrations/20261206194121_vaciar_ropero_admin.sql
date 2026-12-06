-- Add an owner-only reset action. Applying this migration does not call it.
create table mgk_private.ropero_archivo (
 codigo uuid primary key,
 lote uuid not null,
 archivada timestamptz not null default now(),
 archivada_por uuid not null,
 registro jsonb not null
);
alter table mgk_private.ropero_archivo enable row level security;
revoke all on mgk_private.ropero_archivo from public,anon,authenticated;

create function mgk_private.ropero_vaciar(p_prev text,p_confirmacion text) returns jsonb
language plpgsql security definer set search_path='' as $func$
declare total bigint; ocupadas bigint; prev text; lote uuid;
begin
 if auth.uid() is null or mgk_private.mgk_rol() is distinct from 'admin' then raise exception 'Sin permiso'; end if;
 if p_confirmacion is not null then
  if p_confirmacion <> 'VACIAR' or p_prev is null then raise exception 'Escribe VACIAR para confirmar'; end if;
  lock table mgk_private.ropero_real in exclusive mode;
 end if;
 select count(*), count(*) filter(where r.entregada is null),
   md5(coalesce(string_agg(r.codigo::text||':'||(r.entregada is null)::text, ',' order by r.codigo),''))
 into total,ocupadas,prev from mgk_private.ropero_real r;
 if p_confirmacion is null then return jsonb_build_object('total',total,'ocupadas',ocupadas,'prev',prev); end if;
 if p_prev is distinct from prev then raise exception 'El ropero cambió. Vuelve a revisar la lista antes de continuar.'; end if;
 lote:=gen_random_uuid();
 with retiradas as (delete from mgk_private.ropero_real returning *)
 insert into mgk_private.ropero_archivo(codigo,lote,archivada_por,registro)
 select r.codigo,lote,auth.uid(),to_jsonb(r) from retiradas r;
 return jsonb_build_object('archivadas',total);
end
$func$;
create function public.mgk_ropero_vaciar(p_prev text,p_confirmacion text) returns jsonb
language sql security invoker set search_path='' as $$ select mgk_private.ropero_vaciar(p_prev,p_confirmacion) $$;
revoke all on function mgk_private.ropero_vaciar(text,text),public.mgk_ropero_vaciar(text,text) from public,anon,authenticated;
grant execute on function mgk_private.ropero_vaciar(text,text),public.mgk_ropero_vaciar(text,text) to authenticated;
