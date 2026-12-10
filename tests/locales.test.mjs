import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const db = new PGlite();
const admin='00000000-0000-4000-8000-000000000001';
const door='00000000-0000-4000-8000-000000000002';
const adminOther='00000000-0000-4000-8000-000000000003';
const doorOther='00000000-0000-4000-8000-000000000004';
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema mgk_private;
grant usage on schema auth,public,mgk_private to authenticated;
grant usage on schema auth,public to service_role;
grant usage on schema public to anon;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create table auth.users(id uuid primary key);
create table public.empleados(id uuid primary key,nombre text not null,rol text not null,activo bool default true);
create table public.eventos(id uuid primary key default gen_random_uuid(),nombre text,fecha timestamptz,fecha_fin timestamptz,aforo int,activo bool,precio numeric default 0,ubicacion text default 'MAGGYK');
create table public.entradas(id uuid primary key default gen_random_uuid(),evento_id uuid references public.eventos(id),codigo uuid unique default gen_random_uuid(),cliente text,telefono text,precio numeric,consumiciones int,ropero bool,pagada bool,utilizada bool,anulada bool,fecha_acceso timestamptz,creada timestamptz default now(),enviada bool default false,fecha_envio timestamptz,consumiciones_utilizadas int default 0,diseno text default 'violeta',ropero_utilizado bool default false,mgk_solicitud uuid unique);
create table public.accesos(entrada_id uuid unique references public.entradas(id),empleado_id uuid references public.empleados(id),fecha_acceso timestamptz);
create table mgk_private.rosa_prueba_enlaces(token uuid primary key,evento_id uuid references public.eventos(id),entrada_id uuid);
create function public.es_admin() returns bool language sql stable security definer set search_path='' as $$select exists(select 1 from public.empleados where id=auth.uid() and rol='administrador' and activo)$$;
create function mgk_private.mgk_rol() returns text language sql stable security definer set search_path='' as $$select coalesce((select case rol when 'administrador' then 'admin' when 'puerta' then 'portero' else 'ninguno' end from public.empleados where id=auth.uid() and activo),'ninguno')$$;
insert into public.empleados values('${admin}','Admin legado','administrador',true),('${door}','Puerta legado','puerta',true);
insert into auth.users values('${admin}'),('${door}');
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
const migrations=new URL('../supabase/migrations/',import.meta.url);
const all=readdirSync(migrations).filter(x=>x.endsWith('.sql')).sort();
const tenant=all.find(x=>x.endsWith('_locales_aislados_v190.sql'));
for(const name of all.filter(x=>x<tenant)) await db.exec(readFileSync(new URL(name,migrations),'utf8'));
await db.exec(readFileSync(new URL('./fixtures/legacy-api-v187.sql',import.meta.url),'utf8'));
await db.exec(`
create function public.mgk_validar(uuid,uuid,text) returns jsonb language sql set search_path='' as $$select mgk_private.mgk_validar($1,$2,$3)$$;
create function public.mgk_eventos_puerta() returns table(id uuid,nombre text,fecha timestamptz,fecha_fin timestamptz) language sql set search_path='' as $$select * from mgk_private.mgk_eventos_puerta()$$;
create function public.mgk_emitir(uuid,text,text,numeric,int,bool,bool,uuid) returns public.entradas language sql set search_path='' as $$select mgk_private.mgk_emitir($1,$2,$3,$4,$5,$6,$7,$8)$$;
create function public.mgk_gestionar(uuid,text) returns public.entradas language sql set search_path='' as $$select mgk_private.mgk_gestionar($1,$2)$$;
`);
const call=async(fn,args=[]) => (await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as r',args)).rows[0].r;
const role=async(name,id='',session='session-one',header=null)=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers',$3,false)",[id,JSON.stringify({sub:id,session_id:session}),JSON.stringify(header?{'x-mgk-local':header}:{})]);
 await db.exec('set role '+name);
};
const adm=(a,d)=>call('mgk_v15_admin',[a,JSON.stringify(d)]);
const local=(a='listar',d={})=>call('mgk_locales',[a,JSON.stringify(d)]);
const ropa=(a,d={})=>call('mgk_ropero_operar',[a,JSON.stringify(d)]);
const resData=nombre=>({nombre,fecha:'2099-12-12',inicio:'19:00',fin:'06:00',solicitud:crypto.randomUUID(),copas:1,bebidas:2,precio_copas:30,precio_bebidas:15,anticipo:0,responsable_tipo:'copas'});
await role('authenticated',admin);
const legacyData=resData('Reserva legado');
const legacy=await adm('crear_fecha',legacyData);
const legacyCodes=(await db.query('select codigo,invitacion_v15 from public.entradas where grupo_v15=$1 order by cliente',[legacy.id])).rows;
const oldCoat=await ropa('guardar',{percha:1,tipo:'Abrigo',solicitud:crypto.randomUUID()});
await db.exec('reset role');
await db.exec(readFileSync(new URL(tenant,migrations),'utf8'));

await role('authenticated',admin);
const first=await local();const maggyk=first.actual.id;
assert.equal(first.actual.nombre,'MAGGYK');assert.equal(first.locales.length,1);
assert.deepEqual((await adm('listar_todas',{})).map(x=>x.id),[legacy.id]);
assert.equal((await ropa('listar')).length,1);
const req=crypto.randomUUID();
const next=await local('crear',{nombre:'Local B de prueba',solicitud:req});const second=next.actual.id;
assert.notEqual(second,maggyk);assert.equal(next.locales.length,2);
assert.equal((await local('crear',{nombre:'Local B de prueba',solicitud:req})).actual.id,second);
await assert.rejects(local('crear',{nombre:'Local B de prueba',solicitud:crypto.randomUUID()}),/Ya tienes/);
assert.equal((await adm('listar_todas',{})).length,0);
assert.equal((await ropa('listar')).length,0);
const secondGroup=await adm('crear_fecha',resData('Reserva legado'));
assert.equal(secondGroup.evento.local_nombre,'Local B de prueba');
const secondCoat=await ropa('guardar',{percha:1,tipo:'Abrigo',solicitud:crypto.randomUUID()});
assert.notEqual(secondCoat.codigo,oldCoat.codigo);
await assert.rejects(adm('pagar',{grupo:legacy.id,solicitud:crypto.randomUUID(),importe:60,metodo:'efectivo'}),/no autorizada/);
await assert.rejects(adm('cancelar',{grupo:legacy.id,confirmar:'ELIMINAR'}),/no autorizada/);
await assert.rejects(adm('asignar_responsable',{grupo:legacy.id,entrada:legacy.entradas[1].id}),/no autorizada/);
await assert.rejects(adm('crear',{...resData('Ajena'),evento:legacy.evento.id,ropero:false}),/no autorizado/);
await assert.rejects(adm('crear_fecha',{...resData('Ajena'),solicitud:legacyData.solicitud}),/Solicitud incompatible/);
await assert.rejects(call('mgk_gestionar',[legacy.entradas[0].id,'pagar']),/no modificable/);
await assert.rejects(call('mgk_emitir',[legacy.evento.id,'Ajena','',20,2,false,false,crypto.randomUUID()]),/inexistente/);
assert.equal((await call('mgk_validar_auto',[legacyCodes[0].codigo,'entrada'])).estado,'NO_EXISTE');
assert.equal((await call('mgk_validar',[legacy.evento.id,legacyCodes[0].codigo,'entrada'])).estado,'NO_EXISTE');
await assert.rejects(call('mgk_v15_aforo',[legacy.evento.id]),/no activo/);
await assert.rejects(ropa('consultar',{codigo:oldCoat.codigo}),/desconocido/);
await assert.rejects(ropa('entregar',{codigo:oldCoat.codigo}),/desconocido/);
assert.equal((await db.query('select count(*)::int n from public.eventos')).rows[0].n,1);
assert.equal((await db.query('select count(*)::int n from public.entradas')).rows[0].n,3);
assert.equal((await db.query('update public.eventos set activo=false where id=$1 returning id',[legacy.evento.id])).rows.length,0);
await assert.rejects(db.query("insert into public.eventos(nombre,fecha,fecha_fin,aforo,activo,local_id) values('Inyección',now(),now()+interval '1 day',10,true,$1)",[maggyk]),/row-level security/);
await assert.rejects(db.query('update public.eventos set local_id=$1 where id=$2',[maggyk,secondGroup.evento.id]),/trasladar|row-level security/);

// Independent sessions for the same owner never change each other's venue.
await role('authenticated',admin,'session-two');
assert.equal((await local()).actual.id,maggyk);
await local('seleccionar',{local:maggyk});
assert.equal((await adm('listar_todas',{}))[0].id,legacy.id);
await role('authenticated',admin,'session-one',maggyk);
await assert.rejects(adm('crear_fecha',resData('Pantalla antigua')),/local cambió/);
assert.equal((await local()).actual.id,second); // recovery ignores stale expected header
await local('seleccionar',{local:maggyk});
assert.equal((await adm('listar_todas',{}))[0].id,legacy.id);
await role('authenticated',admin,'session-one');
await local('seleccionar',{local:second});

// A local reset archives only that local and leaves the original QR/coat valid.
let reset=await call('mgk_ropero_vaciar',[null,null]);assert.equal(reset.total,1);
await call('mgk_ropero_vaciar',[reset.prev,'VACIAR']);
assert.equal((await ropa('listar')).length,0);
await local('seleccionar',{local:maggyk});
assert.equal((await ropa('listar')).length,1);
assert.equal((await ropa('consultar',{codigo:oldCoat.codigo})).percha,1);
await assert.rejects(db.query('select mgk_private.v15_detalle($1)',[secondGroup.id]),/permission denied/);

// Artificial independent owner and staff; no real user accounts are modified.
await db.exec('reset role');
await db.query("insert into auth.users values($1),($2)",[adminOther,doorOther]);
await db.query("insert into public.empleados(id,nombre,rol,activo,local_id) values($1,'Otro jefe','administrador',true,$3),($2,'Otra puerta','puerta',true,$3)",[adminOther,doorOther,second]);
await db.query('insert into mgk_private.local_miembros(usuario,local_id) values($1,$2)',[adminOther,second]);
await role('authenticated',adminOther);
assert.equal((await local()).locales.length,1);
await assert.rejects(local('seleccionar',{local:maggyk}),/no autorizado/);
assert.equal((await adm('listar_todas',{}))[0].id,secondGroup.id);
await role('authenticated',doorOther);
assert.equal((await local()).actual.id,second);assert.equal((await local()).puede_crear,false);
await assert.rejects(local('seleccionar',{local:maggyk}),/asignado/);
await assert.rejects(local('crear',{nombre:'No',solicitud:crypto.randomUUID()}),/Solo el jefe/);
assert.equal((await call('mgk_validar_auto',[legacyCodes[0].codigo,'entrada'])).estado,'NO_EXISTE');
assert.ok((await call('mgk_puerta_reservas',[])).every(x=>x.id!==legacy.id));
await role('authenticated',door);
assert.equal((await local()).actual.id,maggyk);
assert.equal((await call('mgk_validar_auto',[legacyCodes[0].codigo,'entrada'])).estado,'VALIDA');
assert.equal((await call('mgk_validar_auto',[legacyCodes[0].codigo,'entrada'])).estado,'DUPLICADA');
assert.equal((await call('mgk_validar_auto',[legacyCodes[0].codigo,'consumicion'])).estado,'PENDIENTE_PAGO');
await role('authenticated',admin,'session-two');
await adm('pagar',{grupo:legacy.id,solicitud:crypto.randomUUID(),importe:60,metodo:'efectivo'});
await db.exec('reset role');
await db.query("update public.eventos set fecha=now()-interval '1 hour',fecha_fin=now()+interval '1 hour' where id=$1",[legacy.evento.id]);
await role('authenticated',door);
assert.equal((await call('mgk_validar_auto',[legacyCodes[0].codigo,'consumicion'])).estado,'VALIDA');

// Anonymous bearers receive venue identity but no payment data.
await role('anon');
const publicTicket=await call('mgk_v15_ticket',[legacyCodes[0].invitacion_v15]);
assert.equal(publicTicket.evento.local_nombre,'MAGGYK');assert.equal(publicTicket.pagada,undefined);assert.equal(publicTicket.precio,undefined);
assert.equal((await call('mgk_ropero_resguardo',[oldCoat.codigo])).local_nombre,'MAGGYK');
await assert.rejects(local());await assert.rejects(adm('listar_todas',{}));
await role('authenticated',crypto.randomUUID());await assert.rejects(local(),/Sin permiso/);

// One-time staff activation keeps the venue from issuance, not owner's later selection.
await db.exec('reset role');
const hash='a'.repeat(64),hash2='b'.repeat(64),origin='c'.repeat(64);
await db.query("insert into public.mgk_codigos_equipo(hash,responsable,puesto,caduca,local_id) values($1,$3,'puerta',now()+interval '2 minutes',$4),($2,$3,'puerta',now()+interval '2 minutes',$5)",[hash,hash2,admin,maggyk,second]);
await role('service_role');
let redeemed=(await db.query('select * from public.mgk_canjear_directo_local($1,$2,$3)',['puerta',hash,origin])).rows;
assert.equal(redeemed.length,1);assert.equal(redeemed[0].local_id,maggyk);
assert.equal((await db.query('select * from public.mgk_canjear_directo_local($1,$2,$3)',['puerta',hash,origin])).rows.length,0);
for(let i=0;i<4;i++) await db.query('select * from public.mgk_canjear_directo_local($1,$2,$3)',['puerta','d'.repeat(64),origin]);
assert.equal((await db.query('select * from public.mgk_canjear_directo_local($1,$2,$3)',['puerta',hash2,origin])).rows.length,0);
redeemed=(await db.query('select * from public.mgk_canjear_directo_local($1,$2,$3)',['puerta',hash2,'e'.repeat(64)])).rows;
assert.equal(redeemed.length,1);assert.equal(redeemed[0].local_id,second);
// Six valid phones on the same Wi-Fi can activate without hitting a failure limit.
const sharedWifiOrigin='1'.repeat(64);
for(let i=0;i<6;i++){
 const phoneHash='f'.repeat(62)+String(i).padStart(2,'0');
 await db.query("insert into public.mgk_codigos_equipo(hash,responsable,puesto,caduca,local_id) values($1,$2,'puerta',now()+interval '2 minutes',$3)",[phoneHash,admin,maggyk]);
 const activated=(await db.query('select * from public.mgk_canjear_directo_local($1,$2,$3)',['puerta',phoneHash,sharedWifiOrigin])).rows;
 assert.equal(activated.length,1);
 assert.equal(activated[0].local_id,maggyk);
}
await role('authenticated',admin);await assert.rejects(call('mgk_canjear_directo_local',['puerta',hash,origin]),/permission denied/);

await db.exec('reset role');
const preserved=(await db.query('select codigo,invitacion_v15 from public.entradas where grupo_v15=$1 order by cliente',[legacy.id])).rows;
assert.deepEqual(preserved,legacyCodes);
assert.equal((await db.query('select count(*)::int n from public.accesos where entrada_id=$1',[legacy.entradas[0].id])).rows[0].n,1);
await db.close();
console.log('OK: 81 isolation assertions; two venues, independent sessions/owners, staff binding, stale tabs, RLS, QR/payment preservation, wardrobe reset and activation limits');
