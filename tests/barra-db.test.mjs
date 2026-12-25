// Base local aislada. No conecta con el servicio de producción.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';

const {db,admin,door,migrations}=await makeBusinessTestDb();
const id=()=>crypto.randomUUID();
const role=async(name='authenticated',uid=admin)=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers','{}',false)",
  [name==='anon'?'':uid,JSON.stringify({sub:uid,session_id:'barra-v261'})]);
 await db.exec('set role '+name);
};
const call=async(name,...args)=>(await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') r',args)).rows[0].r;
const adm=(action,data={})=>call('mgk_v15_admin',action,JSON.stringify(data));
const edit=(action,g,data={})=>call('mgk_reserva_editar',action,JSON.stringify({grupo:g.id,revision:g.revision,solicitud:id(),...data}));
const ticket=t=>call('mgk_v15_ticket',t.invitacion);
const scan=(codigo,action='entrada')=>call('mgk_validar_auto',codigo,action);
const active=async(g,elapsed)=>{
 await db.exec('reset role');
 await db.query("update public.eventos set fecha=now()-make_interval(mins=>$2),fecha_fin=now()+interval '3 hours' where id=$1",[g.evento.id,elapsed]);
 await role('authenticated',door);
};
try{
 const files=readdirSync(migrations).filter(f=>f.endsWith('.sql')&&f>'20261210134501_locales_aislados_v190.sql').sort();
 const migration=files.find(f=>f.endsWith('barra_libre_v261.sql'));
 for(const f of files.filter(f=>f<migration))await db.exec(readFileSync(new URL(f,migrations),'utf8'));
 // ADDITIONAL_FIXTURE
 await role();
 const fecha={fecha:'2099-12-27',inicio:'22:30',fin:'03:00',anticipo:0};
 const traditional={...fecha,nombre:'Normal',copas:1,bebidas:1,precio_copas:25,precio_bebidas:15,responsable_tipo:'copas',solicitud:id()};
 const original=await adm('crear_fecha',traditional);
 const before=await ticket(original.entradas[0]);
 await db.exec('reset role');
 await db.exec('begin;\n'+readFileSync(new URL(migration,migrations),'utf8')+'\ncommit;');
 await role();
 assert.deepEqual(await edit('ver',original),original);
 assert.deepEqual(await ticket(original.entradas[0]),before);
 const base={...fecha,nombre:'Noche de prueba',personas:3,precio_barra_libre:47.25,barra_libre_minutos:135,anticipo:100,solicitud:id()};
 const create=(changes={})=>adm('crear_barra',{...base,...changes});
 await assert.rejects(create({solicitud:traditional.solicitud}),/incompatible/);
 for(const bad of [{personas:0},{personas:101},{barra_libre_minutos:0},{barra_libre_minutos:271},{precio_barra_libre:-1},{precio_barra_libre:12.123},{anticipo:145},{bebidas:2},{iva_tipo:5}]){
  await assert.rejects(create(bad));
 }
 assert.equal((await adm('listar_todas')).length,1);
 await role('authenticated',door);await assert.rejects(create(),/permiso/i);
 await role('anon');await assert.rejects(create(),/permission denied/);
 await assert.rejects(db.exec('select * from mgk_private.barra_libre_v261'),/permission denied/);
 await role();
 let g=await create();
 assert.deepEqual(g,await create());
 await assert.rejects(create({precio_barra_libre:55}),/incompatible/);
 assert.equal(g.total,141.75);assert.equal(g.pendiente,41.75);
 assert.equal(g.barra_libre_minutos,135);assert.equal(g.entradas.length,3);
 assert.equal(g.entradas.filter(t=>t.responsable).length,1);
 assert.ok(g.entradas.every(t=>t.tipo_consumo==='barra_libre'&&t.barra_libre_minutos===135&&t.consumiciones===0&&t.precio===47.25));
 assert.deepEqual((await adm('listar_todas')).find(x=>x.id===g.id),g);
 const first=g.entradas[0],pass=await ticket(first);
 await role('anon');
 assert.equal(pass.tipo_consumo,'barra_libre');assert.equal(pass.barra_libre_minutos,135);
 assert.deepEqual(await ticket(first),pass);
 const pub=await call('mgk_v15_reparto',g.token,'ver','{}');
 for(const item of [pass,pub,...pub.entradas]){
  assert.equal(item.barra_libre_minutos,135);
  for(const key of ['precio','total','abonado','pendiente','solicitud_original','precio_barra_libre','base_imponible'])assert.ok(!(key in item));
 }
 await role();
 await assert.rejects(edit('editar',g,{...fecha,nombre:g.nombre,fin:'23:30'}),/duración/);
 await assert.rejects(edit('oferta',g,{entradas:[first.id],consumiciones:1}),/barra libre/i);
 await assert.rejects(edit('fusionar',original,{origen:g.id,revision_origen:g.revision}),/modalidad/);
 await assert.rejects(edit('fusionar',g,{origen:original.id,revision_origen:original.revision}),/modalidad/);
 const addition={copas:0,bebidas:1,num_copas:3,num_bebidas:1,precio_copas:0,precio_bebidas:50,ropero:false,solicitud:id()};
 await assert.rejects(edit('anadir',g,addition),/modalidad/);
 addition.barra_libre_minutos=135;
 const extended=await edit('anadir',g,addition);
 assert.deepEqual(await edit('anadir',g,addition),extended);
 assert.equal(extended.entradas.length,4);assert.equal(extended.total,191.75);
 assert.ok(extended.entradas.every(t=>t.consumiciones===0&&t.barra_libre_minutos===135));
 g=await edit('oferta',extended,{entradas:[first.id],precio:47.50,ropero:true});
 assert.equal(g.total,192);assert.equal((await ticket(first)).codigo,pass.codigo);
 await active(g,10);
 const pending=await scan(pass.codigo);
 assert.equal(pending.estado,'VALIDA');assert.equal(pending.pendiente,92);assert.equal(pending.barra_libre_minutos,135);
 assert.equal((await scan(pass.codigo)).estado,'DUPLICADA');
 assert.equal((await scan(pass.codigo,'consumicion')).estado,'PENDIENTE_PAGO');
 await role();await adm('pagar',{grupo:g.id,solicitud:id(),metodo:'efectivo',importe:92});
 const second=await ticket(g.entradas[1]);
 await role('authenticated',door);
 assert.equal((await scan(second.codigo,'consumicion')).estado,'SIN_ACCESO');
 const access=await scan(second.codigo);
 assert.equal(access.estado,'VALIDA');assert.equal(access.barra_estado,'activa');assert.equal(access.pendiente,0);
 for(let i=0;i<5;i++){
  const drink=await scan(second.codigo,'consumicion');
  assert.equal(drink.estado,'VALIDA');assert.equal(drink.restantes,null);
 }
 assert.equal((await scan(pass.codigo,'ropero')).estado,'VALIDA');
 assert.equal((await scan(pass.codigo,'ropero')).estado,'SIN_ROPERO');
 await active(g,135);assert.equal((await scan(second.codigo,'consumicion')).estado,'FUERA_HORARIO');
 await active(g,-5);assert.equal((await scan(second.codigo,'consumicion')).estado,'FUERA_HORARIO');
 await db.exec('reset role');
 assert.equal((await db.query('select sum(consumiciones_utilizadas)::int n from public.entradas where grupo_v15=$1',[g.id])).rows[0].n,0);
 await role();assert.deepEqual(await ticket(original.entradas[0]),before);
 // ADDITIONAL_TESTS
 console.log('OK: V261 · reservas, reintentos, pagos, admisión, horarios, barra sin descuentos, privacidad y compatibilidad V260');
}finally{await db.close();}
