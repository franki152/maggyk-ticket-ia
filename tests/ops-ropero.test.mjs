/* Real PostgreSQL functions in PGlite; no live data or external requests. */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';
const {db,admin,migrations}=await makeBusinessTestDb();
const call=async(name,args)=>(await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') r',args)).rows[0].r;
const ropa=(action,data={})=>call('mgk_ropero_operar',[action,JSON.stringify(data)]);
const role=async name=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers','{}',false)",[name==='anon'?'':admin,JSON.stringify({sub:admin,session_id:'ops-ropero-tests'})]);
 await db.exec('set role '+name);
};
try{
 const all=readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort(),tenant=all.find(f=>f.endsWith('_locales_aislados_v190.sql'));
 for(const f of all.filter(f=>f>tenant))await db.exec(readFileSync(new URL(f,migrations),'utf8'));
 await role('authenticated');
 const request={percha:12,tipo:'Abrigo',solicitud:crypto.randomUUID()},first=await ropa('guardar',request);
 assert.deepEqual(await ropa('guardar',request),first,'Lost save response can be recovered with the same request');
 assert.equal((await ropa('listar')).filter(t=>t.percha===12).length,1);
 await assert.rejects(ropa('guardar',{...request,tipo:'Bolso'}),/incompatible/);
 await assert.rejects(ropa('guardar',{...request,solicitud:crypto.randomUUID()}),/ocupada/);
 assert.equal((await ropa('entregar',{codigo:first.codigo})).entregada,true);
 await assert.rejects(ropa('entregar',{codigo:first.codigo}),/ya fue entregada/);
 const retried=await ropa('guardar',request);assert.equal(retried.codigo,first.codigo);assert.equal(retried.entregada,true,'An old save retry never resurrects a delivered garment');

 const current=await ropa('guardar',{...request,solicitud:crypto.randomUUID()});
 assert.notEqual(current.codigo,first.codigo);assert.notEqual(current.creada,first.creada);
 await assert.rejects(ropa('entregar',{codigo:first.codigo}),/ya fue entregada/);
 assert.equal((await ropa('consultar',{codigo:current.codigo})).entregada,false,'Old receipt cannot deliver a new garment on the same hanger');
 const last=await ropa('guardar',{percha:200,tipo:'Bolso',solicitud:crypto.randomUUID()});
 await assert.rejects(ropa('guardar',{percha:201,tipo:'Abrigo',solicitud:crypto.randomUUID()}),/Datos inválidos/);
 await assert.rejects(ropa('liberar',{perchas:[{percha:first.percha,creada:first.creada},{percha:last.percha,creada:last.creada}]}),/selección cambió/);
 assert.equal((await ropa('consultar',{codigo:last.codigo})).entregada,false,'A stale bulk selection rolls back the entire release');
 assert.equal((await ropa('consultar',{codigo:current.codigo})).entregada,false);
 assert.equal((await ropa('liberar',{perchas:[{percha:current.percha,creada:current.creada},{percha:last.percha,creada:last.creada}]})).liberadas,2);
 assert.equal((await ropa('listar')).length,0);
 await assert.rejects(ropa('entregar',{codigo:current.codigo}),/ya fue entregada/);

 await role('anon');
 await assert.rejects(ropa('listar'),/permission denied|Sin permiso/);
 await assert.rejects(ropa('entregar',{codigo:last.codigo}),/permission denied|Sin permiso/);
 const publicReceipt=await call('mgk_ropero_resguardo',[last.codigo]);
 assert.equal(publicReceipt.entregada,true);
 assert.equal(publicReceipt.percha,200);
 for(const field of ['codigo','guardada_por','entregada_por','solicitud'])assert.equal(field in publicReceipt,false);
 console.log('OK: ropero con todas las migraciones, reintento sin duplicado, entrega única, percha reutilizada segura, liberación atómica y resguardo privado');
}finally{await db.close();}
