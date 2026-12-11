/* Isolated Postgres cancellation regressions. Never connects to a real project. */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';

const {db,admin,door,migrations}=await makeBusinessTestDb();
const migration='20261211095029_anular_entrada_individual_v244.sql';
for(const name of readdirSync(migrations).filter(n=>n.endsWith('.sql')&&n>'20261210134501_locales_aislados_v190.sql'&&n<migration).sort())await db.exec(readFileSync(new URL(name,migrations),'utf8'));
const call=async(fn,args)=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') r',args)).rows[0].r;
const adm=(action,data={})=>call('mgk_v15_admin',[action,JSON.stringify(data)]);
const edit=(action,data={})=>call('mgk_reserva_editar',[action,JSON.stringify(data)]);
const sends=(action,data={})=>call('mgk_reserva_envios',[action,JSON.stringify(data)]);
const pay=(action,data={})=>call('mgk_reserva_cobrar',[action,JSON.stringify(data)]);
const reparto=(token,action='ver',data={})=>call('mgk_v15_reparto',[token,action,JSON.stringify(data)]);
const receive=(token,action='ver',data={})=>call('mgk_ticket_recepcion',[token,action,JSON.stringify(data)]);
const ticket=token=>call('mgk_v15_ticket',[token]);
const scan=(code,action='entrada')=>call('mgk_validar_auto',[code,action]);
const role=async(name='authenticated',id=admin,header=null)=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers',$3,false)",[name==='anon'?'':id,JSON.stringify({sub:id,session_id:'cancel-v244-tests'}),JSON.stringify(header?{'x-mgk-local':header}:{})]);
 await db.exec('set role '+name);
};
const reservation=(nombre,copas=2,bebidas=1,abonado=0)=>({nombre,fecha:'2099-12-12',inicio:'01:30',fin:'06:00',copas,bebidas,precio_copas:30,precio_bebidas:15,num_copas:3,num_bebidas:2,anticipo:abonado,responsable_tipo:copas?'copas':'bebidas',solicitud:crypto.randomUUID()});
const create=(...args)=>adm('crear_fecha',reservation(...args));
const fresh=g=>edit('ver',{grupo:g.id});
const target=(g,n)=>g.entradas.find(t=>t.numero_paquete===n);
const preview=(g,t)=>edit('preparar_anulacion',{grupo:g.id,entrada:t.id});
const request=(g,t,more={})=>({grupo:g.id,entrada:t.id,revision:g.revision,solicitud:crypto.randomUUID(),motivo:'El invitado ha cancelado su asistencia',...more});
const write=(g,more={})=>({grupo:g.id,revision:g.revision,solicitud:crypto.randomUUID(),...more});
const add=g=>edit('anadir',write(g,{copas:0,bebidas:1,precio_copas:30,precio_bebidas:15,num_copas:3,num_bebidas:2}));
const raw=async(ids)=>{await db.exec('reset role');return (await db.query('select * from public.entradas where id=any($1::uuid[]) order by id',[ids])).rows;};
const snapshot=async()=>{await db.exec('reset role');return (await db.query(`select
 (select jsonb_agg(to_jsonb(g) order by id) from mgk_private.grupos_v15 g) grupos,
 (select jsonb_agg(to_jsonb(e) order by id) from public.eventos e) eventos,
 (select jsonb_agg(to_jsonb(t) order by id) from public.entradas t) entradas,
 (select jsonb_agg(to_jsonb(a) order by entrada_id) from public.accesos a) accesos,
 (select jsonb_agg(to_jsonb(p) order by solicitud) from mgk_private.pagos_v15 p) pagos,
 (select jsonb_agg(to_jsonb(n) order by entrada_id) from mgk_private.entrada_numeros_v240 n) numeros,
 (select jsonb_agg(to_jsonb(e) order by entrada_id) from mgk_private.entrega_actual_v240 e) entregas,
 (select jsonb_agg(to_jsonb(a) order by solicitud) from mgk_private.recepciones_auditoria_v240 a) recepciones,
 (select jsonb_agg(to_jsonb(a) order by solicitud) from mgk_private.envios_auditoria_v220 a) envios,
 (select jsonb_agg(to_jsonb(a) order by solicitud) from mgk_private.reserva_cambios_v210 a) cambios`)).rows[0];};
const blocked=async(g,t,pattern,refund=0)=>{
 const before=await snapshot();await role();g=await fresh(g);
 const p=await preview(g,t);assert.equal(p.puede_anular,false);assert.match(p.motivo_bloqueo,pattern);
 assert.deepEqual(p.despues,p.antes,'Blocked preview must never display another deduction');assert.equal(p.a_devolver,refund);
 await assert.rejects(edit('anular',request(g,t)),pattern);
 assert.deepEqual(await snapshot(),before,'Rejected cancellation must not alter any financial, ticket or audit row');await role();
};
try{
 await role();let lucia=await create('SYNTHETIC LUCIA',31,7,502.50);lucia=await add(lucia);
 const removed=target(lucia,39),used=target(lucia,2),acceptedOther=target(lucia,4);
 assert.equal(removed.precio,15);assert.equal(lucia.total,1050);
 // Receipt and already-used guests prove cancellation does not reset other QRs.
 await role('anon','');
 const sent=await reparto(lucia.token,'preparar_envio',{entrada:removed.id,revision:removed.envio_revision,solicitud:crypto.randomUUID()});
 await reparto(lucia.token,'confirmar_envio',{entrada:removed.id,revision:sent.revision,preparacion:sent.preparacion,solicitud:crypto.randomUUID()});
 const acceptance={entrega:sent.entrega,solicitud:crypto.randomUUID()};
 await receive(removed.invitacion,'aceptar',acceptance);
 const otherReceipt=await receive(acceptedOther.invitacion);await receive(acceptedOther.invitacion,'aceptar',{entrega:otherReceipt.entrega,solicitud:crypto.randomUUID()});
 const removedQR=(await ticket(removed.invitacion)).codigo,usedQR=(await ticket(used.invitacion)).codigo;
 await role();assert.equal((await scan(usedQR)).estado,'VALIDA');lucia=await fresh(lucia);
 const beforeMigration=await snapshot();await db.exec(readFileSync(new URL(migration,migrations),'utf8'));
 assert.deepEqual(await snapshot(),beforeMigration,'DDL must preserve all existing records');await role();
 const before=await snapshot();await role();
 await db.exec('begin read only');
 const p=await preview(lucia,removed),lookup=await edit('buscar_qr',{grupo:lucia.id,codigo:removedQR});
 await db.exec('rollback');
 assert.equal(p.puede_anular,true);assert.equal(p.motivo_bloqueo,null);assert.equal(p.importe,15);assert.equal(p.a_devolver,0);
 assert.deepEqual(p.antes,{personas:39,total:1050,abonado:502.5,pendiente:547.5});
 assert.deepEqual(p.despues,{personas:38,total:1035,abonado:502.5,pendiente:532.5});
 assert.equal(p.revision,p.reserva.revision);assert.equal(p.entrada.recepcion_estado,'aceptada');assert.equal(p.entrada.numero_paquete,39);
 assert.equal(lookup.entrada_id,removed.id);assert.equal(lookup.reserva.id,lucia.id);
 assert.deepEqual(await snapshot(),before,'Both discovery endpoints are strictly read-only, including receipts and access');await role();
 const attempt=request(lucia,removed),staleSecond=request(lucia,target(lucia,38));
 const oldPayment={grupo:lucia.id,solicitud:crypto.randomUUID(),importe:10,metodo:'efectivo',total_esperado:lucia.total,abonado_esperado:lucia.abonado};
 lucia=await edit('anular',attempt);
 assert.equal(lucia.entradas.length,39);assert.equal(lucia.entradas.filter(t=>!t.anulada).length,38);
 assert.equal(lucia.total,1035);assert.equal(lucia.abonado,502.5);assert.equal(lucia.pendiente,532.5);
 assert.equal(target(lucia,39).anulada,true);assert.equal(target(lucia,39).recepcion_estado,'aceptada');
 assert.equal(lucia.evento.aforo,39,'Cancellation does not rewrite physical capacity');
 const after=await snapshot();
 assert.deepEqual(after.entradas.filter(t=>t.id!==removed.id),before.entradas.filter(t=>t.id!==removed.id),'Every field of tickets 1–38 is preserved, including consumed/received/access fields');
 assert.deepEqual(after.entradas.find(t=>t.id===removed.id),{...before.entradas.find(t=>t.id===removed.id),anulada:true});
 for(const name of ['eventos','accesos','pagos','numeros','entregas','recepciones','envios'])assert.deepEqual(after[name],before[name],name+' remains intact');
 const audit=after.cambios.find(t=>t.solicitud===attempt.solicitud);
 assert.equal(audit.accion,'anular');assert.equal(audit.actor,admin);assert.equal(audit.ajuste_abonado,0);assert.equal(audit.datos.motivo,attempt.motivo);
 assert.equal(audit.antes.destino.total,1050);assert.equal(audit.despues.total,1035);assert.equal(audit.antes.numero_paquete,39);assert.equal(audit.despues.entrada.anulada,true);
 await role();
 assert.deepEqual(await edit('anular',attempt),lucia,'Lost response exact retry is acknowledged without subtracting twice');
 assert.deepEqual(await edit('anular',{...attempt,revision:lucia.revision}),lucia,'Revision is excluded from retry payload like the existing editor');
 for(const change of [{entrada:target(lucia,38).id},{motivo:'Otro motivo diferente'}])await assert.rejects(edit('anular',{...attempt,...change}),/Solicitud incompatible/);
 await assert.rejects(edit('anular',staleSecond),/reserva cambió/,'A second phone must review its stale full reservation snapshot');
 await blocked(lucia,removed,/ya está anulada/);
 assert.equal((await pay('registrar',oldPayment)).estado,'revisar','Old payment snapshot cannot charge the cancelled total');
 assert.equal((await edit('buscar_qr',{grupo:lucia.id,codigo:removedQR})).entrada_id,removed.id,'Owner may identify a cancelled QR without reactivating it');
 assert.equal((await scan(removedQR)).estado,'ANULADA');assert.equal((await scan(usedQR)).estado,'DUPLICADA');
 const doorGroup=(await call('mgk_puerta_reservas',[])).find(g=>g.id===lucia.id);
 assert.equal(doorGroup.total,38);assert.equal(doorGroup.accesos,1);
 await assert.rejects(sends('reactivar',{grupo:lucia.id,entrada:removed.id,revision:target(lucia,39).envio_revision,solicitud:crypto.randomUUID(),motivo:'Intento tras eliminar'}),/no disponible/);
 await role('anon','');
 assert.equal(await ticket(removed.invitacion),null,'Cancelled public invitation no longer returns a QR');
 await assert.rejects(receive(removed.invitacion,'aceptar',acceptance),/no disponible/);
 await assert.rejects(reparto(lucia.token,'preparar_envio',{entrada:removed.id,revision:target(lucia,39).envio_revision,solicitud:crypto.randomUUID()}),/no disponible/);
 const publicPack=await reparto(lucia.token);assert.equal(publicPack.entradas.find(t=>t.id===removed.id).anulada,true);
 assert.ok(!['total','abonado','pendiente'].some(k=>k in publicPack));
 assert.equal((await ticket(acceptedOther.invitacion)).codigo,before.entradas.find(t=>t.id===acceptedOther.id).codigo);
 await role();lucia=await fresh(lucia);lucia=await add(lucia);
 assert.equal(lucia.entradas.length,40);assert.equal(lucia.entradas.filter(t=>!t.anulada).length,39);
 assert.equal(target(lucia,39).id,removed.id);assert.equal(target(lucia,39).anulada,true);
 const added=target(lucia,40);assert.ok(added&&!added.anulada);assert.equal(added.precio,15);
 const addedQR=(await raw([added.id]))[0].codigo;await role('authenticated',door);
 assert.equal((await scan(addedQR)).estado,'VALIDA','New unpaid guest can enter');assert.equal((await scan(addedQR)).estado,'DUPLICADA');
 console.log('OK: public RPC/readonly lookup, accepted #039 cancellation, 39→38/1050→1035 with received 502.50, immutable other 38, idempotency, stale phones, public invalidation and next #040');

 await role();let guards=await create('SYNTHETIC GUARDS',5,1,0);
 await blocked(guards,target(guards,1),/responsable/);
 const fields=['utilizada=true','fecha_acceso=now()','consumiciones_utilizadas=1','ropero=true,ropero_utilizado=true'];
 for(let i=0;i<fields.length;i++){
  const row=target(guards,i+2);await db.exec('reset role');await db.query('update public.entradas set '+fields[i]+' where id=$1',[row.id]);await role();
  await blocked(guards,row,i<2?/registró un acceso/:i===2?/consumiciones/:/ropero/);
 }
 const logged=target(guards,6);await db.exec('reset role');await db.query('insert into public.accesos(entrada_id,empleado_id,fecha_acceso) values($1,$2,now())',[logged.id,admin]);await role();await blocked(guards,logged,/registró un acceso/);
 const fullyPaid=await create('SYNTHETIC FULLY PAID',1,1,45);
 await blocked(fullyPaid,target(fullyPaid,2),/dinero recibido/,15);
 await blocked(fullyPaid,target(fullyPaid,1),/responsable/,0);
 let exact=await create('SYNTHETIC BECOMES PAID',1,1,30);exact=await edit('anular',request(exact,target(exact,2)));
 assert.equal(exact.total,30);assert.equal(exact.abonado,30);assert.equal(exact.pendiente,0);
 assert.ok(exact.entradas.filter(t=>!t.anulada).every(t=>t.pagada));
 const ownRaw=(await raw([target(exact,1).id]))[0];assert.equal(ownRaw.pagada,true);
 await db.query("update public.eventos set fecha=now()-interval '1 hour',fecha_fin=now()+interval '1 hour' where id=$1",[exact.evento.id]);await role();
 assert.equal((await scan(ownRaw.codigo)).estado,'VALIDA');
 assert.equal((await scan(ownRaw.codigo,'consumicion')).estado,'VALIDA','Remaining active benefits unlock when received equals reduced total');
 let zero=await create('SYNTHETIC ZERO PRICE',0,2,0);zero=await edit('oferta',write(zero,{entradas:[target(zero,2).id],precio:0}));
 zero=await edit('anular',request(zero,target(zero,2)));assert.equal(zero.total,15);assert.equal(zero.entradas.filter(t=>!t.anulada).length,1);
 let stale=await create('SYNTHETIC STALE SCAN',2,1);const wanted=target(stale,2),staleCancel=request(stale,wanted);
 const wantedQR=(await raw([wanted.id]))[0].codigo;await role();assert.equal((await scan(wantedQR)).estado,'VALIDA');
 await assert.rejects(edit('anular',staleCancel),/reserva cambió/);await blocked(stale,wanted,/registró un acceso/);
 const closed=await create('SYNTHETIC CLOSED',1,1);await adm('cancelar',{grupo:closed.id,confirmar:'ELIMINAR'});await blocked(closed,target(closed,2),/no está disponible|no disponible/);
 console.log('OK: responsible, access flag/time/log, consumed, wardrobe, paid-money guard, exact settlement and scan/cancel interleavings');

 await role();const common=(await db.query("insert into public.eventos(nombre,fecha,fecha_fin,aforo,activo) values('SYNTHETIC SHARED','2099-12-20 18:00Z','2099-12-21 05:00Z',20,true) returning id")).rows[0].id;
 let sharedA=await adm('crear',{...reservation('SYNTHETIC SHARED A'),evento:common,ropero:false});const sharedB=await adm('crear',{...reservation('SYNTHETIC SHARED B'),evento:common,ropero:false});
 const bBefore=await fresh(sharedB);const beforeShared=await raw(sharedB.entradas.map(t=>t.id));await role();
 sharedA=await edit('anular',request(sharedA,target(sharedA,3)));assert.equal(sharedA.evento.aforo,20);
 assert.deepEqual(await fresh(sharedB),bBefore,'Other reservation under same event is unchanged');
 assert.deepEqual(await raw(sharedB.entradas.map(t=>t.id)),beforeShared);await role();
 let source=await create('SYNTHETIC SOURCE',0,2),dest=await create('SYNTHETIC DESTINATION',2,1);
 const sourceOwn=target(source,1),sourceGuest=target(source,2);
 const sourceRaw=await raw(source.entradas.map(t=>t.id));await role();
 dest=await edit('fusionar',write(dest,{origen:source.id,revision_origen:source.revision}));
 const beforeAlias=await raw(dest.entradas.filter(t=>t.id!==sourceOwn.id).map(t=>t.id));await role();
 dest=await edit('anular',request(dest,dest.entradas.find(t=>t.id===sourceOwn.id)));
 assert.equal(dest.entradas.filter(t=>t.responsable&&!t.anulada).length,1);
 assert.deepEqual(await raw(dest.entradas.filter(t=>t.id!==sourceOwn.id).map(t=>t.id)),beforeAlias);await role('anon','');
 const alias=await reparto(source.token);assert.deepEqual(alias.entradas.map(t=>t.id).sort(),[sourceOwn.id,sourceGuest.id].sort());
 assert.equal(alias.entradas.find(t=>t.id===sourceOwn.id).anulada,true);assert.equal(alias.entradas.find(t=>t.id===sourceGuest.id).anulada,false);
 await assert.rejects(reparto(source.token,'mi_entrada'),/No hay entrada personal disponible/);assert.equal(await ticket(sourceOwn.invitacion),null);
 assert.equal((await ticket(sourceGuest.invitacion)).codigo,sourceRaw.find(t=>t.id===sourceGuest.id).codigo);
 await role();assert.equal((await scan(sourceRaw.find(t=>t.id===sourceOwn.id).codigo)).estado,'ANULADA');
 assert.equal((await scan(sourceRaw.find(t=>t.id===sourceGuest.id).codigo)).estado,'VALIDA');
 console.log('OK: shared-event capacity/other reservation preserved; merged personal source alias cancelled without changing remaining audience or QR');

 await role();const safe=await create('SYNTHETIC ISOLATION'),foreign=await create('SYNTHETIC OTHER GROUP');
 const safeGuest=target(safe,2),safeQR=(await raw([safeGuest.id]))[0].codigo,foreignQR=(await raw([target(foreign,2).id]))[0].codigo;await role();
 for(const code of [foreignQR,crypto.randomUUID()])await assert.rejects(edit('buscar_qr',{grupo:safe.id,codigo:code}),/Este QR no pertenece a esta reserva/);
 await assert.rejects(preview(safe,target(foreign,2)),/no pertenece a esta reserva/);
 await assert.rejects(edit('anular',request(safe,target(foreign,2))),/no pertenece a esta reserva/);
 await assert.rejects(edit('anular',{...attempt,grupo:safe.id}),/Solicitud incompatible/);
 for(const motive of ['',null,'ab','a'.repeat(301)])await assert.rejects(edit('anular',request(safe,safeGuest,{motivo:motive})),/motivo/);
 await assert.rejects(edit('anular',request(safe,safeGuest,{solicitud:null})),/Solicitud necesaria/);
 await assert.rejects(edit('anular',request(safe,safeGuest,{revision:null})),/reserva cambió/);
 for(const sql of ["select mgk_private.reserva_anulacion_previa_v244($1,$2)","select mgk_private.reserva_editar_pre_anulacion_v244('ver',jsonb_build_object('grupo',$1::uuid,'entrada',$2::uuid))"])
  await assert.rejects(db.query(sql,[safe.id,safeGuest.id]),/permission denied/);
 await assert.rejects(db.query('select * from mgk_private.reserva_cambios_v210'),/permission denied/);
 for(const who of ['anon',door]){
  await role(who==='anon'?'anon':'authenticated',who==='anon'?'':who);
  for(const [action,data] of [['buscar_qr',{grupo:safe.id,codigo:safeQR}],['preparar_anulacion',{grupo:safe.id,entrada:safeGuest.id}],['anular',request(safe,safeGuest)]])
   await assert.rejects(edit(action,data),who==='anon'?/permission denied/:/Solo el jefe/);
 }
 await db.exec('reset role');const ownLocal=(await db.query('select local_id from public.empleados where id=$1',[admin])).rows[0].local_id;
 const secondAdmin=crypto.randomUUID();await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'same-venue-v244@example.invalid',now())",[secondAdmin]);
 await db.query("insert into public.empleados(id,nombre,rol,activo,local_id) values($1,'SYNTHETIC SECOND ADMIN','administrador',true,$2)",[secondAdmin,ownLocal]);await db.query('insert into mgk_private.local_miembros(usuario,local_id) values($1,$2)',[secondAdmin,ownLocal]);
 await role('authenticated',secondAdmin);await assert.rejects(edit('anular',attempt),/Solicitud incompatible/);
 const outsider=crypto.randomUUID();await db.exec('reset role');await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'other-venue-v244@example.invalid',now())",[outsider]);await role('authenticated',outsider);
 const other=await call('mgk_negocio',['crear',JSON.stringify({nombre:'SYNTHETIC OTHER VENUE V244',tema:'noche',solicitud:crypto.randomUUID()})]);
 const otherGroup=await create('SYNTHETIC OTHER VENUE GROUP'),otherQR=(await raw([target(otherGroup,2).id]))[0].codigo;await role('authenticated',outsider);
 for(const [action,data] of [['buscar_qr',{grupo:safe.id,codigo:safeQR}],['preparar_anulacion',{grupo:safe.id,entrada:safeGuest.id}],['anular',request(safe,safeGuest)]])await assert.rejects(edit(action,data),/no autorizada/);
 await role();await assert.rejects(edit('buscar_qr',{grupo:safe.id,codigo:otherQR}),/Este QR no pertenece a esta reserva/);
 await role('authenticated',admin,other.actual.id);await assert.rejects(preview(safe,safeGuest),/local cambió/);
 await db.exec('reset role');
 const controls=(await db.query(`select
 has_function_privilege('anon','public.mgk_reserva_editar(text,jsonb)','EXECUTE') anon_call,
 has_function_privilege('authenticated','public.mgk_reserva_editar(text,jsonb)','EXECUTE') owner_call,
 has_function_privilege('authenticated','mgk_private.reserva_editar_pre_anulacion_v244(text,jsonb)','EXECUTE') legacy_call,
 has_function_privilege('authenticated','mgk_private.reserva_anulacion_previa_v244(uuid,uuid)','EXECUTE') preview_call,
 (select prosecdef from pg_proc where oid='public.mgk_reserva_editar(text,jsonb)'::regprocedure) public_definer`)).rows[0];
 assert.deepEqual(controls,{anon_call:false,owner_call:true,legacy_call:false,preview_call:false,public_definer:false});
 console.log('OK: private helpers/audit denied; strict UUID/motive/revision, actor, role, venue, stale-local and other-reservation QR scope');
 const beforeSmoke=await snapshot();
 const smoke=await db.exec(readFileSync(new URL('./sql/smoke-v244-rollback.sql',import.meta.url),'utf8'));
 assert.match(smoke.flatMap(r=>r.rows||[]).at(-1).result,/transaction rolled back/);assert.deepEqual(await snapshot(),beforeSmoke);
 console.log('OK: exact V244 deployment smoke batch passed and rolled back every synthetic operation');
}finally{await db.close();}
