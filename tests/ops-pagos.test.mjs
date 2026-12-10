/* Isolated Postgres payment regressions. Never connects to a real project. */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';

const {db,admin,door,migrations}=await makeBusinessTestDb();
const migration='20261210233704_cobros_confirmados_v243.sql';
for(const name of readdirSync(migrations).filter(n=>n.endsWith('.sql')&&n>'20261210134501_locales_aislados_v190.sql'&&n<migration).sort())await db.exec(readFileSync(new URL(name,migrations),'utf8'));
const call=async(fn,args)=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') r',args)).rows[0].r;
const adm=(action,data={})=>call('mgk_v15_admin',[action,JSON.stringify(data)]);
const pay=(action,data)=>call('mgk_reserva_cobrar',[action,JSON.stringify(data)]);
const edit=(action,data)=>call('mgk_reserva_editar',[action,JSON.stringify(data)]);
const role=async(name='authenticated',id=admin,header=null)=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers',$3,false)",[id,JSON.stringify({sub:id,session_id:'ops-payment-tests'}),JSON.stringify(header?{'x-mgk-local':header}:{})]);
 await db.exec('set role '+name);
};
const create=nombre=>adm('crear_fecha',{nombre,fecha:'2099-12-12',inicio:'01:30',fin:'06:00',copas:6,bebidas:1,precio_copas:30,precio_bebidas:15,num_copas:3,num_bebidas:2,anticipo:0,responsable_tipo:'copas',solicitud:crypto.randomUUID()});
const payload=(g,importe=10,metodo='efectivo')=>({grupo:g.id,solicitud:crypto.randomUUID(),importe,metodo,total_esperado:g.total,abonado_esperado:g.abonado});
const fresh=g=>edit('ver',{grupo:g.id});
const snapshot=async()=>{await db.exec('reset role');return (await db.query(`select
 (select jsonb_agg(to_jsonb(g) order by id) from mgk_private.grupos_v15 g) grupos,
 (select jsonb_agg(to_jsonb(p) order by solicitud) from mgk_private.pagos_v15 p) pagos,
 (select jsonb_agg(to_jsonb(t) order by id) from public.entradas t) entradas`)).rows;};
const count=async(table)=>{await db.exec('reset role');return (await db.query('select count(*)::int n from mgk_private.'+table)).rows[0].n;};
try{
 await role();let a=await create('SYNTHETIC COBRO A');const b=await create('SYNTHETIC COBRO B');
 const legacy={grupo:a.id,solicitud:crypto.randomUUID(),importe:20,metodo:'efectivo'};
 a=await adm('pagar',legacy);
 assert.equal((await adm('pagar',{...legacy,importe:21,metodo:'tarjeta'})).abonado,20,'Reproduce pre-fix: same UUID with different amount/method was falsely acknowledged');
 const beforeMigration=await snapshot();await db.exec(readFileSync(new URL(migration,migrations),'utf8'));
 assert.deepEqual(await snapshot(),beforeMigration,'Migration must not rewrite reservations, prior payments or tickets');
 await role();
 await assert.rejects(adm('pagar',{...legacy,importe:21}),/incompatible/);
 await assert.rejects(adm('pagar',{...legacy,metodo:'tarjeta'}),/incompatible/);
 await assert.rejects(adm('pagar',{...legacy,grupo:b.id}),/incompatible/);
 assert.equal((await adm('pagar',legacy)).abonado,20,'Identical legacy retry stays compatible');
 console.log('OK: reproduced old false acknowledgment; migration preserves all prior data and strengthens legacy retry payloads');

 const attempt=payload(a,30,'tarjeta');const first=await pay('registrar',attempt);
 assert.equal(first.estado,'registrado');assert.equal(first.grupo,a.id);assert.equal(first.reserva.abonado,50);
 assert.equal((await pay('registrar',attempt)).reserva.abonado,50,'Lost response -> exact same request records only once');
 assert.equal((await pay('consultar',attempt)).estado,'registrado');
 for(const change of [{importe:31},{metodo:'transferencia'},{grupo:b.id},{total_esperado:196},{abonado_esperado:19}]){
  await assert.rejects(pay('registrar',{...attempt,...change}),/incompatible/);
  await assert.rejects(pay('consultar',{...attempt,...change}),/incompatible/);
 }
 await assert.rejects(adm('pagar',{...attempt,importe:31}),/incompatible/);
 await assert.rejects(adm('pagar',{...attempt,metodo:'otro'}),/incompatible/);
 await assert.rejects(adm('pagar',{...attempt,grupo:b.id}),/incompatible/);
 assert.equal((await adm('pagar',attempt)).abonado,50);
 assert.equal(await count('pagos_v15'),2);await role();

 // Different phones can each confirm an old screen. Only the first financial
 // snapshot is current; the second UUID must require a deliberate new review.
 a=await fresh(a);const one=payload(a,5),two=payload(a,7);
 assert.equal((await pay('registrar',one)).estado,'registrado');
 const review=await pay('registrar',two);assert.equal(review.estado,'revisar');assert.equal(review.reserva.abonado,55);assert.match(review.motivo,/saldo cambió/);
 assert.equal(await count('pagos_v15'),3);await role();
 a=await fresh(a);a=await edit('editar',{grupo:a.id,revision:a.revision,solicitud:crypto.randomUUID(),abonado:50,motivo:'SYNTHETIC restore original balance'});
 assert.equal((await pay('registrar',two)).estado,'revisar','Rejected UUID never becomes payable after a correction restores its old snapshot');
 await assert.rejects(adm('pagar',two),/saldo cambió/);
 assert.equal((await fresh(a)).abonado,50);assert.equal(await count('pagos_v15'),3);await role();

 const pending=payload(a,8);const beforeRead=await snapshot();const resolvedBefore=await count('cobros_solicitudes_v243');await role();
 await db.exec('begin read only');
 assert.equal((await pay('consultar',pending)).estado,'sin_confirmar');
 assert.equal((await pay('consultar',attempt)).estado,'registrado');
 assert.equal((await pay('consultar',two)).estado,'revisar');
 await db.exec('rollback');
 assert.deepEqual(await snapshot(),beforeRead);assert.equal(await count('cobros_solicitudes_v243'),resolvedBefore,'consultar must not even insert acknowledgment rows');await role();
 assert.equal((await pay('registrar',pending)).reserva.abonado,58);
 assert.equal((await pay('consultar',pending)).estado,'registrado','Same pending UUID remains recoverable after absent status');
 console.log('OK: same UUID collisions, stale phones, permanent review, read-only status and response-loss recovery');

 // Door access changes the reservation revision but not the financial snapshot.
 a=await fresh(a);const withoutFinancialChange=payload(a,2);const entry=a.entradas.find(t=>!t.responsable);
 await db.exec('reset role');const qr=(await db.query('select codigo from public.entradas where id=$1',[entry.id])).rows[0].codigo;await role('authenticated',door);
 assert.equal((await call('mgk_validar_auto',[qr,'entrada'])).estado,'VALIDA','Unpaid guests still enter and are counted');
 await role();assert.equal((await pay('registrar',withoutFinancialChange)).reserva.abonado,60,'Scanning an entry does not invalidate financial confirmation');
 const usedBefore=(await fresh(a)).entradas.find(t=>t.id===entry.id);assert.equal(usedBefore.utilizada,true);assert.equal(usedBefore.invitacion,entry.invitacion);
 const full=payload(await fresh(a),135,'transferencia');assert.equal((await pay('registrar',full)).reserva.pendiente,0);
 assert.equal((await pay('consultar',full)).estado,'registrado');
 const moneyBeforeCancel=await count('pagos_v15');await role();await adm('cancelar',{grupo:a.id,confirmar:'ELIMINAR'});
 const canceledAck=await pay('consultar',full);assert.equal(canceledAck.estado,'registrado');assert.equal(canceledAck.disponible,false,'A confirmed historical payment can be acknowledged after cancellation');
 const canceled=await pay('registrar',payload(canceledAck.reserva,1));assert.equal(canceled.estado,'revisar');assert.equal(canceled.disponible,false);
 assert.equal(await count('pagos_v15'),moneyBeforeCancel);await role();

 let source=await create('SYNTHETIC MERGED PAYMENT SOURCE'),destination=await create('SYNTHETIC MERGED PAYMENT DESTINATION');
 const sourceReceipt=payload(source,10);source=(await pay('registrar',sourceReceipt)).reserva;
 destination=await edit('fusionar',{grupo:destination.id,revision:destination.revision,solicitud:crypto.randomUUID(),origen:source.id,revision_origen:source.revision});
 const mergedAck=await pay('consultar',sourceReceipt);assert.equal(mergedAck.estado,'registrado');assert.equal(mergedAck.grupo,source.id);assert.equal(mergedAck.reserva.id,destination.id);assert.equal(mergedAck.disponible,false);
 assert.equal((await pay('registrar',sourceReceipt)).estado,'registrado','A merged historical receipt still acknowledges the original request');
 assert.equal((await pay('registrar',payload(source,1))).estado,'revisar','A merged source cannot receive a new payment');

 for(const change of [{importe:0},{importe:-1},{importe:1.001},{importe:'NaN'},{importe:'Infinity'},{metodo:'desconocido'},{total_esperado:'NaN'},{abonado_esperado:-1}])await assert.rejects(pay('registrar',{...payload(b),...change}),/inválidos/);
 await assert.rejects(pay('borrar',payload(b)),/Acción/);
 await assert.rejects(db.query('select * from mgk_private.cobros_solicitudes_v243'),/permission denied/);
 await assert.rejects(db.query("select mgk_private.v15_admin_pre_cobros_v243('listar_todas','{}')"),/permission denied/);
 await role('anon','');await assert.rejects(pay('consultar',pending),/permission denied/);
 await role('authenticated',door);await assert.rejects(pay('registrar',payload(b)),/Solo el jefe/);await assert.rejects(pay('consultar',pending),/Solo el jefe/);

 const secondAdmin=crypto.randomUUID();await db.exec('reset role');
 const ownLocal=(await db.query('select local_id from public.empleados where id=$1',[admin])).rows[0].local_id;
 await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'same-venue-synthetic@example.invalid',now())",[secondAdmin]);
 await db.query("insert into public.empleados(id,nombre,rol,activo,local_id) values($1,'SYNTHETIC OTHER ADMIN','administrador',true,$2)",[secondAdmin,ownLocal]);
 await db.query('insert into mgk_private.local_miembros(usuario,local_id) values($1,$2)',[secondAdmin,ownLocal]);await role('authenticated',secondAdmin);
 await assert.rejects(pay('consultar',pending),/incompatible/);await assert.rejects(adm('pagar',legacy),/incompatible/);
 const stranger=crypto.randomUUID();await db.exec('reset role');await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'other-venue-synthetic@example.invalid',now())",[stranger]);await role('authenticated',stranger);
 const other=await call('mgk_negocio',['crear',JSON.stringify({nombre:'SYNTHETIC OTHER VENUE',tema:'noche',solicitud:crypto.randomUUID()})]);
 await assert.rejects(pay('consultar',pending),/no autorizada/);await assert.rejects(pay('registrar',payload(b)),/no autorizada/);
 await role('authenticated',admin,other.actual.id);await assert.rejects(pay('consultar',pending),/local cambió/);
 await db.exec('reset role');
 const controls=(await db.query(`select c.relrowsecurity rls,
 has_table_privilege('authenticated','mgk_private.cobros_solicitudes_v243','SELECT') can_read,
 has_table_privilege('authenticated','mgk_private.cobros_solicitudes_v243','INSERT') can_write,
 has_function_privilege('anon','public.mgk_reserva_cobrar(text,jsonb)','EXECUTE') anon_call
 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='mgk_private' and c.relname='cobros_solicitudes_v243'`)).rows[0];
 assert.deepEqual(controls,{rls:true,can_read:false,can_write:false,anon_call:false});
 console.log('OK: QR/access unchanged, full-payment/cancellation recovery, amount validation, private RLS and account/role/venue isolation');
 const beforeSmoke=await snapshot(),attemptsBeforeSmoke=await count('cobros_solicitudes_v243');
 const smoke=await db.exec(readFileSync(new URL('./sql/smoke-v243-rollback.sql',import.meta.url),'utf8'));
 assert.match(smoke.flatMap(r=>r.rows||[]).at(-1).result,/transaction rolled back/);
 assert.deepEqual(await snapshot(),beforeSmoke);assert.equal(await count('cobros_solicitudes_v243'),attemptsBeforeSmoke);
 console.log('OK: exact V243 deployment smoke batch passed and rolled back every synthetic operation');
}finally{await db.close();}
