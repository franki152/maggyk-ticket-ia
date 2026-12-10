/* Integration regression for adding just one beverage ticket to an issued pack.
 * Uses an isolated in-memory PostgreSQL database; never calls production. */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';

const {db,admin,door,migrations}=await makeBusinessTestDb();
const call=async(fn,args)=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') r',args)).rows[0].r;
const adm=(action,data={})=>call('mgk_v15_admin',[action,JSON.stringify(data)]);
const edit=(action,data={})=>call('mgk_reserva_editar',[action,JSON.stringify(data)]);
const reparto=(token,action='ver',data={})=>call('mgk_v15_reparto',[token,action,JSON.stringify(data)]);
const receive=(token,action='ver',data={})=>call('mgk_ticket_recepcion',[token,action,JSON.stringify(data)]);
const ticket=token=>call('mgk_v15_ticket',[token]);
const role=async(name,id=admin)=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers','{}',false)",[name==='anon'?'':id,JSON.stringify({sub:id,session_id:'single-category-v242'})]);
 await db.exec('set role '+name);
};
const write=(g,data={})=>({grupo:g.id,revision:g.revision,solicitud:crypto.randomUUID(),...data});
const snapshot=async(ids)=>{
 await db.exec('reset role');
 const result={};
 for(const [table,column] of [['public.entradas','id'],['public.accesos','entrada_id'],['mgk_private.entrega_actual_v240','entrada_id'],['mgk_private.entrada_numeros_v240','entrada_id'],['mgk_private.recepciones_auditoria_v240','entrada_id'],['mgk_private.envios_auditoria_v220','entrada_id']]){
  result[table]=(await db.query('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),\'[]\'::jsonb) rows from '+table+' t where '+column+'=any($1::uuid[])',[ids])).rows[0].rows;
 }
 result.payments=(await db.query("select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) rows from mgk_private.pagos_v15 t")).rows[0].rows;
 return result;
};

try{
 for(const name of readdirSync(migrations).filter(name=>name.endsWith('.sql')&&name>'20261210134501_locales_aislados_v190.sql').sort())await db.exec(readFileSync(new URL(name,migrations),'utf8'));
 await role('authenticated');
 let g=await adm('crear_fecha',{nombre:'PAQUETE SINTETICO V242',fecha:'2099-12-12',inicio:'01:30',fin:'06:00',copas:2,bebidas:2,num_copas:3,num_bebidas:2,precio_copas:30,precio_bebidas:15,anticipo:15,responsable_tipo:'copas',solicitud:crypto.randomUUID()});
 const ids=g.entradas.map(t=>t.id),owner=g.entradas.find(t=>t.responsable),guests=g.entradas.filter(t=>!t.responsable),token=g.token;
 assert.equal(owner.numero_paquete,1);
 await role('anon');
 const preparation=await reparto(token,'preparar_envio',{entrada:guests[0].id,revision:guests[0].envio_revision,solicitud:crypto.randomUUID()});
 await reparto(token,'confirmar_envio',{entrada:guests[0].id,revision:preparation.revision,preparacion:preparation.preparacion,solicitud:crypto.randomUUID()});
 const acceptance=await receive(guests[0].invitacion,'aceptar',{entrega:preparation.entrega,solicitud:crypto.randomUUID()});
 const usedCode=(await ticket(guests[1].invitacion)).codigo;
 await role('authenticated',door);assert.equal((await call('mgk_validar_auto',[usedCode,'entrada'])).estado,'VALIDA');
 await role('authenticated');g=await edit('ver',{grupo:g.id});
 const before=await snapshot(ids),numbers=new Map(g.entradas.map(t=>[t.id,t.numero_paquete]));
 await role('authenticated');
 const onlyBeverage=write(g,{copas:0,bebidas:1,num_copas:3,num_bebidas:2,precio_copas:0,precio_bebidas:15,ropero:false});
 g=await edit('anadir',onlyBeverage);
 assert.equal(g.entradas.length,5,'Adds exactly one ticket');
 assert.equal(g.token,token,'The existing pack link is preserved');
 assert.equal(g.total,105);assert.equal(g.abonado,15);assert.equal(g.pendiente,90);assert.equal(g.evento.aforo,5);
 assert.deepEqual(g.entradas.filter(t=>t.responsable).map(t=>[t.id,t.numero_paquete]),[[owner.id,1]],'No extra responsible ticket');
 for(const t of g.entradas.filter(t=>ids.includes(t.id)))assert.equal(t.numero_paquete,numbers.get(t.id));
 const added=g.entradas.find(t=>!ids.includes(t.id));
 assert.equal(added.tipo_consumo,'bebidas');assert.equal(added.consumiciones,2);assert.equal(added.precio,15);assert.equal(added.numero_paquete,5);assert.equal(added.responsable,false);
 assert.equal(g.entradas.find(t=>t.id===guests[0].id).recepcion_aceptada_en,acceptance.aceptada_en);
 const repeated=await edit('anadir',onlyBeverage);
 assert.deepEqual(repeated.entradas.map(t=>t.id).sort(),g.entradas.map(t=>t.id).sort(),'Lost-response retry does not create another QR');
 assert.equal(repeated.total,105);assert.equal(repeated.abonado,15);
 assert.deepEqual(await snapshot(ids),before,'All pre-existing ticket fields, QR identities, numbers, receipts, accesses and payments are unchanged');
 await role('authenticated');
 await assert.rejects(edit('anadir',{...onlyBeverage,bebidas:2}),/Solicitud incompatible/,'One request ID cannot be reused for a different addition');
 for(const changes of [{copas:0,bebidas:0},{copas:-1,bebidas:1},{copas:0,bebidas:1.5}]){
  await assert.rejects(edit('anadir',write(g,{...onlyBeverage,...changes,revision:g.revision,solicitud:crypto.randomUUID()})));
  assert.equal((await edit('ver',{grupo:g.id})).entradas.length,5,'Rejected quantities cannot partially add entries');
 }
 console.log('OK: exactly one €15/two-beverage QR, unused category price zero, stable issued pack/numbers/responsible, retry idempotency and complete historical preservation');

 // The symmetric zero-beverage case uses the same server contract.
 const onlyCopas=write(g,{copas:1,bebidas:0,num_copas:2,num_bebidas:2,precio_copas:25,precio_bebidas:0,ropero:true});
 g=await edit('anadir',onlyCopas);
 const copas=g.entradas.find(t=>!ids.includes(t.id)&&t.id!==added.id);
 assert.equal(g.entradas.length,6);assert.equal(g.total,130);assert.equal(g.abonado,15);assert.equal(g.pendiente,115);
 assert.equal(copas.tipo_consumo,'copas');assert.equal(copas.consumiciones,2);assert.equal(copas.precio,25);assert.equal(copas.ropero,true);assert.equal(copas.numero_paquete,6);
 assert.equal((await edit('anadir',onlyCopas)).entradas.length,6);
 assert.deepEqual(await snapshot(ids),before);

 await role('anon');
 const publicPack=await reparto(token);
 assert.equal(publicPack.entradas.length,6);assert.equal(publicPack.entrada_propia,owner.id);
 assert.ok(!['total','abonado','pendiente','token'].some(key=>key in publicPack));
 for(const t of publicPack.entradas)assert.ok(!['precio','pagada','invitacion','recepcion_entrega'].some(key=>key in t));
 const newTicket=await ticket(added.invitacion);
 assert.equal(newTicket.numero_paquete,5);assert.equal(newTicket.consumiciones,2);assert.ok(!('pagada' in newTicket));
 await role('authenticated',door);
 assert.equal((await call('mgk_validar_auto',[newTicket.codigo,'entrada'])).estado,'VALIDA','The new QR admits despite unpaid reservation');
 assert.equal((await call('mgk_validar_auto',[newTicket.codigo,'entrada'])).estado,'DUPLICADA','The same QR still admits once only');
 assert.equal((await call('mgk_validar_auto',[usedCode,'entrada'])).estado,'DUPLICADA','Adding people never restores an old used QR');
 console.log('OK: symmetric copas-only addition, public payment privacy and unpaid single-use admission for the new QR');
}finally{await db.close();}
