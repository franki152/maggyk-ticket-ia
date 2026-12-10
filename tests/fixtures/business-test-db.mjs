import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync,readdirSync} from 'node:fs';
export async function makeBusinessTestDb(){
const db=new PGlite({extensions:{pgcrypto}});
const admin='00000000-0000-4000-8000-000000000001';
const door='00000000-0000-4000-8000-000000000002';
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema mgk_private; create schema extensions; create extension pgcrypto with schema extensions;
grant usage on schema auth,public,mgk_private to authenticated;
grant usage on schema auth,public to service_role;
grant usage on schema public to anon;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb default '{}',raw_user_meta_data jsonb default '{}',is_anonymous bool default false,banned_until timestamptz);
create table public.empleados(id uuid primary key,nombre text not null,rol text not null,activo bool default true);
create table public.eventos(id uuid primary key default gen_random_uuid(),nombre text,fecha timestamptz,fecha_fin timestamptz,aforo int,activo bool,precio numeric default 0,ubicacion text default 'MAGGYK');
create table public.entradas(id uuid primary key default gen_random_uuid(),evento_id uuid references public.eventos(id),codigo uuid unique default gen_random_uuid(),cliente text,telefono text,precio numeric,consumiciones int,ropero bool,pagada bool,utilizada bool,anulada bool,fecha_acceso timestamptz,creada timestamptz default now(),enviada bool default false,fecha_envio timestamptz,consumiciones_utilizadas int default 0,diseno text default 'violeta',ropero_utilizado bool default false,mgk_solicitud uuid unique);
create table public.accesos(entrada_id uuid unique references public.entradas(id),empleado_id uuid references public.empleados(id),fecha_acceso timestamptz);
create table mgk_private.rosa_prueba_enlaces(token uuid primary key,evento_id uuid references public.eventos(id),entrada_id uuid);
create function public.es_admin() returns bool language sql stable security definer set search_path='' as $$select exists(select 1 from public.empleados where id=auth.uid() and rol='administrador' and activo)$$;
create function mgk_private.mgk_rol() returns text language sql stable security definer set search_path='' as $$select coalesce((select case rol when 'administrador' then 'admin' when 'puerta' then 'portero' else 'ninguno' end from public.empleados where id=auth.uid() and activo),'ninguno')$$;
insert into public.empleados values('${admin}','Admin legado','administrador',true),('${door}','Puerta legado','puerta',true);
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values('${admin}','legacy@example.invalid',now(),'{}'),('${door}','door@example.invalid',now(),'{"mgk_puesto":"puerta"}');
insert into public.eventos(nombre,fecha,fecha_fin,aforo,activo) values('Evento legado',now(),now()+interval '1 day',30,true);
alter table public.eventos enable row level security;
alter table public.entradas enable row level security;
alter table public.empleados enable row level security;
create policy legacy_admin_eventos on public.eventos for all to authenticated using(public.es_admin()) with check(public.es_admin());
create policy legacy_admin_entradas on public.entradas for all to authenticated using(public.es_admin()) with check(public.es_admin());
create policy legacy_empleado_propio on public.empleados for select to authenticated using(id=auth.uid());
grant select,insert,update on public.eventos to authenticated;
grant select on public.entradas,public.empleados to authenticated;
`);
const migrations=new URL('../../supabase/migrations/',import.meta.url);
const all=readdirSync(migrations).filter(x=>x.endsWith('.sql')).sort();
const tenant=all.find(x=>x.endsWith('_locales_aislados_v190.sql'));
for(const name of all.filter(x=>x<tenant)) await db.exec(readFileSync(new URL(name,migrations),'utf8'));
await db.exec(readFileSync(new URL('./legacy-api-v187.sql',import.meta.url),'utf8'));
await db.exec(`
create function public.mgk_validar(uuid,uuid,text) returns jsonb language sql set search_path='' as $$select mgk_private.mgk_validar($1,$2,$3)$$;
create function public.mgk_eventos_puerta() returns table(id uuid,nombre text,fecha timestamptz,fecha_fin timestamptz) language sql set search_path='' as $$select * from mgk_private.mgk_eventos_puerta()$$;
create function public.mgk_emitir(uuid,text,text,numeric,int,bool,bool,uuid) returns public.entradas language sql set search_path='' as $$select mgk_private.mgk_emitir($1,$2,$3,$4,$5,$6,$7,$8)$$;
create function public.mgk_gestionar(uuid,text) returns public.entradas language sql set search_path='' as $$select mgk_private.mgk_gestionar($1,$2)$$;
`);
await db.exec(readFileSync(new URL(tenant,migrations),'utf8'));
return {db,admin,door,migrations};
}
