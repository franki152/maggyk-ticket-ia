alter table public.mgk_codigos_equipo add column if not exists intentos integer not null default 0;
create or replace function public.mgk_canjear_directo(p_puesto text,p_hash text) returns table(responsable uuid) language plpgsql security invoker set search_path='' as $$ begin
perform pg_advisory_xact_lock(hashtext('mgk_directo_'||p_puesto));
update public.mgk_codigos_equipo c set intentos=c.intentos+1 where c.puesto=p_puesto and c.caduca>now() and c.intentos<6;
return query delete from public.mgk_codigos_equipo c where c.puesto=p_puesto and c.hash=p_hash and c.caduca>now() and c.intentos<=5 returning c.responsable;
end; $$;
revoke all on function public.mgk_canjear_directo(text,text) from public,anon,authenticated;
grant execute on function public.mgk_canjear_directo(text,text) to service_role;