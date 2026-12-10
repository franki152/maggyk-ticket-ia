/* V240 visual review. Every record is synthetic; network calls are blocked. */
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs'),{installEnviosFixtures}=require('./envios-fixtures.cjs');
function installReceiptFixtures(){
 const state=window.__fixture,copy=x=>JSON.parse(JSON.stringify(x)),uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 state.receiptCalls=[];state.receiptSeq=990000;
 for(const g of state.groups){g.seguimiento_version=240;const own=g.entradas.some(t=>t.responsable);for(const [i,t]of g.entradas.entries()){
  t.numero_paquete=own?(t.responsable?1:i===1?g.entradas.length:i):i+1;t.numero_publico=t.responsable?null:own?i:i+1;t.numero_anterior=t.numero_publico;t.recepcion_entrega=uid(++state.receiptSeq);t.recepcion_estado=t.responsable||i===3?'aceptada':'pendiente';t.recepcion_aceptada_en=t.recepcion_estado==='aceptada'?'2026-12-10T20:10:00Z':null;
  t.envio_estado=t.utilizada?'utilizada':t.recepcion_estado==='aceptada'?'recibida':t.responsable?'personal':i===2?'disponible':i===4?'confirmada':i===1?'anterior':'disponible';
  t.envio=t.envio_estado==='disponible'?'pendiente':t.envio_estado==='confirmada'?'confirmado':t.envio_estado==='anterior'?'anterior':t.envio;
  t.envio_confirmacion=i===3||i===4?'manual_publico':null;t.envio_confirmado_en=i===3||i===4?'2026-12-10T20:05:00Z':null;
 }}
 const rows=g=>g.entradas.map(t=>({...t,puede_reactivar:!t.utilizada&&!t.anulada&&(t.responsable||t.envio_estado!=='disponible'),puede_confirmar:!t.utilizada&&!t.anulada&&!t.responsable&&t.recepcion_estado!=='aceptada'&&t.envio_estado!=='confirmada'}));
 const detail=g=>({...g,grupo:g.id,entrada_propia:g.entradas.find(t=>t.responsable)?.id,entradas:rows(g)});
 const publicDetail=g=>({seguimiento_version:240,nombre:g.nombre,evento:g.evento,entrada_propia:g.entradas.find(t=>t.responsable)?.id,entradas:rows(g).map(({codigo,invitacion,precio,pagada,telefono,invitado,recepcion_entrega,puede_reactivar,puede_confirmar,...t})=>t)});
 const result=data=>({data:copy(data),error:null}),failure=message=>({data:null,error:{message}});
 const create=window.supabase.createClient;
 window.supabase.createClient=(...args)=>{const c=create(...args),original=c.rpc;c.rpc=async(name,p={})=>{
  const d=p.p_datos||{},a=p.p_accion;
  if(name==='mgk_reserva_envios'){
   state.receiptCalls.push({name,action:a,data:copy(d)});const g=state.groups.find(g=>g.id===d.grupo&&g.local_id===state.activeLocal);if(state.role!=='admin'||!g)return failure('Sin permiso');
   if(a==='ver')return result(detail(g));const t=g.entradas.find(t=>t.id===d.entrada);if(!t||t.utilizada||t.anulada)return failure('Entrada no disponible');
   if(t.envio_revision!==d.revision)return failure('El estado cambió. Actualiza.');if(!d.motivo)return failure('Indica el motivo');
   if(a==='reactivar'){t.recepcion_entrega=uid(++state.receiptSeq);t.recepcion_estado='pendiente';t.recepcion_aceptada_en=null;t.envio_estado=t.responsable?'personal':'disponible';t.envio='pendiente';t.envio_confirmacion=null;t.envio_confirmado_en=null;t.reactivada=true;t.prep=null;}
   else{t.envio_estado=t.recepcion_estado==='aceptada'?'recibida':'confirmada';t.envio='confirmado';t.envio_confirmacion='manual_jefe';t.envio_confirmado_en=new Date().toISOString();}
   t.envio_revision=uid(++state.enviosSeq);return result(detail(g));
  }
  if(name==='mgk_v15_reparto'){
   const g=state.groups.find(g=>g.token===p.p_token);if(!g)return failure('Enlace no disponible');if(a==='ver')return result(publicDetail(g));
   if(a==='mi_entrada'){const t=g.entradas.find(t=>t.responsable);return result({invitacion:t.invitacion,utilizada:t.utilizada,entrega:t.recepcion_entrega,numero_paquete:t.numero_paquete});}
   if(a==='confirmar_anterior'){const t=g.entradas.find(t=>t.id===d.entrada);if(!t||t.envio_estado!=='anterior')return failure('El estado cambió');t.envio_estado='confirmada';t.envio_confirmacion='manual_publico';t.envio_confirmado_en=new Date().toISOString();t.envio_revision=uid(++state.enviosSeq);return result({estado:'confirmada',revision:t.envio_revision});}
   const r=await original.call(c,name,p),t=g.entradas.find(t=>t.id===d.entrada);
   if(r.data&&t&&a==='preparar_envio')Object.assign(r.data,{entrega:t.recepcion_entrega,numero_paquete:t.numero_paquete});
   return r;
  }
  if(name==='mgk_v15_ticket'){
   const r=await original.call(c,name,p),g=state.groups.find(g=>g.entradas.some(t=>t.invitacion===p.p_token)),t=g?.entradas.find(t=>t.invitacion===p.p_token);
   if(r.data&&t)Object.assign(r.data,{seguimiento_version:240,recepcion_version:240,numero_paquete:t.numero_paquete,responsable_nombre:g.nombre});return r;
  }
  if(name==='mgk_ticket_recepcion'){
   state.receiptCalls.push({name,action:a,data:copy(d)});const g=state.groups.find(g=>g.entradas.some(t=>t.invitacion===p.p_token)),t=g?.entradas.find(t=>t.invitacion===p.p_token);if(!t||t.anulada)return failure('Entrada no disponible');
   const same=d.entrega===t.recepcion_entrega||(!d.entrega&&!t.reactivada);
   if(a==='aceptar'){if(!same||!d.entrega||!d.solicitud||t.utilizada)return failure('El enlace cambió. Solicita el actualizado.');t.recepcion_estado='aceptada';t.recepcion_aceptada_en=new Date().toISOString();t.envio_estado='recibida';}
   return result({estado:same?(t.recepcion_estado==='aceptada'?'aceptada':'pendiente'):'enlace_anterior',entrega:same?t.recepcion_entrega:null,aceptada_en:same?t.recepcion_aceptada_en:null,puede_aceptar:same&&!t.utilizada&&t.recepcion_estado!=='aceptada',numero_paquete:t.numero_paquete,responsable:!!t.responsable});
  }
  if(name==='mgk_ticket_guardado')return result(true);
  return original.call(c,name,p);
 };return c;};
}
module.exports={installReceiptFixtures};
if(require.main===module){
 const root=path.resolve(__dirname,'..'),out=path.resolve(root,'..','recepcion-preview'),origin='https://maggyk.test';fs.mkdirSync(out,{recursive:true});const report=[],errors=[];
 async function open(browser,viewport,url){
  const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1});await context.addInitScript({content:'('+installFixtures.toString()+')();('+installEnviosFixtures.toString()+')();('+installReceiptFixtures.toString()+')();'});
  await context.route('**/*',async r=>{const u=new URL(r.request().url()),file=path.resolve(root,u.pathname==='/'?'index.html':u.pathname.slice(1));if(u.origin!==origin)return r.fulfill({status:200,body:''});if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return r.fulfill({status:404,body:''});return r.fulfill({status:200,contentType:{'.js':'text/javascript','.css':'text/css','.html':'text/html'}[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)});});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/'+url);await page.locator(url.includes('#')?'main.panel':'#menu').waitFor({state:'visible'});return {page,context};
 }
 async function shot(page,name){await page.evaluate(()=>window.scrollTo(0,0));const info=await page.evaluate(()=>{const seen=e=>e.getClientRects().length&&(!e.checkVisibility||e.checkVisibility())&&getComputedStyle(e).visibility!=='hidden';const clipped=[...document.querySelectorAll('button,a,input,select')].filter(seen).filter(e=>{const r=e.getBoundingClientRect();return r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1;}).map(e=>e.id||e.textContent);return {x:Math.max(0,document.documentElement.scrollWidth-innerWidth),y:Math.max(0,document.documentElement.scrollHeight-innerHeight),clipped};});report.push({name,...info});await page.screenshot({path:path.join(out,name+'.png')});console.log(JSON.stringify({name,...info}));}
 (async()=>{const browser=await chromium.launch({executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});try{
  for(const viewport of [{width:360,height:740},{width:390,height:780}]){
   const suf=viewport.width+'x'+viewport.height,owner=await open(browser,viewport,'?configurar=jefe'),p=owner.page;
   await p.locator('[data-action="abrir-reserva"]').first().click();await p.locator('[data-action="estado-envios"]').click();await p.locator('#enviosFiltro').waitFor();
   assert.deepEqual(await p.locator('.mgk-envios-contadores p strong').allTextContents(),['3/25','2/25'],'Accepted responsible counts once; manual plus accepted does not double-count');await shot(p,'recibidas-jefe-'+suf);
   await p.locator('#enviosFiltro').selectOption('recibida');await p.locator('[data-envio-id] button').first().click();await shot(p,'recibida-detalle-'+suf);
   await p.locator('#enviosReactivar').click();await shot(p,'recibida-reactivar-'+suf);await p.locator('#enviosGuardar').click();await p.locator('#enviosFiltro').waitFor();
   await p.locator('#enviosFiltro').selectOption('personal');await p.locator('[data-envio-id] button').first().click();await shot(p,'responsable-jefe-'+suf);await owner.context.close();
   const pub=await open(browser,viewport,'#grupo=00000000-0000-4000-8000-000000000200'),q=pub.page;
   await q.locator('[data-action="preparar-envio"]').first().waitFor();await shot(q,'reparto-recepcion-'+suf);await q.locator('[data-action="preparar-envio"]').first().click();await q.locator('a[href^="https://wa.me/"]').waitFor();await shot(q,'reparto-enviar-'+suf);
   const sendUrl=await q.locator('a[href*="vista=previa"]').getAttribute('href');assert.ok(sendUrl);const guestHash=new URL(sendUrl).hash.replace(/[&]vista=previa/,'');
   const guest=await open(browser,viewport,guestHash),g=guest.page;await g.locator('[data-action="aceptar-entrada"]').waitFor();await shot(g,'invitado-aceptar-'+suf);await g.locator('[data-action="aceptar-entrada"]').click();await g.locator('.mgk-guardar-entrada').waitFor();await shot(g,'invitado-aceptada-'+suf);await guest.context.close();await pub.context.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(report.filter(r=>r.x>2||r.y>2||r.clipped.length),[]);console.log('OK: receipt, responsible, sharing and owner recovery fit both mobile viewports');
 }finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({report,errors},null,2));}})().catch(e=>{console.error(e);process.exit(1);});
}
