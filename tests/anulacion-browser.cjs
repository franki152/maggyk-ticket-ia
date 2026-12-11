/* Real mobile browser / application code with synthetic cancellation RPCs.
 * SQL invariants have their own PostgreSQL suite; this checks the owner flows,
 * camera lifecycle, idempotent retry payloads, fresh totals and public UI.
 * All HTTP requests are served from this checkout or answered with an empty body.
 */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const {installCancellationFixtures}=require('./anulacion-fixtures.cjs');
const root=path.resolve(__dirname,'..'),origin='https://maggyk.test';
const out=path.resolve(process.env.MAGGYK_PREVIEW_DIR||path.join(root,'..','anulacion-preview'));
const report=[],errors=[];fs.mkdirSync(out,{recursive:true});
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function open(browser,viewport,url='?configurar=jefe',options={}){
 const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await context.addInitScript({content:'('+installFixtures.toString()+')();('+installCancellationFixtures.toString()+')('+JSON.stringify(options)+');'});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.fulfill({status:200,body:''});
  const file=path.resolve(root,u.pathname==='/'?'index.html':u.pathname.slice(1));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
  return route.fulfill({status:200,contentType:{'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png'}[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)});
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(origin+'/'+url,{waitUntil:'domcontentloaded'});
 await page.locator(url.includes('#')?'main.panel':'#menu').waitFor({state:'visible'});
 return {page,context};
}
async function shot(page,name){
 await page.evaluate(()=>window.scrollTo(0,0));
 const info=await page.evaluate(()=>{
  const visible=e=>e.getClientRects().length&&(!e.checkVisibility||e.checkVisibility())&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden]');
  const controls=[...document.querySelectorAll('button,a,input,select,textarea')].filter(visible);
  const clipped=controls.filter(e=>{const r=e.getBoundingClientRect();return r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5;}).map(e=>({id:e.id,text:e.textContent.slice(0,70),bounds:e.getBoundingClientRect().toJSON()}));
  // The camera is intentionally a cropped preview (the synthetic video is
  // 220px tall). Every interactive control still has to fit in the viewport.
  const containers=[...document.querySelectorAll('main,section,div,article')].filter(e=>visible(e)&&e.id!=='enviosLectorQR').filter(e=>{
   const style=getComputedStyle(e);return ['hidden','auto','scroll'].includes(style.overflowY)&&e.scrollHeight>e.clientHeight+2;
  }).map(e=>({id:e.id,class:e.className,client:e.clientHeight,scroll:e.scrollHeight}));
  return {x:Math.max(0,document.documentElement.scrollWidth-innerWidth),y:Math.max(0,document.documentElement.scrollHeight-innerHeight),clipped,containers};
 });
 report.push({name,...info});await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});console.log(JSON.stringify({name,...info}));
}
async function openEntry(page,number){
 await page.locator('#enviosNumero').fill(String(number));await page.locator('#enviosNumero').blur();
 const row=page.locator('[data-envio-id="'+uid(810000+number)+'"]');await row.locator('button').click();
 await page.waitForFunction(number=>document.querySelector('.mgk-envios-head h3')?.textContent==='Entrada '+String(number).padStart(3,'0'),number);
}
async function openStates(page){
 await page.locator('[data-action="abrir-reserva"]').first().click();
 await page.locator('[data-action="estado-envios"]').click();await page.locator('#enviosFiltro').waitFor();
}
async function assertOtherEntries(page){
 const state=await page.evaluate(()=>({before:__fixture.originalTickets.slice(0,38),after:__fixture.groups[0].entradas.slice(0,38),beforeOther:__fixture.originalOther,afterOther:__fixture.groups[1]}));
 assert.deepEqual(state.after,state.before,'Cancelling 039 must preserve every field of entries 001…038');
 assert.deepEqual(state.afterOther,state.beforeOther,'Another reservation, including one in the same event, stays unchanged');
}
async function runOwner(browser,viewport){
 const suffix=viewport.width+'x'+viewport.height,{page:p,context}=await open(browser,viewport);
 try{
  await openStates(p);await shot(p,'anular-lista-'+suffix);
  await p.locator('#enviosLeerQR').click();await p.waitForFunction(()=>typeof window.__scan==='function');await shot(p,'anular-camara-'+suffix);
  const accesses=await p.evaluate(()=>__fixture.groups[0].entradas.filter(t=>t.utilizada).length);
  await p.evaluate(()=>{const code=__fixture.groups[0].entradas[38].codigo;void __scan(code);void __scan(code);void __scan(code);});
  await p.locator('#enviosEliminarEntrada').waitFor();
  assert.match(await p.locator('.mgk-envios-head').innerText(),/Entrada 039/);
  assert.equal(await p.evaluate(()=>__fixture.cancelCalls.filter(c=>c.action==='buscar_qr').length),1,'Three camera callbacks cause only one lookup');
  assert.equal(await p.evaluate(()=>__fixture.apiCalls.filter(c=>c.name==='mgk_validar_auto'||c.name==='mgk_validar').length),0,'Finding a QR must never call an admission RPC');
  assert.equal(await p.evaluate(()=>__fixture.groups[0].entradas.filter(t=>t.utilizada).length),accesses,'Read-only lookup does not admit anyone');
  assert.ok(await p.evaluate(()=>__fixture.cameraStops)>0,'Camera stops after a successful read');
  assert.match(await p.locator('.mgk-envios-contenido').innerText(),/Aceptada/);await shot(p,'anular-aceptada-'+suffix);
  await p.evaluate(()=>{__fixture.failCancelPrepare=true;});await p.locator('#enviosEliminarEntrada').click();await p.locator('#enviosEliminarActualizar').waitFor();
  await shot(p,'anular-consulta-error-'+suffix);assert.equal(await p.evaluate(()=>__fixture.cancelMutations),0);
  await p.evaluate(()=>{__fixture.failCancelPrepare=false;});await p.locator('#enviosEliminarActualizar').click();await p.locator('#enviosEliminarConfirmar').waitFor();
  const values=await p.locator('.mgk-eliminar-tabla tbody tr').allTextContents();
  assert.match(values.join(' '),/39.*38/);assert.match(values.join(' '),/1\.?050,00.*1\.?035,00/);assert.match(values.join(' '),/547,50.*532,50/);
  assert.equal(await p.evaluate(()=>__fixture.cancelMutations),0,'Preview is read-only');await shot(p,'anular-revision-'+suffix);
  await p.locator('#enviosEliminarCancelar').click();await p.locator('#enviosEliminarEntrada').waitFor();
  assert.equal(await p.evaluate(()=>__fixture.cancelMutations),0,'Cancel leaves the entry and amounts unchanged');
  await p.locator('#enviosEliminarEntrada').click();await p.locator('#enviosEliminarConfirmar').waitFor();
  await p.evaluate(()=>{__fixture.failCancelAfterCommit=true;__fixture.holdCancel=true;});
  await p.locator('#enviosEliminarConfirmar').click();await p.waitForFunction(()=>typeof __fixture.finishCancel==='function');
  assert.equal(await p.locator('#enviosEliminarConfirmar').isDisabled(),true);assert.equal(await p.locator('#enviosEliminarCancelar').isDisabled(),true);
  await p.evaluate(()=>document.querySelector('#enviosEliminarConfirmar').dispatchEvent(new MouseEvent('click',{bubbles:true})));
  assert.equal(await p.evaluate(()=>__fixture.cancelCalls.filter(c=>c.action==='anular').length),1,'Double click cannot send a second mutation');
  await p.evaluate(()=>__fixture.finishCancel());await p.waitForFunction(()=>document.querySelector('#enviosEliminarConfirmar')?.textContent==='Reintentar eliminación');
  assert.equal(await p.locator('#enviosEliminarMotivo').isDisabled(),true,'An uncertain retry keeps its original payload');await shot(p,'anular-respuesta-interrumpida-'+suffix);
  await p.locator('#enviosEliminarConfirmar').click();await p.waitForFunction(()=>document.querySelector('.mgk-envios-contenido')?.dataset.estado==='anulada');
  const final=await p.evaluate(()=>({total:__fixture.groups[0].total,abonado:__fixture.groups[0].abonado,pendiente:__fixture.groups[0].pendiente,active:__fixture.groups[0].entradas.filter(t=>!t.anulada).length,count:__fixture.groups[0].entradas.length,mutations:__fixture.cancelMutations,calls:__fixture.cancelCalls.filter(c=>c.action==='anular')}));
  assert.deepEqual({total:final.total,abonado:final.abonado,pendiente:final.pendiente,active:final.active,count:final.count,mutations:final.mutations},{total:1035,abonado:502.5,pendiente:532.5,active:38,count:39,mutations:1});
  assert.deepEqual(final.calls[0].data,final.calls[1].data,'Network retry reuses the exact request UUID and reviewed payload');await assertOtherEntries(p);
  assert.equal(await p.locator('#enviosReactivar,#enviosConfirmar,#enviosEliminarEntrada').count(),0,'Cancelled entry has no send, reactivate or delete actions');await shot(p,'anular-confirmada-'+suffix);
  await p.locator('#enviosVolver').click();await p.locator('#enviosFiltro').waitFor();
  assert.match(await p.locator('.mgk-envios-resumen').innerText(),/38.*1.*anulada/i);await shot(p,'anular-lista-actualizada-'+suffix);
  await p.locator('#enviosNumero').fill('');await p.locator('#enviosFiltro').selectOption('anulada');
  assert.equal(await p.locator('[data-envio-id]').count(),1);assert.match(await p.locator('[data-envio-id]').innerText(),/039/);
  await p.locator('#enviosFiltro').selectOption('');
  await openEntry(p,1);assert.equal(await p.locator('#enviosEliminarEntrada').count(),0,'Owner entry 001 is preserved');await shot(p,'anular-responsable-protegida-'+suffix);
  await p.locator('#enviosVolver').click();
  for(const [number,reason]of [[2,/acceso/i],[3,/consumiciones/i],[4,/ropero/i]]){
   await openEntry(p,number);await p.locator('#enviosEliminarEntrada').click();await p.locator('#enviosEliminarActualizar').waitFor();
   assert.equal(await p.locator('#enviosEliminarConfirmar').count(),0);assert.match(await p.locator('.mgk-envios-contenido').innerText(),reason);
   await shot(p,'anular-bloqueo-'+number+'-'+suffix);await p.locator('#enviosVolver').click();await p.locator('#enviosVolver').click();
  }
  await p.evaluate(()=>{const g=__fixture.groups[0];g.abonado=g.total-5;g.pendiente=5;});
  await openEntry(p,38);await p.locator('#enviosEliminarEntrada').click();await p.locator('#enviosEliminarActualizar').waitFor();
  assert.equal(await p.locator('#enviosEliminarConfirmar').count(),0);assert.match(await p.locator('.mgk-envios-contenido').innerText(),/10,00/);await shot(p,'anular-devolucion-pendiente-'+suffix);
  await p.evaluate(()=>{const g=__fixture.groups[0];g.abonado=502.5;g.pendiente=532.5;});await p.locator('#enviosVolver').click();await p.locator('#enviosVolver').click();
  await p.locator('#enviosLeerQR').click();await p.waitForFunction(()=>typeof window.__scan==='function');
  const lookups=await p.evaluate(()=>__fixture.cancelCalls.filter(c=>c.action==='buscar_qr').length);
  await p.locator('#enviosVolver').click();await p.evaluate(()=>__scan(__fixture.groups[0].entradas[37].codigo));
  assert.equal(await p.evaluate(()=>__fixture.cancelCalls.filter(c=>c.action==='buscar_qr').length),lookups,'Late camera frames after closing are ignored');
  await p.locator('#enviosLeerQR').click();await p.locator('#enviosCodigoQR').fill(uid(821032));await p.locator('#enviosBuscarQR').click();
  await p.waitForFunction(()=>document.querySelector('#enviosEstado')?.textContent.includes('no pertenece'));await shot(p,'anular-qr-otra-reserva-'+suffix);
  assert.equal(await p.evaluate(()=>__fixture.cancelMutations),1,'Foreign QR lookup never cancels another entry');
  await p.locator('#enviosVolver').click();await p.locator('#enviosVolver').click();await p.locator('.mgk-reserva-detalle').waitFor();
  assert.match(await p.locator('.mgk-reserva-detalle').innerText(),/38 entradas/);
  await p.locator('[data-tab="cobrar"]').click();
  assert.match(await p.locator('.mgk-reserva-detalle').innerText(),/532,50/);
  assert.equal(await p.locator('[data-panel="cobrar"] input').inputValue(),'532.5');await shot(p,'anular-saldo-actualizado-'+suffix);
 }finally{await context.close();}
}
async function runPublic(browser,viewport){
 const suffix=viewport.width+'x'+viewport.height;
 for(const legacy of [false,true]){
  const {page,context}=await open(browser,viewport,'#grupo='+uid(808100),{cancelled:true,legacy});
  try{
   await page.locator('.mgk-compact-reparto-resumen,.mgk-recepcion-resumen').waitFor();
   assert.match(await page.locator('.mgk-compact-reparto-resumen,.mgk-recepcion-resumen').innerText(),/38 entradas/);
   assert.doesNotMatch(await page.locator('main.panel').innerText(),/pendiente de pago|502,50|532,50|1\.035,00|€|importe recibido/i);
   await shot(page,'anular-paquete-'+(legacy?'legacy-':'')+suffix);
  }finally{await context.close();}
 }
 const {page,context}=await open(browser,viewport,'#entrada='+uid(812039),{cancelled:true});
 try{
  await page.waitForFunction(()=>document.querySelector('main.panel')?.textContent.includes('Entrada anulada'));
  assert.equal(await page.locator('.mgk-guardar-entrada,main.panel img').count(),0,'Cancelled public invitation no longer exposes a QR or download');await shot(page,'anular-enlace-individual-'+suffix);
 }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const viewport of [{width:360,height:740},{width:390,height:780}]){await runOwner(browser,viewport);await runPublic(browser,viewport);}
  assert.deepEqual(errors,[],'No unhandled browser errors');
  assert.deepEqual(report.filter(r=>r.x>2||r.y>2||r.clipped.length||r.containers.length),[],'Cancellation must fit the two mobile viewports without clipping or scrolling');
  console.log('OK: V244 cancellation review/cancel/retry, exact 001…038 preservation, read-only QR, protected use, fresh balance and private public links');
 }finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({report,errors},null,2));}
})().catch(error=>{console.error(error);process.exit(1);});
