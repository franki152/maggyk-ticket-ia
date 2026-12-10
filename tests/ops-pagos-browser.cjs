/* Mobile payment layout and interaction states using local fixtures only.
 * No database calls, charges, real tickets or production requests are made. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {openPage}=require('./compact-browser-smoke.cjs');
const reports=[];

async function checkLayout(page,name,viewport){
 const metrics=await page.evaluate(()=>{
  const visible=e=>{
   if(!e.getClientRects().length||getComputedStyle(e).visibility==='hidden'||(e.checkVisibility&&!e.checkVisibility()))return false;
   for(let p=e.parentElement;p;p=p.parentElement)if(p.matches('details:not([open])')&&!p.querySelector(':scope > summary')?.contains(e))return false;
   return true;
  };
  const label=e=>e.id||e.getAttribute('aria-label')||e.textContent.trim().slice(0,65);
  const clipped=[...document.querySelectorAll('button,input,select,summary,a')].filter(visible).filter(e=>{
   const r=e.getBoundingClientRect();return r.width>0&&(r.top< -1||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1);
  }).map(e=>({label:label(e),top:Math.round(e.getBoundingClientRect().top),bottom:Math.round(e.getBoundingClientRect().bottom)}));
  const containers=[...document.querySelectorAll('main,section,div,form')].filter(e=>visible(e)&&e.clientHeight>0&&e.scrollHeight>e.clientHeight+2&&['auto','scroll','hidden','clip'].includes(getComputedStyle(e).overflowY)).map(e=>({label:label(e),height:e.clientHeight,scrollHeight:e.scrollHeight}));
  return {height:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight),width:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),screenHeight:innerHeight,screenWidth:innerWidth,clipped,containers};
 });
 const report={state:name,viewport:viewport.width+'x'+viewport.height,...metrics};reports.push(report);
 if(process.env.MAGGYK_PREVIEW_DIR){
  fs.mkdirSync(process.env.MAGGYK_PREVIEW_DIR,{recursive:true});
  await page.screenshot({path:path.join(process.env.MAGGYK_PREVIEW_DIR,'cobrar-'+name+'-'+report.viewport+'.png'),fullPage:false});
 }
 console.log(JSON.stringify(report));
}

async function installDelayedPayments(page){
 await page.evaluate(()=>{
  const original=rpc;window.__opsPago={queue:[]};
  rpc=async(name,args)=>{
   if(name!=='mgk_reserva_cobrar')return original(name,args);
   const d={...args.p_datos};
   return new Promise((resolve,reject)=>{
    window.__opsPago.queue.push({action:args.p_accion,data:d,fail:()=>reject(Error('Conexión interrumpida')),
     finish(estado){
      const g=window.__fixture.groups.find(x=>x.id===d.grupo);
      if(estado==='revisar'){g.abonado=50;g.pendiente=g.total-g.abonado;}
      if(estado==='registrado'){g.abonado+=d.importe;g.pendiente=g.total-g.abonado;g.entradas.forEach(t=>{t.pagada=g.pendiente===0;});}
      resolve({estado,solicitud:d.solicitud,grupo:d.grupo,importe:d.importe,metodo:d.metodo,disponible:true,
       motivo:estado==='revisar'?'El saldo cambió. Revisa el total recibido antes de confirmar un nuevo cobro.':'',reserva:JSON.parse(JSON.stringify(g))});
     }});
   });
  };
 });
}

async function runViewport(browser,viewport){
 const {context,page}=await openPage(browser,viewport);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.locator('[data-action="abrir-reserva"]').first().click();await page.locator('[data-tab="cobrar"]').click();
  await installDelayedPayments(page);
  await checkLayout(page,'normal',viewport);
  await page.locator('[data-panel="cobrar"] input').fill('100');
  await page.locator('[data-action="confirmar-cobro"]').click();await page.waitForFunction(()=>window.__opsPago.queue.length===1);
  assert.equal(await page.locator('[data-panel="cobrar"] input').isDisabled(),true);
  assert.equal(await page.locator('[data-panel="cobrar"] input:visible').count(),0);
  assert.match(await page.locator('[data-cobro-intento]').innerText(),/100,00\s*€\s*·\s*efectivo/);
  assert.equal(await page.locator('[data-action="confirmar-cobro"]').isDisabled(),true);
  await checkLayout(page,'en-curso',viewport);
  await page.evaluate(()=>window.__opsPago.queue[0].fail());
  await page.waitForFunction(()=>!document.querySelector('[data-action="confirmar-cobro"]').disabled&&document.querySelector('[data-cobro-estado]').textContent.includes('Sin confirmación'));
  assert.equal(await page.locator('[data-panel="cobrar"] input').isDisabled(),true);
  await checkLayout(page,'conexion-interrumpida',viewport);

  await page.locator('[data-action="comprobar-cobro"]').click();await page.waitForFunction(()=>window.__opsPago.queue.length===2);
  assert.equal(await page.evaluate(()=>window.__opsPago.queue[1].action),'consultar');
  await checkLayout(page,'comprobando',viewport);
  await page.evaluate(()=>window.__opsPago.queue[1].finish('sin_confirmar'));
  await page.waitForFunction(()=>document.querySelector('[data-cobro-estado]').textContent.includes('Aún no consta'));
  await checkLayout(page,'sin-confirmar',viewport);

  await page.locator('[data-action="confirmar-cobro"]').click();await page.waitForFunction(()=>window.__opsPago.queue.length===3);
  assert.equal(await page.evaluate(()=>window.__opsPago.queue[0].data.solicitud===window.__opsPago.queue[2].data.solicitud),true);
  await page.evaluate(()=>window.__opsPago.queue[2].finish('revisar'));
  await page.waitForFunction(()=>!document.querySelector('[data-panel="cobrar"] input').disabled&&document.querySelector('[data-panel="cobrar"] input').value==='325');
  assert.equal(await page.locator('[data-panel="cobrar"] input').isDisabled(),false);
  assert.equal(await page.locator('[data-panel="cobrar"] input:visible').count(),1);
  assert.equal(await page.locator('[data-cobro-intento]').isVisible(),false);
  assert.equal(await page.locator('[data-panel="cobrar"] input').inputValue(),'325');
  await checkLayout(page,'revisar',viewport);

  await page.locator('[data-action="confirmar-cobro"]').click();await page.waitForFunction(()=>window.__opsPago.queue.length===4);
  assert.notEqual(await page.evaluate(()=>window.__opsPago.queue[3].data.solicitud),await page.evaluate(()=>window.__opsPago.queue[0].data.solicitud));
  await page.evaluate(()=>window.__opsPago.queue[3].finish('registrado'));
  await page.waitForFunction(()=>document.querySelector('[data-panel="cobrar"]').textContent.includes('Pago completo'));
  assert.equal(await page.locator('[data-action="confirmar-cobro"]').count(),0);
  assert.equal(await page.locator('[data-panel="cobrar"] input').count(),0);
  await checkLayout(page,'completo',viewport);
  assert.deepEqual(errors,[],'No unhandled browser errors');
 }finally{await context.close();}
}

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{for(const viewport of [{width:360,height:740},{width:390,height:780}])await runViewport(browser,viewport);}
 finally{await browser.close();}
 const failures=reports.filter(r=>r.height>r.screenHeight+2||r.width>r.screenWidth+2||r.clipped.length||r.containers.length);
 assert.deepEqual(failures,[],'Payment states must fit the whole mobile screen without scrolling or clipped controls');
 console.log('OK: 14 vistas de cobro en 360×740 y 390×780, sin desplazamiento ni controles cortados; consulta y reintento conservan el intento');
})().catch(err=>{console.error(err);process.exit(1);});
