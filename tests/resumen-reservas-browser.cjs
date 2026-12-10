/* Local mobile checks: all network routes are fixtures; no customer records. */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const root=path.resolve(__dirname,'..'),origin='https://maggyk.test';
const out=path.resolve(process.env.MAGGYK_PREVIEW_DIR||path.join(root,'..','resumen-preview'));
fs.mkdirSync(out,{recursive:true});
const report=[],errors=[];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
function prepareSummary(){
 const groups=window.__fixture.groups;
 for(const [i,g]of groups.entries()){
  g.seguimiento_version=240;
  for(const [j,t]of g.entradas.entries()){
   t.numero_paquete=j+1;t.recepcion_aceptada_en=i===2||i===0&&j<7?'2099-12-10T20:00:00Z':null;
   if(i===0&&j<3)t.envio_confirmacion='manual_publico';
  }
 }
 groups[0].entradas[3].anulada=true;groups[0].entradas[3].utilizada=true;
}
async function capture(page,name){
 await page.evaluate(()=>window.scrollTo(0,0));
 const bounds=await page.evaluate(()=>{
  const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&(!e.checkVisibility||e.checkVisibility())&&!e.closest('[hidden]');
  const nodes=[...document.querySelectorAll('button,a,input,select,h1,h2,h3,p,label')].filter(e=>{
   if(!visible(e))return false;
   for(let p=e.parentElement;p;p=p.parentElement)if(p.matches('details:not([open])')&&!p.querySelector(':scope > summary')?.contains(e))return false;
   return true;
  });
  const controls=nodes.filter(e=>e.matches('button,a,input,select'));
  return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,
   clipped:controls.filter(e=>{const r=e.getBoundingClientRect();return r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5;}).map(e=>({tag:e.tagName,text:e.textContent.slice(0,60),id:e.id,bounds:e.getBoundingClientRect().toJSON()}))};
 });
 await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});report.push({name,...bounds});
 assert.ok(bounds.scrollWidth<=bounds.width+1,name+' horizontal overflow');
 assert.deepEqual(bounds.clipped,[],name+' controls should fit within the mobile viewport');
 assert.ok(bounds.scrollHeight<=bounds.height+1,name+' should not need scrolling');
}
async function run(browser,viewport){
 const suffix=viewport.width+'x'+viewport.height;
 const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await context.addInitScript({content:'('+installFixtures.toString()+')();('+prepareSummary.toString()+')();'});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.fulfill({status:200,contentType:'text/javascript',body:''});
  const target=path.resolve(root,u.pathname==='/'?'index.html':u.pathname.slice(1));
  if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return route.fulfill({status:404,body:''});
  return route.fulfill({status:200,contentType:mime[path.extname(target)]||'application/octet-stream',body:fs.readFileSync(target)});
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(origin+'/?configurar=jefe',{waitUntil:'domcontentloaded'});
 await page.locator('#menu').waitFor({state:'visible'});await page.locator('.mgk-compact-reserva-resumen').first().waitFor();
 await page.addStyleTag({content:fs.readFileSync(path.join(root,'resumen-reservas.css'),'utf8')});
 assert.equal(await page.locator('.mgk-compact-reserva-resumen').count(),3);
 assert.match(await page.locator('.mgk-compact-reserva-resumen').first().innerText(),/24 entradas/);
 assert.match(await page.locator('.mgk-compact-reserva-resumen').first().innerText(),/6 aceptadas/);
 await capture(page,'resumen-lista-'+suffix);
 await page.locator('#buscarReservasMGK').fill('lucia');
 assert.equal(await page.locator('.mgk-compact-reserva-resumen').count(),1);assert.match(await page.locator('.mgk-compact-reserva-resumen h3').innerText(),/Lucía/);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'buscarReservasMGK');await page.locator('#buscarReservasMGK').blur();
 await capture(page,'resumen-busqueda-'+suffix);
 await page.locator('#buscarReservasMGK').fill('');await page.locator('#filtrarReservasMGK').selectOption('pago');await page.locator('#filtrarReservasMGK').blur();
 assert.match(await page.locator('#alcanceReservasMGK').innerText(),/6 de 7 reservas/);await capture(page,'resumen-pago-pendiente-'+suffix);
 await page.locator('#filtrarReservasMGK').selectOption('aceptacion');await page.locator('#filtrarReservasMGK').blur();
 assert.doesNotMatch(await page.locator('.mgk-compact-reservas-lista').innerText(),/Rosa/);await capture(page,'resumen-sin-aceptar-'+suffix);
 await page.locator('#filtrarReservasMGK').selectOption('');
 await page.locator('[data-action="abrir-reserva"]').first().click();
 for(const tab of ['enviar','cobrar','imprimir','mas']){
  await page.locator('.mgk-reserva-detalle [data-tab="'+tab+'"]').click();
  await capture(page,'resumen-detalle-'+tab+'-'+suffix);
 }
 await page.locator('[data-action="volver-reservas"]').click();
 await page.evaluate(()=>{window.__fixture.failReservations=true;});
 await page.locator('[data-action="actualizar-reservas"]').click();
 await page.locator('.mgk-reservas-sincronizacion.mgk-compact-error').waitFor();
 assert.equal(await page.locator('.mgk-compact-reserva-resumen').count(),3);
 await capture(page,'resumen-error-'+suffix);
 await context.close();
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.MAGGYK_CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{for(const viewport of [{width:360,height:740},{width:390,height:780}])await run(browser,viewport);assert.deepEqual(errors,[]);}
 finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({report,errors},null,2));}
 console.log('Owner summary mobile views passed: '+report.length+' captures at 360×740 and 390×780; no scrolling, clipped controls or browser errors.');
})().catch(e=>{console.error(e);process.exitCode=1;});
