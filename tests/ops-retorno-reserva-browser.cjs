/* Real reservation/editor/shipment UI, isolated RPC fixtures only.
 * Regression: returning from a subview after a payment restored its old balance.
 */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {openPage}=require('./compact-browser-smoke.cjs');
const views=[
 {name:'editor',open:'[data-action="modificar-reserva"]',back:'#editarReservaVolver',host:'.mgk-editor-reserva',error:'#editarReservaEstado'},
 {name:'envios',open:'[data-action="estado-envios"]',back:'#enviosVolver',host:'.mgk-envios',error:'#enviosEstado'}
];
async function setup(browser,run){
 const {context,page}=await openPage(browser,{width:360,height:740});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.locator('[data-action="abrir-reserva"]').first().click();await page.locator('[data-tab="cobrar"]').click();
  await page.evaluate(()=>{
   const original=rpc,clone=x=>JSON.parse(JSON.stringify(x));
   const state=window.__auditReturn={reads:0,payments:[],holdNext:false,failReads:false};
   rpc=async(name,args)=>{
    if(name==='mgk_reserva_editar'&&args.p_accion==='ver'){
     state.reads++;if(state.failReads)throw Error('Conexión de prueba interrumpida');
     const current=clone(window.__fixture.groups.find(g=>g.id===args.p_datos.grupo));current.revision='revision-'+current.abonado;
     if(state.holdNext){state.holdNext=false;return new Promise((resolve,reject)=>{state.finishRead=()=>resolve(current);state.failRead=()=>reject(Error('Lectura de prueba interrumpida'));});}
     return current;
    }
    if(name==='mgk_reserva_envios'&&args.p_accion==='ver')return clone(window.__fixture.groups.find(g=>g.id===args.p_datos.grupo));
    if(name==='mgk_reserva_cobrar')return new Promise(resolve=>{
     state.payments.push(args);state.finishPayment=async()=>resolve(await original(name,args));
    });
    return original(name,args);
   };
  });
  await run(page);assert.deepEqual(errors,[],'No unhandled browser errors');
 }finally{await context.close();}
}
async function startPayment(page){
 await page.locator('[data-panel="cobrar"] input').fill('50');await page.locator('[data-action="confirmar-cobro"]').click();
 await page.waitForFunction(()=>window.__auditReturn.payments.length===1);
}
async function openSubview(page,view){await page.locator(view.open).click();await page.locator(view.back).waitFor();}
async function finishPayment(page){
 await page.evaluate(()=>{window.__fixture.failReservations=true;});
 await page.evaluate(()=>window.__auditReturn.finishPayment());
 await page.waitForFunction(()=>gruposGuardadosV15[0].abonado===50&&!estadoReservasV242.cargando);
}
async function assertCurrent(page,received=50){
 await page.locator('[data-panel="cobrar"]').waitFor({state:'visible'});
 assert.match(await page.locator('[data-panel="cobrar"] .mgk-compact-total').innerText(),new RegExp('Recibido '+received+',00'));
 assert.equal(await page.locator('[data-panel="cobrar"] input').inputValue(),String(375-received));
 assert.equal(await page.evaluate(()=>gruposGuardadosV15[0].abonado),received);
}

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const view of views){
   await setup(browser,async page=>{
    await startPayment(page);await openSubview(page,view);await finishPayment(page);
    assert.match(await page.locator('#resultado').textContent(),/Registrado: 50,00/);
    await page.locator(view.back).click();await assertCurrent(page);
    assert.match(await page.locator('[data-cobro-estado]').innerText(),/Registrado: 50,00/);
    assert.equal(await page.locator('#resultado').textContent(),'','A visible local receipt replaces its identical global notice');
    assert.equal(await page.evaluate(()=>window.__auditReturn.payments.length),1,'Returning does not register another payment');
    const size=await page.evaluate(()=>({height:document.documentElement.scrollHeight,width:document.documentElement.scrollWidth}));
    assert.ok(size.height<=742&&size.width<=362,'Returned payment view fits 360×740: '+JSON.stringify(size));
   });
   console.log('OK: '+view.name+' returns with the confirmed balance even when its auxiliary refresh failed; no duplicate receipt or payment');

   await setup(browser,async page=>{
    await page.evaluate(()=>{const g=window.__fixture.groups[0];g.abonado=80;g.pendiente=295;});
    await openSubview(page,view);
    await page.evaluate(()=>{gruposGuardadosV15[0]={...gruposGuardadosV15[0],abonado:10,pendiente:365};});
    await page.locator(view.back).click();await assertCurrent(page,80);
    assert.equal(await page.evaluate(()=>window.__auditReturn.payments.length),0);
   });
   console.log('OK: '+view.name+' does not replace a fresh server balance with an older cache');

   await setup(browser,async page=>{
    await startPayment(page);await openSubview(page,view);
    const before=await page.evaluate(()=>window.__auditReturn.reads);
    await page.evaluate(()=>{window.__auditReturn.holdNext=true;});
    await page.locator(view.back).click();await page.waitForFunction(()=>typeof window.__auditReturn.finishRead==='function');
    assert.equal(await page.locator(view.back).isDisabled(),true);
    await finishPayment(page);
    await page.evaluate(()=>window.__auditReturn.finishRead());
    await assertCurrent(page);
    assert.equal(await page.evaluate(()=>window.__auditReturn.reads),before+2,'A payment arriving during return requires one fresh reread');
    assert.equal(await page.locator('#resultado').textContent(),'');
   });
   console.log('OK: '+view.name+' discards the old return response when a payment completes during that read');

   await setup(browser,async page=>{
    await startPayment(page);await openSubview(page,view);await finishPayment(page);
    await page.evaluate(()=>{window.__auditReturn.failReads=true;});
    await page.locator(view.back).click();
    await page.waitForFunction(selector=>document.querySelector(selector)?.textContent.includes('Vuelve a pulsar Volver'),view.error);
    assert.equal(await page.locator(view.host).count(),1,'A failed return preserves the subview');
    assert.equal(await page.locator(view.back).isDisabled(),false,'The return remains retryable');
    assert.equal(await page.locator('[data-panel="cobrar"]').count(),0,'An error must not restore the old payment form');
    await page.evaluate(()=>{window.__auditReturn.failReads=false;});
    await page.locator(view.back).click();await assertCurrent(page);
   });
   console.log('OK: '+view.name+' return errors preserve the view and can be retried safely');

   await setup(browser,async page=>{
    await openSubview(page,view);await page.evaluate(()=>{window.__auditReturn.holdNext=true;});
    await page.locator(view.back).click();await page.waitForFunction(()=>typeof window.__auditReturn.finishRead==='function');
    await page.evaluate(()=>mostrarListaReservasV15());
    await page.evaluate(()=>window.__auditReturn.finishRead());
    assert.equal(await page.locator('.mgk-reserva-detalle').count(),0,'Late return cannot reopen a closed reservation');
    assert.ok(await page.locator('[data-action="abrir-reserva"]').count()>0);
   });
   console.log('OK: '+view.name+' ignores its late return after the user has left the reservation');
  }
  await setup(browser,async page=>{
   await startPayment(page);await page.evaluate(()=>{window.__auditReturn.holdNext=true;});
   await page.locator('[data-action="modificar-reserva"]').click();
   await page.waitForFunction(()=>typeof window.__auditReturn.failRead==='function');
   await finishPayment(page);await page.evaluate(()=>window.__auditReturn.failRead());
   await page.locator('[data-action="abrir-reserva"]').first().waitFor();
   assert.equal(await page.locator('.mgk-reserva-detalle').count(),0,'An initial editor-read failure does not restore its stale payment form');
   await page.locator('[data-action="abrir-reserva"]').first().click();await assertCurrent(page);
  });
  console.log('OK: failed initial editor load returns to the list with the confirmed payment preserved');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
