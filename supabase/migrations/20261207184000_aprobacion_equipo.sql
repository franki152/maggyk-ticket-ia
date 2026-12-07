create table public.mgk_solicitudes_equipo (
 hash text primary key,
 responsable uuid not null,
 puesto text not null check(puesto in ('puerta','ropero')),
 comprobacion text not null,
 caduca timestamptz not null,
 aprobada boolean not null default false,
 unique(responsable,puesto,comprobacion)
);
alter table public.mgk_solicitudes_equipo enable row level security;
revoke all on public.mgk_solicitudes_equipo from public,anon,authenticated;
grant select,insert,update,delete on public.mgk_solicitudes_equipo to service_role;
