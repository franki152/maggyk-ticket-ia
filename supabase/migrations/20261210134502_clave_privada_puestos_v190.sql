-- Created by Supabase CLI and ordered after the tenant migration dependency.
-- A private exit password belongs to a venue/post, not a random device account.
create table mgk_private.claves_puesto (
 local_id uuid not null references mgk_private.locales(id),
 puesto text not null check(puesto in ('puerta','ropero')),
 clave_hash text not null,
 actualizada timestamptz not null default now(),
 actualizada_por uuid not null,
 primary key(local_id,puesto)
);
create table mgk_private.intentos_clave_equipo (
 empleado_id uuid primary key,
 inicio timestamptz not null default now(),
 intentos integer not null default 0
);
alter table mgk_private.claves_puesto enable row level security;
alter table mgk_private.intentos_clave_equipo enable row level security;
revoke all on mgk_private.claves_puesto,mgk_private.intentos_clave_equipo from public,anon,authenticated;

create function mgk_private.clave_puesto_operar(p_accion text,p_puesto text,p_clave text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare lid uuid; rol text; puesto_real text; guardada text; cuenta integer;
begin
 rol:=mgk_private.mgk_rol();
 if auth.uid() is null or rol not in ('admin','portero') then raise exception 'Sin permiso'; end if;
 lid:=mgk_private.local_exigir();
 if p_puesto is null or p_puesto not in ('puerta','ropero') then raise exception 'Puesto inválido'; end if;
 if p_accion='establecer' then
  if rol<>'admin' then raise exception 'Solo el jefe puede guardar la contraseña'; end if;
  if p_clave is null or length(p_clave)<12 then raise exception 'Usa una contraseña de al menos 12 caracteres'; end if;
  if octet_length(p_clave)>72 then raise exception 'La contraseña es demasiado larga. Usa menos caracteres.'; end if;
  insert into mgk_private.claves_puesto(local_id,puesto,clave_hash,actualizada_por)
  values(lid,p_puesto,extensions.crypt(p_clave,extensions.gen_salt('bf',10)),auth.uid())
  on conflict(local_id,puesto) do update set clave_hash=excluded.clave_hash,actualizada=now(),actualizada_por=auth.uid();
  return jsonb_build_object('configurada',true,'message','Contraseña privada guardada para este puesto y local.');
 elsif p_accion='comprobar' then
  if rol<>'portero' then raise exception 'Solo el móvil de personal'; end if;
  select coalesce((select e.puesto from public.mgk_equipos e where e.id=auth.uid() and e.local_id=lid),
   (select to_jsonb(u)->'raw_app_meta_data'->>'mgk_puesto' from auth.users u where u.id=auth.uid())) into puesto_real;
  if puesto_real is distinct from p_puesto then raise exception 'Puesto no autorizado'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,190));
  insert into mgk_private.intentos_clave_equipo(empleado_id,inicio,intentos) values(auth.uid(),now(),1)
  on conflict(empleado_id) do update set
   intentos=case when mgk_private.intentos_clave_equipo.inicio<now()-interval '2 minutes' then 1 else mgk_private.intentos_clave_equipo.intentos+1 end,
   inicio=case when mgk_private.intentos_clave_equipo.inicio<now()-interval '2 minutes' then now() else mgk_private.intentos_clave_equipo.inicio end
  returning intentos into cuenta;
  if cuenta>5 then return jsonb_build_object('valida',false,'configurada',true,'mensaje','Demasiados intentos. Espera dos minutos.'); end if;
  select clave_hash into guardada from mgk_private.claves_puesto where local_id=lid and puesto=p_puesto;
  if guardada is null then return jsonb_build_object('valida',false,'configurada',false,'mensaje','El jefe debe guardar una contraseña en Configuración → Móviles → Contraseña.'); end if;
  if p_clave is null or octet_length(p_clave)>72 or extensions.crypt(p_clave,guardada) is distinct from guardada then
   return jsonb_build_object('valida',false,'configurada',true,'mensaje','Clave incorrecta. La sesión continúa abierta.');
  end if;
  delete from mgk_private.intentos_clave_equipo where empleado_id=auth.uid();
  return jsonb_build_object('valida',true,'configurada',true);
 end if;
 raise exception 'Acción no válida';
end $f$;
create function public.mgk_clave_puesto(p_accion text,p_puesto text,p_clave text)
returns jsonb language sql security invoker set search_path='' as $$select mgk_private.clave_puesto_operar(p_accion,p_puesto,p_clave)$$;
revoke all on function mgk_private.clave_puesto_operar(text,text,text),public.mgk_clave_puesto(text,text,text) from public,anon,authenticated;
grant execute on function mgk_private.clave_puesto_operar(text,text,text),public.mgk_clave_puesto(text,text,text) to authenticated;
