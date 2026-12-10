/* Independent V220 review: the real UI talks to real migrated SQL in PGlite.
 * Auth identities, messages and QR codes below are synthetic and local only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scripts=html.split('<script>')[1].split('</script>')[0]+'\n'+['locales.js','negocios.js','v15.js','mobile.js','compact.js','reservas-editar.js','envios.js'].map(file=>fs.readFileSync(path.join(root,file),'utf8')).join('\n');
const wait=()=>new Promise(resolve=>setTimeout(resolve,20));
const uuid=()=>crypto.randomUUID();
function noPublicPayments(data){
 for(const key of ['total','abonado','pendiente','token','revision','codigo_acceso'])assert.ok(!(key in data),'Public reservation omits '+key);
 for(const row of data.entradas||[])for(const key of ['invitacion','codigo','precio','pagada','telefono','invitado','puede_reactivar','puede_confirmar'])assert.ok(!(key in row),'Public rows omit '+key);
}
(async()=>{
 const {makeBusinessTestDb}=await import('./fixtures/business-test-db.mjs');
 const {db,admin,door,migrations}=await makeBusinessTestDb();
 const windows=[];let queue=Promise.resolve();
 const serial=fn=>{const task=queue.then(fn);queue=task.catch(()=>{});return task;};
 async function setRole(role,id=admin,header){
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers',$3,false)",[role==='anon'?'':id,JSON.stringify({sub:id,session_id:'independent-envios-'+id}),JSON.stringify(header?{'x-mgk-local':header}:{})]);
  await db.exec('set role '+role);
 }
 function call(role,id,name,p={},header){return serial(async()=>{
  await setRole(role,id,header);
  assert.match(name,/^mgk_[a-z0-9_]+$/);const entries=Object.entries(p);for(const [key] of entries)assert.match(key,/^p_[a-z0-9_]+$/);
  const sql='select public.'+name+'('+entries.map(([key],i)=>key+'=> $'+(i+1)).join(',')+') r';
  return (await db.query(sql,entries.map(([,value])=>typeof value==='object'?JSON.stringify(value):value))).rows[0].r;
 });}
 const owner=(name,p,header)=>call('authenticated',admin,name,p,header);
 const publicCall=(name,p)=>call('anon','',name,p);
 const reparto=(token,accion='ver',datos={})=>publicCall('mgk_v15_reparto',{p_token:token,p_accion:accion,p_datos:datos});
 const raw=sql=>serial(async()=>{await db.exec('reset role');return (await db.query(sql)).rows;});
 const rawTickets=ids=>serial(async()=>{await db.exec('reset role');return (await db.query('select * from public.entradas where id=any($1::uuid[]) order by id',[ids])).rows;});
 const identities=rows=>rows.map(t=>({id:t.id,codigo:t.codigo,invitacion:t.invitacion_v15,utilizada:t.utilizada,fecha_acceso:t.fecha_acceso,consumidas:t.consumiciones_utilizadas,ropero_utilizado:t.ropero_utilizado,anulada:t.anulada}));
 const originalFields=rows=>rows.map(t=>({...identities([t])[0],estado:t.estado_envio_v15,enviada:t.enviada,fecha_envio:t.fecha_envio,invitado:t.invitado_v15,telefono:t.telefono_v15,precio:t.precio,pagada:t.pagada}));
 const reservation=(nombre,total)=>({nombre,fecha:'2099-12-12',inicio:'22:00',fin:'05:00',copas:0,bebidas:total,precio_copas:30,precio_bebidas:15,num_copas:3,num_bebidas:2,anticipo:0,responsable_tipo:'bebidas',ropero:false,solicitud:uuid()});
 let main,source,other;
 try{
  for(const name of ['20261210134502_clave_privada_puestos_v190.sql','20261210151451_negocios_registro_v200.sql','20261210180712_modificar_reservas_v210.sql'])await db.exec(fs.readFileSync(new URL(name,migrations),'utf8'));
  main=await owner('mgk_v15_admin',{p_accion:'crear_fecha',p_datos:reservation('REVIEW MAIN',6)});
  source=await owner('mgk_v15_admin',{p_accion:'crear_fecha',p_datos:reservation('REVIEW SOURCE',3)});
  other=await owner('mgk_v15_admin',{p_accion:'crear_fecha',p_datos:reservation('REVIEW UNRELATED',2)});
  const target=main.entradas[2],used=main.entradas[1],historical=main.entradas[3],legacy=main.entradas[5],sourceOwn=source.entradas.find(t=>t.responsable),sourceGuest=source.entradas.find(t=>!t.responsable),mainOwn=main.entradas.find(t=>t.responsable),sourceIds=source.entradas.map(t=>t.id);
  await reparto(main.token,'repartir_una_vez',{entrada:used.id});
  await reparto(main.token,'repartir_una_vez',{entrada:historical.id});
  await reparto(main.token,'asignar',{entrada:main.entradas[4].id,nombre:'Invitado sintético',telefono:'600000001'});
  const usedCode=(await publicCall('mgk_v15_ticket',{p_token:used.invitacion})).codigo;
  assert.equal((await owner('mgk_validar_auto',{p_codigo:usedCode,p_accion:'entrada'})).estado,'VALIDA');
  main=await owner('mgk_reserva_editar',{p_accion:'ver',p_datos:{grupo:main.id}});
  main=await owner('mgk_reserva_editar',{p_accion:'fusionar',p_datos:{grupo:main.id,revision:main.revision,origen:source.id,revision_origen:source.revision,solicitud:uuid()}});
  const ids=[...main.entradas,...other.entradas].map(t=>t.id),beforeMigration=originalFields(await rawTickets(ids));
  await serial(async()=>{await db.exec('reset role');await db.exec(fs.readFileSync(new URL('20261210192944_seguimiento_envios_v220.sql',migrations),'utf8'));});
  assert.deepEqual(originalFields(await rawTickets(ids)),beforeMigration,'Migration does not guess failed sends or rewrite any existing QR, use, payment or sending field');
  const state=()=>owner('mgk_reserva_envios',{p_accion:'ver',p_datos:{grupo:main.id}});
  const row=async id=>(await state()).entradas.find(t=>t.id===id);
  const mutate=async(action,id,extra={})=>owner('mgk_reserva_envios',{p_accion:action,p_datos:{grupo:main.id,entrada:id,revision:(await row(id)).envio_revision,solicitud:uuid(),motivo:'Revisión aislada',...extra}});
  assert.equal((await row(historical.id)).envio_estado,'anterior');
  const publicMain=await reparto(main.token),publicSource=await reparto(source.token);
  noPublicPayments(publicMain);noPublicPayments(publicSource);
  assert.equal(publicMain.entradas.length,9);assert.equal(publicSource.entradas.length,3);
  assert.deepEqual(publicSource.entradas.map(t=>t.id).sort(),[...sourceIds].sort());
  assert.equal(publicSource.entrada_propia,sourceOwn.id);assert.equal(publicMain.entrada_propia,mainOwn.id);
  assert.equal((await reparto(source.token,'mi_entrada')).invitacion,sourceOwn.invitacion);
  for(const t of publicSource.entradas){const principal=publicMain.entradas.find(x=>x.id===t.id);assert.equal(t.numero_principal,principal.numero_publico);}
  await assert.rejects(reparto(source.token,'preparar_envio',{entrada:target.id,revision:(await row(target.id)).envio_revision,solicitud:uuid()}),/no modificable/);
  await assert.rejects(reparto(main.token,'preparar_envio',{entrada:sourceOwn.id,revision:(await row(sourceOwn.id)).envio_revision,solicitud:uuid()}),/personal/);
  const old=await reparto(main.token,'repartir_una_vez',{entrada:legacy.id});
  // The legacy channel flag may remain true for already-open V21 pages;
  // only the explicit state and database evidence describe actual sending.
  assert.equal(old.estado,'preparada');
  assert.equal((await rawTickets([legacy.id]))[0].enviada,false);
  assert.equal((await rawTickets([legacy.id]))[0].envio_confirmado_en_v220,null);
  await assert.rejects(reparto(main.token,'confirmar',{entrada:legacy.id}),/confirmación manual/);
  console.log('OK review: migration preservation, original/source link scopes, personal guards, ordinals and safe legacy prepare');

  async function render(kind,token){
   const errors=[],calls=[],virtualConsole=new VirtualConsole();
   virtualConsole.on('jsdomError',e=>{if(!/Not implemented: navigation/.test(e.message))errors.push(e.message);});
   const dom=new JSDOM(html,{url:'https://review.test/#'+kind+'='+token,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});windows.push(dom);
   const w=dom.window;
   Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});
   const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(obj,key)=>obj[key]||(()=>{})});
   w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
   w.qrcode=()=>({addData(){},make(){},getModuleCount:()=>21,isDark:()=>false});
   w.Html5Qrcode=class{async stop(){}clear(){}};
   Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{w.copied=text;}}});
   w.supabase={createClient:()=>({rpc:async(name,p)=>{
    calls.push({name,params:JSON.parse(JSON.stringify(p||{}))});
    assert.ok(['mgk_v15_reparto','mgk_v15_ticket','mgk_ropero_resguardo'].includes(name),'Public UI cannot request owner APIs');
    try{return {data:await publicCall(name,p),error:null};}catch(e){return {data:null,error:{message:e.message}};}
   }})};
   w.eval(scripts);
   for(let i=0;i<100&&!w.document.querySelector(kind==='grupo'?'.mgk-compact-entrada':'.mgk-entrada-individual img');i++)await wait();
   const panel=w.document.querySelector('main.panel');assert.ok(panel);
   assert.doesNotMatch(panel.textContent,/€|pendiente de pago|pagada|abonado|precio/i);
   return {dom,w,doc:w.document,panel,calls,check:()=>assert.deepEqual(errors,[])};
  }
  const app=await render('grupo',main.token);
  const card=()=>app.doc.querySelector('[data-entrada="'+target.id+'"]');
  const button=(host,label)=>[...host.querySelectorAll('button')].find(b=>b.textContent===label);
  const initialIdentity=identities(await rawTickets([target.id]));
  await button(card(),'Preparar envío').onclick();
  assert.equal((await rawTickets([target.id]))[0].estado_envio_v15,'preparado');
  assert.equal((await rawTickets([target.id]))[0].enviada,false);
  assert.match(app.panel.textContent,/0 envíos confirmados/);
  app.w.navigator.share=async()=>{const error=new Error('Cancelled');error.name='AbortError';throw error;};
  await button(card(),'Compartir').onclick();assert.match(card().textContent,/cancelado/);
  card().querySelector('a.whatsapp').click();await wait();
  await button(card(),'Instagram').onclick();assert.match(app.w.copied,/#entrada=/);
  await button(card(),'Copiar enlace').onclick();assert.ok(app.w.copied.endsWith('#entrada='+target.invitacion));
  const opened=await render('entrada',target.invitacion);assert.match(opened.panel.textContent,/ACCESO PERMITIDO/);opened.check();opened.dom.window.close();
  assert.equal(app.calls.filter(c=>c.params.p_accion==='confirmar_envio').length,0,'Opening channels, cancelling and viewing QR never sends a confirm RPC');
  assert.equal((await rawTickets([target.id]))[0].enviada,false);
  await button(card(),'Cerrar opciones').onclick();await button(card(),'Continuar envío').onclick();
  const beforeReset=await row(target.id);
  const reset={grupo:main.id,entrada:target.id,revision:beforeReset.envio_revision,solicitud:uuid(),motivo:'Intento interrumpido'};
  await owner('mgk_reserva_envios',{p_accion:'reactivar',p_datos:reset});
  await card().querySelector('[data-action=confirmar-envio]').onclick();
  assert.match(card().textContent,/cambió|Actualiza/i);
  assert.equal((await rawTickets([target.id]))[0].estado_envio_v15,'pendiente','An old page cannot confirm after owner reactivation');
  assert.deepEqual(identities(await rawTickets([target.id])),initialIdentity);
  await button(app.panel,'Actualizar estado').onclick();await button(card(),'Preparar envío').onclick();
  await card().querySelector('[data-action=confirmar-envio]').onclick();
  const confirmed=app.calls.filter(c=>c.params.p_accion==='confirmar_envio').at(-1);
  assert.equal((await row(target.id)).envio_confirmacion,'manual_publico');
  assert.match(app.panel.textContent,/1 envíos confirmados/);
  const retry=await publicCall(confirmed.name,confirmed.params);assert.equal(retry.estado,'confirmada');assert.ok(!('invitacion' in retry));
  await owner('mgk_reserva_envios',{p_accion:'reactivar',p_datos:reset});
  assert.equal((await row(target.id)).envio_estado,'confirmada','Replaying the earlier reset request cannot reset a later confirmation');
  await mutate('reactivar',target.id);
  await assert.rejects(publicCall(confirmed.name,confirmed.params),/intento|cambió/i,'Even the same confirm request ID must fail after its attempt was revoked');
  assert.equal((await rawTickets([target.id]))[0].estado_envio_v15,'pendiente');
  await button(app.panel,'Actualizar estado').onclick();await button(card(),'Preparar envío').onclick();await card().querySelector('[data-action=confirmar-envio]').onclick();
  const targetCode=(await rawTickets([target.id]))[0].codigo;
  assert.equal((await owner('mgk_validar_auto',{p_codigo:targetCode,p_accion:'entrada'})).estado,'VALIDA');
  await assert.rejects(mutate('reactivar',target.id),/utiliz/);
  assert.equal((await owner('mgk_validar_auto',{p_codigo:targetCode,p_accion:'entrada'})).estado,'DUPLICADA');
  await button(app.panel,'Actualizar estado').onclick();
  assert.match(app.panel.textContent,/1 envíos confirmados/,'Entering the venue does not erase manual-send history');
  assert.equal((await row(target.id)).envio_confirmacion,'manual_publico');
  assert.equal((await rawTickets([target.id]))[0].codigo,initialIdentity[0].codigo);
  assert.equal((await rawTickets([target.id]))[0].invitacion_v15,initialIdentity[0].invitacion);
  app.check();app.dom.window.close();
  const legacyIdentity=identities(await rawTickets([legacy.id]));
  await mutate('confirmar',legacy.id);
  assert.equal((await row(legacy.id)).envio_confirmacion,'manual_jefe');
  assert.equal((await row(legacy.id)).envio_estado,'confirmada');
  assert.deepEqual(identities(await rawTickets([legacy.id])),legacyIdentity,'Manual owner confirmation also preserves the existing QR and access state');
  console.log('OK review: real UI→SQL cancellation/open/copy privacy, explicit confirmation, stale attempts, idempotent retries and single-use QR');

  const sourceRow=(await reparto(source.token)).entradas.find(t=>t.id===sourceGuest.id);
  const sourcePrepared=await reparto(source.token,'preparar_envio',{entrada:sourceGuest.id,revision:sourceRow.envio_revision,solicitud:uuid()});
  const sourceConfirm={entrada:sourceGuest.id,revision:sourcePrepared.revision,preparacion:sourcePrepared.preparacion,solicitud:uuid()};
  await reparto(source.token,'confirmar_envio',sourceConfirm);await mutate('reactivar',sourceGuest.id);
  await assert.rejects(reparto(source.token,'confirmar_envio',sourceConfirm),/intento|cambió/i);
  const mainAfter=await reparto(main.token),sourceAfter=await reparto(source.token);noPublicPayments(mainAfter);noPublicPayments(sourceAfter);
  assert.equal(sourceAfter.entradas.length,3);assert.equal((await reparto(source.token,'mi_entrada')).invitacion,sourceOwn.invitacion);
  const payload={p_accion:'reactivar',p_datos:{grupo:main.id,entrada:sourceGuest.id,revision:(await row(sourceGuest.id)).envio_revision,solicitud:uuid(),motivo:'No autorizado'}};
  await assert.rejects(call('anon','','mgk_reserva_envios',payload),/permission denied/);
  await assert.rejects(call('authenticated',door,'mgk_reserva_envios',payload),/Solo el jefe/);
  await assert.rejects(call('authenticated',door,'mgk_reserva_envios',{p_accion:'ver',p_datos:{grupo:main.id}}),/Solo el jefe/);
  const buyer=uuid();await serial(async()=>{await db.exec('reset role');await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[buyer,'review-owner@example.invalid']);});
  const buyerVenue=await call('authenticated',buyer,'mgk_negocio',{p_accion:'crear',p_datos:{nombre:'REVIEW OTHER VENUE',tema:'noche',solicitud:uuid()}});
  await assert.rejects(call('authenticated',buyer,'mgk_reserva_envios',payload),/no autorizada/);
  await assert.rejects(call('authenticated',buyer,'mgk_reserva_envios',{p_accion:'ver',p_datos:{grupo:main.id}}),/no autorizada/);
  await assert.rejects(owner('mgk_reserva_envios',payload,buyerVenue.actual.id),/local cambió/);
  const sameVenueOther=other.entradas.find(t=>!t.responsable);
  await assert.rejects(owner('mgk_reserva_envios',{...payload,p_datos:{...payload.p_datos,entrada:sameVenueOther.id}}),/no disponible/);
  assert.equal((await rawTickets([used.id]))[0].utilizada,true);
  assert.equal((await rawTickets([historical.id]))[0].estado_envio_v15,'confirmado','Unselected historical entries remain untouched');
  assert.equal((await row(historical.id)).envio_estado,'anterior','Unselected legacy rows are not silently upgraded to manual confirmations');
  const privateRows=await raw('select count(*)::int n from mgk_private.envios_auditoria_v220');assert.ok(privateRows[0].n>0);
  await serial(async()=>{await setRole('authenticated',buyer);await assert.rejects(db.query('select * from mgk_private.envios_auditoria_v220'),/permission denied/);});
  console.log('OK review: alias reactivation, unchanged own links, no public payment/QR lists, staff/other-owner/stale-local denial and private audit');
 }finally{for(const dom of windows)dom.window.close();await queue;await db.close();}
})().catch(error=>{console.error(error);process.exit(1);});
