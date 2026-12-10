/* V240 independent review: public UI uses the real migrated database.
 * Every identity and ticket is synthetic. External messaging is stubbed. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scriptFiles=['locales.js','negocios.js','recepcion.js','v15.js','mobile.js','compact.js','reservas-editar.js','envios.js'];
const scripts=html.split('<script>')[1].split('</script>')[0]+'\n'+scriptFiles.map(file=>fs.readFileSync(path.join(root,file),'utf8')).join('\n');
const wait=()=>new Promise(resolve=>setTimeout(resolve,15)),uuid=()=>crypto.randomUUID();
function noPublicPayments(data){
 for(const key of ['total','abonado','pendiente','token','revision','codigo_acceso'])assert.ok(!(key in data),'Public reservation omits '+key);
 for(const row of data.entradas||[])for(const key of ['invitacion','codigo','precio','pagada','telefono','invitado','puede_reactivar','puede_confirmar','recepcion_entrega'])assert.ok(!(key in row),'Public rows omit '+key);
}
const identity=t=>({id:t.id,codigo:t.codigo,invitacion:t.invitacion_v15,utilizada:t.utilizada,fecha_acceso:t.fecha_acceso,consumidas:t.consumiciones_utilizadas,ropero_utilizado:t.ropero_utilizado,anulada:t.anulada,responsable:t.responsable_v16});
(async()=>{
 const {makeBusinessTestDb}=await import('./fixtures/business-test-db.mjs');
 const {db,admin,door,migrations}=await makeBusinessTestDb(),windows=[];let queue=Promise.resolve();
 const serial=fn=>{const task=queue.then(fn);queue=task.catch(()=>{});return task;};
 async function setRole(role,id=admin,header){
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false),set_config('request.headers',$3,false)",[role==='anon'?'':id,JSON.stringify({sub:id,session_id:'receipt-review-'+id}),JSON.stringify(header?{'x-mgk-local':header}:{})]);
  await db.exec('set role '+role);
 }
 function call(role,id,name,p={},header){return serial(async()=>{
  await setRole(role,id,header);assert.match(name,/^mgk_[a-z0-9_]+$/);
  const entries=Object.entries(p);for(const [key] of entries)assert.match(key,/^p_[a-z0-9_]+$/);
  const sql='select public.'+name+'('+entries.map(([key],i)=>key+'=> $'+(i+1)).join(',')+') r';
  return (await db.query(sql,entries.map(([,value])=>typeof value==='object'?JSON.stringify(value):value))).rows[0].r;
 });}
 const owner=(name,p,header)=>call('authenticated',admin,name,p,header),pub=(name,p)=>call('anon','',name,p);
 const reparto=(token,accion='ver',datos={})=>pub('mgk_v15_reparto',{p_token:token,p_accion:accion,p_datos:datos});
 const receipt=(token,accion,datos={})=>pub('mgk_ticket_recepcion',{p_token:token,p_accion:accion,p_datos:datos});
 const rawTickets=ids=>serial(async()=>{await db.exec('reset role');return (await db.query('select * from public.entradas where id=any($1::uuid[]) order by id',[ids])).rows;});
 const raw=async(sql,args=[])=>serial(async()=>{await db.exec('reset role');return (await db.query(sql,args)).rows;});
 const reservation=(nombre,total)=>({nombre,fecha:'2099-12-12',inicio:'22:00',fin:'05:00',copas:0,bebidas:total,precio_copas:30,precio_bebidas:15,num_copas:3,num_bebidas:2,anticipo:0,responsable_tipo:'bebidas',ropero:false,solicitud:uuid()});
 async function render(hash,{failAcceptanceResponse=false}={}){
  const errors=[],calls=[],virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',e=>{if(!/Not implemented: navigation/.test(e.message))errors.push(e.message);});
  const dom=new JSDOM(html,{url:'https://receipt-review.test/'+hash,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});windows.push(dom);const w=dom.window;
  Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(obj,key)=>obj[key]||(()=>{})});
  w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
  w.qrcode=()=>({addData(){},make(){},getModuleCount:()=>21,isDark:()=>false});w.Html5Qrcode=class{async stop(){}clear(){}};
  Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{w.copied=text;}}});
  w.supabase={createClient:()=>({rpc:async(name,p)=>{
   calls.push({name,params:JSON.parse(JSON.stringify(p||{}))});
   assert.ok(['mgk_v15_reparto','mgk_v15_ticket','mgk_ticket_recepcion','mgk_ticket_guardado','mgk_ropero_resguardo'].includes(name),'Public UI cannot request owner APIs');
   try{const data=await pub(name,p);if(failAcceptanceResponse&&name==='mgk_ticket_recepcion'&&p.p_accion==='aceptar'){failAcceptanceResponse=false;return {data:null,error:{message:'Conexión interrumpida después de confirmar'}};}return {data,error:null};}
   catch(e){return {data:null,error:{message:e.message}};}
  }})};
  w.eval(scripts+'\nwindow.__reviewOwnerConfigure=()=>{rolActual="admin";menu.hidden=false;cliente={rpc:(name,p)=>window.reviewOwnerRpc(name,p)};};');
  for(let i=0;i<200;i++){const panel=w.document.querySelector('main.panel');if(panel&&!/Comprobando|Consultando/.test(panel.textContent)&&panel.textContent.length>50)break;await wait();}
  const panel=w.document.querySelector('main.panel');assert.ok(panel);assert.doesNotMatch(panel.textContent,/€|pendiente de pago|pagada|abonado|precio/i);
  const button=(label,host=panel)=>[...host.querySelectorAll('button')].find(b=>b.textContent===label);
  const click=async(element)=>{assert.ok(element,'Expected a visible action');element.click();await queue;for(let i=0;i<10;i++)await wait();};
  return {dom,w,doc:w.document,panel,calls,button,click,check:()=>assert.deepEqual(errors,[])};
 }
 try{
  for(const name of ['20261210134502_clave_privada_puestos_v190.sql','20261210151451_negocios_registro_v200.sql','20261210180712_modificar_reservas_v210.sql'])await db.exec(fs.readFileSync(new URL(name,migrations),'utf8'));
  let main=await owner('mgk_v15_admin',{p_accion:'crear_fecha',p_datos:reservation('RECEPCION MAIN',6)});
  const source=await owner('mgk_v15_admin',{p_accion:'crear_fecha',p_datos:reservation('RECEPCION SOURCE',2)});
  const target=main.entradas.filter(t=>!t.responsable)[1],personal=main.entradas.find(t=>t.responsable),historical=main.entradas.filter(t=>!t.responsable)[2];
  await reparto(main.token,'repartir_una_vez',{entrada:historical.id});
  main=await owner('mgk_reserva_editar',{p_accion:'ver',p_datos:{grupo:main.id}});
  main=await owner('mgk_reserva_editar',{p_accion:'fusionar',p_datos:{grupo:main.id,revision:main.revision,origen:source.id,revision_origen:source.revision,solicitud:uuid()}});
  const ids=main.entradas.map(t=>t.id),beforeMigration=await rawTickets(ids),originalKeys=Object.keys(beforeMigration[0]);
  const newer=fs.readdirSync(migrations).filter(f=>f.endsWith('.sql')&&f>'20261210180712_modificar_reservas_v210.sql').sort();
  assert.ok(newer.some(f=>f.includes('v240')),'The receipt migration must be included in this real database test');
  await serial(async()=>{await db.exec('reset role');for(const name of newer)await db.exec(fs.readFileSync(new URL(name,migrations),'utf8'));});
  assert.deepEqual((await rawTickets(ids)).map(t=>Object.fromEntries(originalKeys.map(k=>[k,t[k]]))),beforeMigration,'Receipt migrations preserve all existing ticket, assignment, payment and use fields');
  const state=()=>owner('mgk_reserva_envios',{p_accion:'ver',p_datos:{grupo:main.id}}),row=async id=>(await state()).entradas.find(t=>t.id===id);
  const reactivate=async id=>owner('mgk_reserva_envios',{p_accion:'reactivar',p_datos:{grupo:main.id,entrada:id,revision:(await row(id)).envio_revision,solicitud:uuid(),motivo:'Recuperación sintética para comprobar el mismo QR'}});
  let overview=await state(),publicMain=await reparto(main.token),publicSource=await reparto(source.token);
  assert.equal(overview.seguimiento_version,240);assert.equal(publicMain.seguimiento_version,240);
  assert.equal(overview.entradas.length,8);assert.equal(overview.entradas.find(t=>t.id===personal.id).numero_paquete,1);
  assert.equal(new Set(overview.entradas.map(t=>t.numero_paquete)).size,8);noPublicPayments(publicMain);noPublicPayments(publicSource);assert.equal(publicSource.entradas.length,2);
  assert.equal((await row(historical.id)).recepcion_estado,'pendiente','Historical opens do not become accepted receipts');
  const before=identity((await rawTickets([target.id]))[0]);
  const app=await render('#grupo='+main.token),card=()=>app.doc.querySelector('[data-entrada="'+target.id+'"]');
  assert.ok(app.doc.querySelector('[data-entrada="'+personal.id+'"]'),'Responsible has an identifiable card');
  assert.match(app.doc.querySelector('[data-entrada="'+personal.id+'"]').textContent,/001/);
  await app.click(card()?.querySelector('[data-action="preparar-envio"]')||app.button('Preparar envío',card()));
  const prepareCall=app.calls.filter(c=>c.params.p_accion==='preparar_envio').at(-1);assert.ok(prepareCall);
  let prepared=await reparto(main.token,'preparar_envio',prepareCall.params.p_datos);
  assert.ok(prepared.entrega);assert.equal((await row(target.id)).recepcion_estado,'pendiente');assert.equal((await rawTickets([target.id]))[0].enviada,false);
  app.w.navigator.share=async()=>{const error=new Error('Cancelado');error.name='AbortError';throw error;};
  await app.click(app.button('Compartir',card()));
  const wa=card().querySelector('a[href^="https://wa.me/"]');assert.ok(wa);wa.click();await wait();
  await app.click(app.button('Instagram',card()));assert.match(app.w.copied,/#entrada=/);assert.ok(app.w.copied.includes('entrega='+prepared.entrega));
  await app.click(app.button('Copiar enlace',card()));
  const guestHash=new URL(app.w.copied).hash;assert.ok(guestHash.includes('entrega='+prepared.entrega));
  const preview=card().querySelector('a[href*="vista=previa"]');assert.ok(preview,'Organizer preview must be separated from guest acceptance');
  const previewApp=await render(new URL(preview.href).hash);assert.equal(previewApp.doc.querySelector('[data-action="aceptar-entrada"]'),null);
  assert.equal(app.calls.filter(c=>c.name==='mgk_ticket_recepcion'&&c.params.p_accion==='aceptar').length,0);
  assert.equal((await row(target.id)).recepcion_estado,'pendiente');previewApp.check();previewApp.dom.window.close();
  const guest=await render(guestHash,{failAcceptanceResponse:true});assert.ok(guest.doc.querySelector('[data-action="aceptar-entrada"]'));
  await guest.click(guest.doc.querySelector('[data-action="aceptar-entrada"]'));
  assert.equal((await row(target.id)).recepcion_estado,'aceptada','Receipt is recorded even if the response is lost');
  await guest.click(guest.doc.querySelector('[data-action="aceptar-entrada"]'));
  const accepts=guest.calls.filter(c=>c.name==='mgk_ticket_recepcion'&&c.params.p_accion==='aceptar');assert.equal(accepts.length,2);assert.equal(accepts[0].params.p_datos.solicitud,accepts[1].params.p_datos.solicitud,'Acceptance retry reuses request identity');
  assert.equal(guest.doc.querySelector('[data-action="aceptar-entrada"]'),null);assert.ok(guest.doc.querySelector('.mgk-guardar-entrada'));
  assert.equal((await row(target.id)).envio_estado,'recibida');assert.deepEqual(identity((await rawTickets([target.id]))[0]),before);
  await assert.rejects(reparto(main.token,'preparar_envio',prepareCall.params.p_datos),/recibid|recepción|reactiv/i,'Replaying preparation cannot reopen sharing after receipt');
  await app.click(app.button('Actualizar estado'));assert.match(card().textContent,/Recibida|recibid|aceptad/i);assert.equal(card().querySelector('[data-action="preparar-envio"]'),null);
  const received=await row(target.id);
  try{await reparto(main.token,'confirmar_envio',{entrada:target.id,revision:received.envio_revision,preparacion:prepared.preparacion,solicitud:uuid()});}catch(e){assert.match(e.message,/recibid|aceptad|confirmad|estado|cambió/i);}
  assert.equal((await row(target.id)).envio_estado,'recibida','Late manual confirmation never overwrites receipt');
  const acceptedRequest=accepts[1].params;
  await reactivate(target.id);assert.equal((await row(target.id)).recepcion_estado,'pendiente');assert.deepEqual(identity((await rawTickets([target.id]))[0]),before);
  await assert.rejects(pub('mgk_ticket_recepcion',acceptedRequest),/anterior|cambió|vigente|válid|reactiv|actual/i);
  const old=await receipt(target.invitacion,'ver',{entrega:prepared.entrega}),oldBare=await receipt(target.invitacion,'ver');
  assert.equal(old.estado,'enlace_anterior');assert.equal(old.entrega,null);assert.equal(old.puede_aceptar,false);assert.equal(oldBare.entrega,null);assert.equal(oldBare.puede_aceptar,false,'Old stable invitation does not reveal the next acceptance nonce');
  const staleGuest=await render(guestHash);assert.equal(staleGuest.doc.querySelector('[data-action="aceptar-entrada"]'),null);staleGuest.check();staleGuest.dom.window.close();
  await app.click(app.button('Actualizar estado'));await app.click(card().querySelector('[data-action="preparar-envio"]')||app.button('Preparar envío',card()));
  const newCall=app.calls.filter(c=>c.params.p_accion==='preparar_envio').at(-1),next=await reparto(main.token,'preparar_envio',newCall.params.p_datos);
  assert.notEqual(next.entrega,prepared.entrega);assert.equal(next.invitacion,prepared.invitacion);
  await app.click(card().querySelector('[data-action="confirmar-envio"]'));assert.equal((await row(target.id)).envio_estado,'confirmada');const manualRequest=app.calls.filter(c=>c.params.p_accion==='confirmar_envio').at(-1);
  const again=await render('#entrada='+next.invitacion+'&entrega='+next.entrega);await again.click(again.doc.querySelector('[data-action="aceptar-entrada"]'));assert.equal((await row(target.id)).envio_estado,'recibida');
  assert.equal((await pub(manualRequest.name,manualRequest.params)).estado,'recibida','An exact manual-confirmation retry reports the newer receipt');
  assert.deepEqual(identity((await rawTickets([target.id]))[0]),before);
  console.log('OK receipt review: actual UI→SQL preview/cancel/copy do not receive, explicit acceptance and response-loss retry, late manual confirmation, same-QR recovery and stale-link rejection');

  const ownBefore=identity((await rawTickets([personal.id]))[0]),own=await reparto(main.token,'mi_entrada');assert.ok(own.entrega);assert.equal(own.numero_paquete,1);
  const ownApp=await render('#entrada='+own.invitacion+'&entrega='+own.entrega);await ownApp.click(ownApp.doc.querySelector('[data-action="aceptar-entrada"]'));
  assert.equal((await row(personal.id)).recepcion_estado,'aceptada');assert.equal((await row(personal.id)).responsable,true);
  await reactivate(personal.id);assert.equal((await row(personal.id)).responsable,true);assert.equal((await row(personal.id)).numero_paquete,1);assert.deepEqual(identity((await rawTickets([personal.id]))[0]),ownBefore);
  assert.equal((await receipt(own.invitacion,'ver',{entrega:own.entrega})).puede_aceptar,false);
  const ownNext=await reparto(main.token,'mi_entrada');assert.notEqual(ownNext.entrega,own.entrega);assert.equal(ownNext.invitacion,own.invitacion);
  await receipt(ownNext.invitacion,'aceptar',{entrega:ownNext.entrega,solicitud:uuid()});
  await app.click(app.button('Actualizar estado'));assert.match(app.doc.querySelector('[data-entrada="'+personal.id+'"]').textContent,/Recibida|recibid|aceptad/i);
  assert.equal((await state()).entradas.filter(t=>t.recepcion_estado==='aceptada').length,2,'Responsible is included in accepted-entry total');
  const search=app.doc.querySelector('[data-action="buscar-entrada"]');search.value=String((await row(historical.id)).numero_paquete);search.dispatchEvent(new app.w.Event('input'));
  const historicCard=()=>app.doc.querySelector('[data-entrada="'+historical.id+'"]');assert.ok(historicCard());
  assert.equal(historicCard().querySelector('[data-action="preparar-envio"]'),null);
  await app.click(historicCard().querySelector('[data-action="confirmar-anterior"]'));
  assert.equal((await row(historical.id)).envio_estado,'anterior','Opening the old-send confirmation does not invent an actual send');
  await app.click(historicCard().querySelector('[data-action="guardar-envio-anterior"]'));
  assert.equal((await row(historical.id)).envio_estado,'confirmada');assert.equal((await row(historical.id)).recepcion_estado,'pendiente','Manual old-send confirmation never invents receipt');
  const ownerView=await render('#grupo='+main.token),local=(await raw('select e.local_id from mgk_private.grupos_v15 g join public.eventos e on e.id=g.evento_id where g.id=$1',[main.id]))[0].local_id;
  ownerView.dom.reconfigure({url:'https://receipt-review.test/?configurar=jefe'});ownerView.w.localActualMGK={id:local};
  ownerView.w.reviewOwnerRpc=async(name,p)=>{try{return {data:await owner(name,p),error:null};}catch(e){return {data:null,error:{message:e.message}};}};
  ownerView.w.__reviewOwnerConfigure();
  const host=ownerView.doc.createElement('article');ownerView.doc.body.append(host);await ownerView.w.abrirEstadoEnviosMGK(await state(),host);
  assert.deepEqual([...host.querySelectorAll('.mgk-envios-contadores p strong')].map(e=>e.textContent),['3/8','2/8'],'Owner counts accepted responsible and overlapping manual/receipt evidence once');
  const personalFilter=host.querySelector('#enviosFiltro');personalFilter.value='personal';personalFilter.dispatchEvent(new ownerView.w.Event('change'));
  await ownerView.click(host.querySelector('[data-envio-id="'+personal.id+'"] button'));await ownerView.click(host.querySelector('#enviosReactivar'));await ownerView.click(host.querySelector('#enviosGuardar'));
  assert.deepEqual(identity((await rawTickets([personal.id]))[0]),ownBefore,'Owner UI recovery preserves the exact responsible ticket');assert.equal((await row(personal.id)).recepcion_estado,'pendiente');
  ownerView.check();ownerView.dom.window.close();
  const stableNumbers=Object.fromEntries((await state()).entradas.map(t=>[t.id,t.numero_paquete]));
  main=await owner('mgk_reserva_editar',{p_accion:'ver',p_datos:{grupo:main.id}});
  main=await owner('mgk_reserva_editar',{p_accion:'anadir',p_datos:{grupo:main.id,revision:main.revision,solicitud:uuid(),copas:0,bebidas:2,precio_copas:30,precio_bebidas:15,num_copas:3,num_bebidas:2,ropero:false}});
  for(const t of (await state()).entradas)if(t.id in stableNumbers)assert.equal(t.numero_paquete,stableNumbers[t.id],'Adding attendees does not renumber already shared tickets');
  publicMain=await reparto(main.token);publicSource=await reparto(source.token);noPublicPayments(publicMain);noPublicPayments(publicSource);assert.equal(publicSource.entradas.length,2);
  const usedCode=(await rawTickets([target.id]))[0].codigo;
  assert.equal((await owner('mgk_validar_auto',{p_codigo:usedCode,p_accion:'entrada'})).estado,'VALIDA');
  assert.equal((await owner('mgk_validar_auto',{p_codigo:usedCode,p_accion:'entrada'})).estado,'DUPLICADA');
  await assert.rejects(reactivate(target.id),/utiliz|acceso/i);
  assert.equal((await row(target.id)).recepcion_estado,'aceptada','Admission preserves receipt evidence');
  assert.equal((await rawTickets([target.id]))[0].codigo,before.codigo);
  // Receipt filtering must match the receipt counter even after admission.
  // Accepted-and-cancelled tickets are excluded from both, while a used QR
  // remains visible as used and never gains sharing or reactivation actions.
  const added=(await state()).entradas.filter(t=>!ids.includes(t.id));assert.equal(added.length,2);
  for(const t of added){const r=await receipt(t.invitacion,'ver');await receipt(t.invitacion,'aceptar',{entrega:r.entrega,solicitud:uuid()});}
  const cancelled=added[0],acceptedUnused=added[1];
  await raw('update public.entradas set anulada=true where id=$1',[cancelled.id]);
  const acceptedIds=[target.id,acceptedUnused.id].sort(),filterApp=await render('#grupo='+main.token);
  assert.match(filterApp.doc.querySelector('.mgk-recepcion-resumen').textContent,/9 entradas · 3 repartidas · 2 aceptadas/);
  const receiptFilter=filterApp.doc.querySelector('[data-action="filtrar-entradas"]');receiptFilter.value='recibida';receiptFilter.dispatchEvent(new filterApp.w.Event('change'));
  assert.deepEqual([...filterApp.doc.querySelectorAll('[data-entrada]')].map(e=>e.dataset.entrada).sort(),acceptedIds,'Public accepted filter includes accepted-used and excludes accepted-cancelled');
  const usedCard=filterApp.doc.querySelector('[data-entrada="'+target.id+'"]');assert.equal(usedCard.dataset.estado,'utilizada');assert.match(usedCard.textContent,/QR utilizado/);assert.equal(usedCard.querySelector('button,a'),null,'A used QR has no new sharing actions');
  const ownerFilterView=await render('#grupo='+main.token);ownerFilterView.dom.reconfigure({url:'https://receipt-review.test/?configurar=jefe'});ownerFilterView.w.localActualMGK={id:local};
  ownerFilterView.w.reviewOwnerRpc=async(name,p)=>{try{return {data:await owner(name,p),error:null};}catch(e){return {data:null,error:{message:e.message}};}};ownerFilterView.w.__reviewOwnerConfigure();
  const filterHost=ownerFilterView.doc.createElement('article');ownerFilterView.doc.body.append(filterHost);await ownerFilterView.w.abrirEstadoEnviosMGK(await state(),filterHost);
  assert.deepEqual([...filterHost.querySelectorAll('.mgk-envios-contadores p strong')].map(e=>e.textContent),['3/9','2/9'],'Owner counters exclude cancelled receipt and count overlapping sent/accepted evidence once');
  const ownerFilter=filterHost.querySelector('#enviosFiltro');ownerFilter.value='recibida';assert.equal(ownerFilter.selectedOptions[0].textContent,'Aceptadas (2)');ownerFilter.dispatchEvent(new ownerFilterView.w.Event('change'));
  assert.deepEqual([...filterHost.querySelectorAll('[data-envio-id]')].map(e=>e.dataset.envioId).sort(),acceptedIds,'Owner accepted filter matches both counters and public accepted filter');
  const ownerUsed=filterHost.querySelector('[data-envio-id="'+target.id+'"]');assert.equal(ownerUsed.dataset.estado,'utilizada');await ownerFilterView.click(ownerUsed.querySelector('button'));
  assert.equal(filterHost.querySelector('#enviosReactivar'),null);assert.equal(filterHost.querySelector('#enviosConfirmar'),null);assert.match(filterHost.textContent,/Ya registró un acceso/);
  for(const w of [filterApp,ownerFilterView]){w.check();w.dom.window.close();}
  console.log('OK receipt filters: accepted-used entries remain included, accepted-cancelled entries excluded, counters agree and used QR actions remain blocked');
  await assert.rejects(call('authenticated',door,'mgk_reserva_envios',{p_accion:'ver',p_datos:{grupo:main.id}}),/Solo el jefe/);
  await assert.rejects(call('anon','','mgk_reserva_envios',{p_accion:'ver',p_datos:{grupo:main.id}}),/permission denied/);
  for(const w of [app,guest,again,ownApp])w.check();
  console.log('OK receipt review: responsible is ticket001 and counted, recovery preserves responsibility and admission, stable added-attendee numbers, alias privacy and staff denial');
 }finally{for(const dom of windows)dom.window.close();await queue;await db.close();}
})().catch(error=>{console.error(error);process.exit(1);});
