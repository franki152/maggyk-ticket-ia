import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {makeBusinessTestDb} from './fixtures/business-test-db.mjs';

const {db,admin,door,migrations}=await makeBusinessTestDb();
const upgrade=process.argv[2]||readdirSync(migrations).find(name=>name.endsWith('_v241.sql'));
assert.ok(upgrade,'Provide the V241 migration path, or add its timestamped file to supabase/migrations.');
const call=async(fn,args)=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') r',args)).rows[0].r;
const adm=(action,data={})=>call('mgk_v15_admin',[action,JSON.stringify(data)]);
const edit=(action,data={})=>call('mgk_reserva_editar',[action,JSON.stringify(data)]);
const sends=(action,data={})=>call('mgk_reserva_envios',[action,JSON.stringify(data)]);
const reparto=(token,action='ver',data={})=>call('mgk_v15_reparto',[token,action,JSON.stringify(data)]);
const ticket=token=>call('mgk_v15_ticket',[token]);
const receive=(token,action='ver',data={})=>call('mgk_ticket_recepcion',[token,action,JSON.stringify(data)]);
const role=async(name,id=admin,header=null)=>{
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers',$3,false)",[name==='anon'?'':id,JSON.stringify({sub:id,session_id:'number-tests'}),JSON.stringify(header?{'x-mgk-local':header}:{})]);
 await db.exec('set role '+name);
};
const reservation=(nombre,total)=>({nombre,fecha:'2099-12-12',inicio:'01:30',fin:'06:00',copas:total,bebidas:0,precio_copas:30,precio_bebidas:15,anticipo:0,responsable_tipo:'copas',solicitud:crypto.randomUUID()});
const prep=t=>({entrada:t.id,revision:t.envio_revision,solicitud:crypto.randomUUID()});
const withoutPresentation=value=>{
 if(Array.isArray(value))return value.map(withoutPresentation);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!['cliente','cliente_generado'].includes(key)).map(([key,item])=>[key,withoutPresentation(item)]));
 return value;
};
const snapshot=async()=>{
 await db.exec('reset role');
 const result={};
 for(const table of ['public.entradas','public.accesos','mgk_private.grupos_v15','mgk_private.entrega_actual_v240','mgk_private.entrada_numeros_v240','mgk_private.recepciones_auditoria_v240','mgk_private.envios_auditoria_v220']){
  result[table]=(await db.query('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),\'[]\'::jsonb) rows from '+table+' t')).rows[0].rows;
 }
 return result;
};
const permissions=async()=>{
 await db.exec('reset role');
 return (await db.query("select proname,pg_get_function_identity_arguments(p.oid) args,prosecdef,provolatile,proconfig,proacl::text acl from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='mgk_private' and proname in ('v15_detalle','v15_ticket','envio_mutar_v220','mgk_validar') order by proname")).rows;
};

try{
 for(const file of ['20261210134502_clave_privada_puestos_v190.sql','20261210151451_negocios_registro_v200.sql','20261210180712_modificar_reservas_v210.sql','20261210192944_seguimiento_envios_v220.sql','20261210200123_seguimiento_guardado_qr_v230.sql'])await db.exec(readFileSync(new URL(file,migrations),'utf8'));
 await role('authenticated');let group=await adm('crear_fecha',reservation('SINTETICA LUCIA',38));
 // Real legacy shape: 36 + 2 merged before V240, so the number table cannot
 // recover the source prefix from grupo_origen; the preserved alias can.
 let main=await adm('crear_fecha',reservation('LEGADA LUCIA',36));let source=await adm('crear_fecha',reservation('LEGADA LUCIA 2PX',2));
 const sourceToken=source.token,sourceIds=source.entradas.map(t=>t.id);
 main=await edit('ver',{grupo:main.id});source=await edit('ver',{grupo:source.id});
 main=await edit('fusionar',{grupo:main.id,revision:main.revision,origen:source.id,revision_origen:source.revision,solicitud:crypto.randomUUID()});
 await db.exec('reset role');await db.exec(readFileSync(new URL('20261210202443_recepcion_entradas_v240.sql',migrations),'utf8'));
 const legacyOrigin=(await db.query('select grupo_origen from mgk_private.entrada_numeros_v240 where entrada_id=any($1::uuid[])',[sourceIds])).rows;
 assert.ok(legacyOrigin.every(row=>row.grupo_origen===main.id),'The regression must use missing original-source provenance in the V240 number table');
 await role('authenticated');group=await sends('ver',{grupo:group.id});
 const byNumber=n=>group.entradas.find(t=>t.numero_paquete===n);
 const target=byNumber(20),named=byNumber(24),custom=byNumber(25),used=byNumber(26),own=byNumber(1);
 assert.equal(target.cliente,'SINTETICA LUCIA · 021','Fixture reproduces the reported contradictory number');
 await role('anon');let prepared=await reparto(group.token,'preparar_envio',prep(target));
 await reparto(group.token,'confirmar_envio',{entrada:target.id,revision:prepared.revision,preparacion:prepared.preparacion,solicitud:crypto.randomUUID()});
 await receive(target.invitacion,'aceptar',{entrega:prepared.entrega,solicitud:crypto.randomUUID()});
 await reparto(group.token,'asignar',{...prep(named),nombre:'Invitada real · 123',telefono:'600000001'});
 await db.exec('reset role');await db.query('update public.entradas set cliente=$1 where id=$2',['Mesa especial · 777',custom.id]);
 await role('anon');const usedCode=(await ticket(used.invitacion)).codigo;
 await role('authenticated',door);assert.equal((await call('mgk_validar_auto',[usedCode,'entrada'])).estado,'VALIDA');

 await role('authenticated');const beforeAdmin=await sends('ver',{grupo:group.id});
 await role('anon');const beforePublic=await reparto(group.token),beforeTicket=await ticket(target.invitacion);
 const beforeRows=await snapshot(),beforePermissions=await permissions();
 await db.exec(readFileSync(upgrade.startsWith('/')?upgrade:new URL(upgrade,migrations),'utf8'));
 assert.deepEqual(await snapshot(),beforeRows,'Projection migration must preserve every persisted ticket, QR, invitation, state, audit, payment and access field');
 assert.deepEqual(await permissions(),beforePermissions,'Existing function ACLs, execution authority, volatility and search_path remain unchanged');
 const helperAcl=(await db.query("select proname,prosecdef,has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('authenticated',p.oid,'execute') authenticated from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='mgk_private' and proname in ('entrada_rotulo_v241','entrada_cliente_generado_v241') order by proname")).rows;
 assert.equal(helperAcl.length,2);assert.ok(helperAcl.every(row=>!row.prosecdef&&!row.anon&&!row.authenticated));
 console.log('OK: projection-only migration preserves every stored row and existing security boundary; helpers are private invokers');

 await role('authenticated');group=await sends('ver',{grupo:group.id});
 assert.deepEqual(withoutPresentation(group),withoutPresentation(beforeAdmin));
 assert.deepEqual(group.entradas.map(t=>t.id),beforeAdmin.entradas.map(t=>t.id),'Legacy ordering must not change');
 assert.deepEqual(group.entradas.map(t=>t.numero_paquete).sort((a,b)=>a-b),Array.from({length:38},(_,i)=>i+1));
 assert.equal(group.entradas.find(t=>t.id===own.id).cliente,'SINTETICA LUCIA · 001');
 assert.equal(byNumber(20).cliente,'SINTETICA LUCIA · 020');assert.equal(byNumber(20).cliente_generado,true);
 assert.equal(byNumber(24).cliente,'SINTETICA LUCIA · 024','Admin list retains its pre-existing raw-client projection, not assigned guest names');
 assert.equal(byNumber(25).cliente,'Mesa especial · 777');assert.equal(byNumber(25).cliente_generado,false);
 await role('anon');const afterPublic=await reparto(group.token),afterTicket=await ticket(target.invitacion);
 assert.deepEqual(withoutPresentation(afterPublic),withoutPresentation(beforePublic));assert.deepEqual(withoutPresentation(afterTicket),withoutPresentation(beforeTicket));
 assert.equal(afterTicket.cliente,'SINTETICA LUCIA · 020');assert.equal(afterTicket.cliente_generado,true);assert.equal(afterTicket.codigo,beforeTicket.codigo);
 assert.ok(!JSON.stringify(afterPublic).includes('Invitada real · 123'),'Public package must not newly reveal assigned guest names');
 for(const row of afterPublic.entradas)assert.ok(!['telefono','invitado','precio','pagada','invitacion','recepcion_entrega'].some(key=>key in row));
 const namedTicket=await ticket(named.invitacion);assert.equal(namedTicket.cliente,'Invitada real · 123');assert.equal(namedTicket.cliente_generado,false,'A real guest name ending with digits must not be stripped');
 const namedRow=afterPublic.entradas.find(t=>t.id===named.id);
 prepared=await reparto(group.token,'preparar_envio',prep(namedRow));assert.equal(prepared.cliente,'Invitada real · 123');assert.equal(prepared.cliente_generado,false);
 const generatedRow=afterPublic.entradas.find(t=>t.numero_paquete===21);
 const generatedPrep=await reparto(group.token,'preparar_envio',prep(generatedRow));assert.equal(generatedPrep.cliente,'SINTETICA LUCIA · 021');assert.equal(generatedPrep.cliente_generado,true);assert.equal(generatedPrep.numero_paquete,21);
 const merged=await reparto(sourceToken);assert.deepEqual(merged.entradas.map(t=>t.id).sort(),sourceIds.sort());
 for(const row of merged.entradas){assert.equal(row.cliente,'LEGADA LUCIA · '+String(row.numero_paquete).padStart(3,'0'));assert.equal(row.cliente_generado,true);}
 const legacyPackage=await reparto(main.token);assert.equal(legacyPackage.entradas.length,38);
 for(const row of legacyPackage.entradas)assert.equal(row.cliente,'LEGADA LUCIA · '+String(row.numero_paquete).padStart(3,'0'));
 await role('authenticated');main=await edit('ver',{grupo:main.id});
 main=await edit('editar',{grupo:main.id,revision:main.revision,solicitud:crypto.randomUUID(),nombre:'LEGADA RENOMBRADA'});
 await role('anon');const renamedAlias=await reparto(sourceToken);
 for(const row of renamedAlias.entradas){assert.equal(row.cliente,'LEGADA RENOMBRADA · '+String(row.numero_paquete).padStart(3,'0'));assert.equal(row.cliente_generado,true);}
 console.log('OK: 001–038 stay fixed; every projected 020 matches its unchanged QR; named/custom clients stay intact, public privacy and source-link scope are preserved');
 console.log('OK: pre-V240 36 + 2 merge has 38 coherent labels, including old 2PX suffixes; source aliases still resolve correctly after destination renaming');

 await role('authenticated',door);
 const admission=await call('mgk_validar_auto',[afterTicket.codigo,'entrada']);
 assert.equal(admission.estado,'VALIDA');assert.equal(admission.cliente,'SINTETICA LUCIA · 020');assert.equal(admission.cliente_generado,true);assert.equal(admission.numero_paquete,20);assert.equal(admission.nombre_reserva,'SINTETICA LUCIA');
 assert.equal((await call('mgk_validar_auto',[afterTicket.codigo,'entrada'])).estado,'DUPLICADA');
 assert.equal((await call('mgk_validar_auto',[usedCode,'entrada'])).estado,'DUPLICADA','Previously used entry must remain used');
 await role('anon');await assert.rejects(call('mgk_validar_auto',[afterTicket.codigo,'entrada']),/Sin permiso|permission denied/);
 const outsider=crypto.randomUUID();await db.exec('reset role');await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[outsider,'number-test-other-owner@example.invalid']);
 await role('authenticated',outsider);await call('mgk_negocio',['crear',JSON.stringify({nombre:'OTRO LOCAL NUMERACION',tema:'noche',solicitud:crypto.randomUUID()})]);
 await assert.rejects(sends('ver',{grupo:group.id}),/no autorizada/);
 assert.equal((await call('mgk_validar_auto',[afterTicket.codigo,'entrada'])).estado,'NO_EXISTE');
 console.log('OK: door labels match the package; QR remains one-use; anonymous and other-venue access remain denied');
}finally{await db.close();}
