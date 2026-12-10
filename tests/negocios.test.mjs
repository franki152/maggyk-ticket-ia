import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';
const {db,admin,door,migrations}=await makeBusinessTestDb();
await db.exec(readFileSync(new URL('20261210134502_clave_privada_puestos_v190.sql',migrations),'utf8'));
await db.exec(readFileSync(new URL('20261210151451_negocios_registro_v200.sql',migrations),'utf8'));
const buyerA=crypto.randomUUID(),buyerB=crypto.randomUUID(),unconfirmed=crypto.randomUUID(),anonymous=crypto.randomUUID(),staffOnly=crypto.randomUUID(),inactive=crypto.randomUUID(),banned=crypto.randomUUID();
const call=async(fn,args=[]) => (await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as r',args)).rows[0].r;
const role=async(name,id='',session='session-one',header=null)=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers',$3,false)",[id,JSON.stringify({sub:id,session_id:session}),JSON.stringify(header?{'x-mgk-local':header}:{})]);
 await db.exec('set role '+name);
};
const business=(a='ver',d={})=>call('mgk_negocio',[a,JSON.stringify(d)]);
const local=(a='listar',d={})=>call('mgk_locales',[a,JSON.stringify(d)]);
const adm=(a,d)=>call('mgk_v15_admin',[a,JSON.stringify(d)]);
const ropa=(a,d={})=>call('mgk_ropero_operar',[a,JSON.stringify(d)]);
const reservation=nombre=>({nombre,fecha:'2099-12-12',inicio:'19:00',fin:'06:00',solicitud:crypto.randomUUID(),copas:1,bebidas:2,precio_copas:30,precio_bebidas:15,anticipo:0,responsable_tipo:'copas'});
const newBusiness=(nombre,tema)=>({nombre,tema,solicitud:crypto.randomUUID()});
const beforeLegacy=(await db.query('select id,nombre,local_id from public.eventos')).rows;
await role('authenticated',admin);
const legacy=await business();assert.equal(legacy.registrado,true);assert.equal(legacy.actual.nombre,'MAGGYK');assert.equal(legacy.actual.tema,'noche');assert.match(legacy.codigo_acceso,/^MGK-(?:[A-F0-9]{4}-){3}[A-F0-9]{4}$/);
const original=legacy.actual.id;
await role('anon');await assert.rejects(business(),/permission denied/);
await role('authenticated',crypto.randomUUID());await assert.rejects(business(),/Cuenta no disponible/);
await db.exec('reset role');
for(const [id,email,confirmed,metadata,isAnonymous,bannedUntil] of [
 [buyerA,'buyer-a@example.invalid',true,{},false,null],
 [buyerB,'buyer-b@example.invalid',true,{},false,null],
 [unconfirmed,'unconfirmed@example.invalid',false,{},false,null],
 [anonymous,'anonymous@example.invalid',true,{},true,null],
 [staffOnly,'staff@example.invalid',true,{mgk_puesto:'puerta'},false,null],
 [inactive,'inactive@example.invalid',true,{},false,null],
 [banned,'banned@example.invalid',true,{},false,'2099-01-01T00:00:00Z']
]) await db.query("insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,is_anonymous,banned_until) values($1,$2,case when $3 then now() else null end,$4,$5,$6)",[id,email,confirmed,JSON.stringify(metadata),isAnonymous,bannedUntil]);
await db.query("insert into public.empleados(id,nombre,rol,activo,local_id) values($1,'Personal desactivado','puerta',false,$2)",[inactive,original]);

await role('authenticated',unconfirmed);
assert.equal((await business()).requiere_confirmacion,true);assert.equal((await business()).puede_registrar,false);
await assert.rejects(business('crear',newBusiness('Sin confirmar','noche')),/Confirma tu correo/);
await role('authenticated',anonymous);await assert.rejects(business('crear',newBusiness('Anónimo','noche')),/Confirma tu correo/);
await role('authenticated',banned);await assert.rejects(business('crear',newBusiness('Bloqueado','noche')),/Cuenta no disponible/);
for(const id of [door,staffOnly,inactive]){
 await role('authenticated',id);
 const state=await business();assert.equal(state.puede_registrar,false);assert.equal(state.codigo_acceso,null);
 await assert.rejects(business('crear',newBusiness('No autorizado','noche')),/personal|ya está configurada/);
 await assert.rejects(business('actualizar',{nombre:'Tomar MAGGYK',tema:'neon'}),/Solo el jefe/);
}

await role('authenticated',buyerA);
const initial=await business();assert.equal(initial.registrado,false);assert.equal(initial.puede_registrar,true);assert.equal(initial.actual,null);
await assert.rejects(business('crear',newBusiness('','noche')),/nombre/);
await assert.rejects(business('crear',newBusiness('Nombre','script')),/diseño/);
await assert.rejects(business('crear',{nombre:'Nombre',tema:'noche'}),/Solicitud/);
const requestA=newBusiness('Club Alfa','elegante');
const ownerA=await business('crear',requestA);const localA=ownerA.actual.id;
assert.equal(ownerA.registrado,true);assert.equal(ownerA.puede_registrar,false);assert.equal(ownerA.actual.nombre,'Club Alfa');assert.equal(ownerA.actual.tema,'elegante');
assert.match(ownerA.codigo_acceso,/^MGK-(?:[A-F0-9]{4}-){3}[A-F0-9]{4}$/);assert.notEqual(ownerA.codigo_acceso,legacy.codigo_acceso);assert.notEqual(localA,original);
assert.deepEqual(await business('crear',requestA),ownerA);assert.deepEqual(await business(),ownerA);
await assert.rejects(business('crear',newBusiness('Segundo registro','neon')),/ya está configurada/);
assert.equal((await local()).actual.id,localA);assert.equal((await local()).actual.tema,'elegante');assert.equal((await local()).locales.length,1);
assert.equal((await adm('listar_todas',{})).length,0);assert.equal((await ropa('listar')).length,0);
assert.equal((await db.query('select count(*)::int n from public.eventos')).rows[0].n,0);
await assert.rejects(local('seleccionar',{local:original}),/no autorizado/);
await assert.rejects(business('actualizar',{local:original,nombre:'Cambiar ajeno',tema:'neon'}),/no autorizado/);
await assert.rejects(db.query('select * from mgk_private.negocio_accesos'),/permission denied/);
await assert.rejects(call('mgk_negocio_resolver_codigo',[ownerA.codigo_acceso,'a'.repeat(64)]),/permission denied/);
await assert.rejects(call('mgk_negocio_acceso_resultado',['a'.repeat(64),true]),/permission denied/);
const groupA=await adm('crear_fecha',reservation('Fiesta común'));
assert.equal(groupA.evento.local_nombre,'Club Alfa');assert.equal(groupA.evento.local_tema,'elegante');
const coatA=await ropa('guardar',{percha:1,tipo:'Abrigo',solicitud:crypto.randomUUID()});assert.equal(coatA.local_tema,'elegante');
const rename=await business('actualizar',{nombre:'Club Alfa Nuevo',tema:'neon'});
assert.equal(rename.actual.nombre,'Club Alfa Nuevo');assert.equal(rename.actual.tema,'neon');assert.equal(rename.codigo_acceso,ownerA.codigo_acceso);assert.equal(rename.actual.id,localA);

// User-controlled metadata never chooses the owner role or an existing venue.
await db.exec('reset role');
await db.query("update auth.users set raw_user_meta_data=$2 where id=$1",[buyerB,JSON.stringify({rol:'administrador',local_id:original,mgk_responsable:admin})]);
await role('authenticated',buyerB);
const ownerB=await business('crear',{...newBusiness('Club Beta','noche'),local:original,usuario:buyerA,rol:'administrador'});const localB=ownerB.actual.id;
assert.notEqual(localB,original);assert.notEqual(localB,localA);assert.notEqual(ownerB.codigo_acceso,ownerA.codigo_acceso);
assert.equal((await local()).locales.length,1);assert.equal((await adm('listar_todas',{})).length,0);
const groupB=await adm('crear_fecha',reservation('Fiesta común'));assert.equal(groupB.evento.local_tema,'noche');
await ropa('guardar',{percha:1,tipo:'Abrigo',solicitud:crypto.randomUUID()});
await assert.rejects(adm('pagar',{grupo:groupA.id,importe:60,metodo:'efectivo',solicitud:crypto.randomUUID()}),/no autorizada/);
await assert.rejects(local('seleccionar',{local:localA}),/no autorizado/);
await assert.rejects(business('actualizar',{nombre:'No',tema:'invalid'}),/diseño/);
await role('authenticated',buyerA,'session-one',localB);await assert.rejects(business('actualizar',{nombre:'Vista antigua',tema:'noche'}),/local cambió/);
await role('authenticated',buyerA);
assert.equal((await adm('listar_todas',{})).length,1);assert.equal((await adm('listar_todas',{}))[0].id,groupA.id);
assert.equal((await business()).codigo_acceso,ownerA.codigo_acceso);
const extraLocal=await local('crear',{nombre:'Alfa segunda sede',tema:'elegante',solicitud:crypto.randomUUID()});
assert.equal(extraLocal.actual.tema,'elegante');assert.equal(extraLocal.locales.length,2);
assert.equal((await business()).codigo_acceso,ownerA.codigo_acceso);
await assert.rejects(local('crear',{nombre:'Tema no válido',tema:'inventado',solicitud:crypto.randomUUID()}),/diseño/);
await local('seleccionar',{local:localA});

// Public tickets and receipts carry branding only, never account or financial codes.
await role('anon');
const publicTicket=await call('mgk_v15_ticket',[groupA.entradas[0].invitacion]);
assert.equal(publicTicket.evento.local_nombre,'Club Alfa Nuevo');assert.equal(publicTicket.evento.local_tema,'neon');assert.equal(publicTicket.pagada,undefined);assert.equal(publicTicket.precio,undefined);assert.ok(!JSON.stringify(publicTicket).includes(ownerA.codigo_acceso));
const publicCoat=await call('mgk_ropero_resguardo',[coatA.codigo]);assert.equal(publicCoat.local_nombre,'Club Alfa Nuevo');assert.equal(publicCoat.local_tema,'neon');assert.ok(!JSON.stringify(publicCoat).includes(ownerA.codigo_acceso));
await assert.rejects(call('mgk_negocio_resolver_codigo',[ownerA.codigo_acceso,'a'.repeat(64)]),/permission denied/);

// Only the edge service can resolve a code. Password checking remains in Auth.
await role('service_role');
const origin='a'.repeat(64);
const resolve=async(code,where=origin)=>(await db.query('select * from public.mgk_negocio_resolver_codigo($1,$2)',[code,where])).rows;
assert.equal((await resolve(ownerA.codigo_acceso))[0].usuario,buyerA);
assert.equal((await resolve(ownerA.codigo_acceso))[0].correo,'buyer-a@example.invalid');
assert.equal((await resolve(ownerA.codigo_acceso.toLowerCase().replaceAll('-',' ')))[0].usuario,buyerA);
await call('mgk_negocio_acceso_resultado',[origin,true,buyerA]);
for(let i=0;i<6;i++){
 assert.equal((await resolve(ownerA.codigo_acceso)).length,1);
 await call('mgk_negocio_acceso_resultado',[origin,true,buyerA]);
}
for(let i=0;i<5;i++){
 assert.equal((await resolve(ownerA.codigo_acceso)).length,1);
 await call('mgk_negocio_acceso_resultado',[origin,false]);
}
assert.equal((await resolve(ownerA.codigo_acceso)).length,0);
assert.equal((await resolve(ownerA.codigo_acceso,'e'.repeat(64))).length,0);
assert.equal((await resolve(ownerB.codigo_acceso,'b'.repeat(64)))[0].usuario,buyerB);
await call('mgk_negocio_acceso_resultado',['b'.repeat(64),true,buyerB]);
assert.equal((await resolve(ownerA.codigo_acceso,'f'.repeat(64))).length,0);
assert.equal((await resolve('MGK-0000-0000-0000-0000','c'.repeat(64))).length,0);
await db.exec('reset role');
await db.query("update mgk_private.negocio_login_intentos set inicio=now()-interval '3 minutes' where origen=$1",[origin]);
await db.query("update mgk_private.negocio_cuenta_intentos set inicio=now()-interval '3 minutes' where usuario=$1",[buyerA]);
await role('service_role');assert.equal((await resolve(ownerA.codigo_acceso)).length,1);
await db.exec('reset role');
await db.query('update public.empleados set activo=false where id=$1',[buyerA]);
await role('service_role');assert.equal((await resolve(ownerA.codigo_acceso,'d'.repeat(64))).length,0);
await role('authenticated',buyerA);assert.equal((await business()).puede_registrar,false);assert.equal((await business()).codigo_acceso,null);await assert.rejects(business('crear',newBusiness('Reactivar','noche')),/ya está configurada/);

await db.exec('reset role');
assert.deepEqual((await db.query('select id,nombre,local_id from public.eventos where local_id=$1',[original])).rows,beforeLegacy);
assert.equal((await db.query('select count(*)::int n from mgk_private.local_miembros where usuario=$1',[buyerA])).rows[0].n,2);
assert.equal((await db.query('select count(*)::int n from mgk_private.negocio_accesos where usuario=$1',[buyerA])).rows[0].n,1);
assert.equal((await db.query('select count(*)::int n from mgk_private.negocio_accesos where usuario in ($1,$2,$3)',[door,inactive,staffOnly])).rows[0].n,0);
await db.close();
console.log('OK: verified owner onboarding, atomic retries, staff non-promotion, independent buyers, private access codes, branding, legacy preservation and code-login throttling');
