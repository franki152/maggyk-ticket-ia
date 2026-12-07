create table public.mgk_codigos_equipo (
 hash text primary key,
 responsable uuid not null,
 puesto text not null check(puesto in ('puerta','ropero')),
 caduca timestamptz not null
);
create table public.mgk_equipos (
 id uuid primary key references auth.users(id),
 responsable uuid not null,
 puesto text not null check(puesto in ('puerta','ropero'))
);
alter table public.mgk_codigos_equipo enable row level security;
alter table public.mgk_equipos enable row level security;
revoke all on public.mgk_codigos_equipo,public.mgk_equipos from public,anon,authenticated;
grant select,insert,update,delete on public.mgk_codigos_equipo,public.mgk_equipos to service_role;
