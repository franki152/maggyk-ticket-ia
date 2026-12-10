/* Operational door checks against the actual UI. All requests are intercepted
 * by compact-browser-fixtures; no real tickets or production services are used.
 */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {openPage}=require('./compact-browser-smoke.cjs');

async function door(browser,run){
 const {context,page}=await openPage(browser,{width:360,height:740},'?configurar=personal&puesto=puerta','portero');
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.locator('#puertaReservasMGK article').first().waitFor();
  await run(page);
  assert.deepEqual(errors,[],'No unhandled browser errors');
 }finally{await context.close();}
}
async function deferredNetwork(page){
 await page.evaluate(()=>{
  const original=rpc;
  window.__ops={validations:[],summaries:[],original};
  rpc=async function(name,args){
   if(name==='mgk_validar_auto')return new Promise((resolve,reject)=>{
    window.__ops.validations.push({args,fail:()=>reject(Error('Respuesta de prueba perdida')),complete:async()=>resolve(await original(name,args))});
   });
   if(name==='mgk_puerta_reservas'){
    const snapshot=await original(name,args);
    return new Promise((resolve,reject)=>window.__ops.summaries.push({complete:()=>resolve(snapshot),fail:()=>reject(Error('Resumen de prueba no disponible'))}));
   }
   return original(name,args);
  };
 });
}
async function startValidation(page,index){
 await page.evaluate(index=>{window.__validation=validar(window.__fixture.groups[0].entradas[index].codigo);},index);
}
async function compactResult(page){
 const size=await page.evaluate(()=>({height:document.documentElement.scrollHeight,width:document.documentElement.scrollWidth,viewportHeight:innerHeight,viewportWidth:innerWidth}));
 assert.ok(size.height<=size.viewportHeight+2,JSON.stringify(size));
 assert.ok(size.width<=size.viewportWidth+2,JSON.stringify(size));
}

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  await door(browser,async page=>{
   await page.evaluate(()=>validar(window.__fixture.groups[0].entradas[0].codigo));
   assert.match(await page.locator('#v15Puerta').innerText(),/ACCESO AUTORIZADO/);
   assert.match(await page.locator('#v15Puerta').innerText(),/NO ENTREGAR VALES/);
   await deferredNetwork(page);
   await page.locator('#codigo').fill(await page.evaluate(()=>window.__fixture.groups[0].entradas[1].codigo));
   await page.locator('#validar button').click();
   await page.waitForFunction(()=>window.__ops.validations.length===1);
   assert.equal(await page.locator('#v15Puerta').getAttribute('data-state'),'validando');
   assert.equal(await page.locator('#v15Puerta').getAttribute('aria-busy'),'true');
   assert.doesNotMatch(await page.locator('#v15Puerta').innerText(),/ACCESO AUTORIZADO|PAGO COMPLETO|1 \/ 25/);
   assert.equal(await page.locator('#camara').isDisabled(),true);
   assert.equal(await page.locator('#codigo').isDisabled(),true);
   assert.equal(await page.locator('#validar button').isDisabled(),true);
   await compactResult(page);
   await page.evaluate(async()=>{await validar(window.__fixture.groups[0].entradas[2].codigo);await document.querySelector('#camara').onclick();});
   assert.equal(await page.evaluate(()=>window.__ops.validations.length),1,'No overlapping manual or camera admission');
   await page.evaluate(()=>window.__ops.validations[0].complete());
   await page.waitForFunction(()=>window.__ops.summaries.length===1);
   assert.equal(await page.locator('#v15Puerta').getAttribute('data-state'),'VALIDA');
   assert.match(await page.locator('#v15Puerta').innerText(),/2 \/ 25/);
   assert.equal(await page.locator('#camara').isDisabled(),false,'A slow summary cannot discard the next camera scan');
   assert.equal(await page.locator('#validar button').isDisabled(),false,'A slow summary cannot block the next manual admission');
   await page.locator('#camara').click();
   assert.doesNotMatch(await page.locator('#v15Puerta').textContent(),/ACCESO AUTORIZADO/,'Opening the camera removes the previous green result');
   await page.evaluate(()=>{window.__cameraValidation=window.__scan(window.__fixture.groups[0].entradas[2].codigo);});
   await page.waitForFunction(()=>window.__ops.validations.length===2);
   assert.equal(await page.locator('#v15Puerta').getAttribute('data-state'),'validando');
   await page.evaluate(()=>window.__ops.validations[1].complete());
   await page.waitForFunction(()=>window.__ops.summaries.length===2);
   await page.evaluate(()=>window.__ops.summaries[1].complete());
   await page.waitForFunction(()=>document.querySelector('#puertaReservasMGK article').textContent.includes('3 / 25'));
   await page.evaluate(()=>window.__ops.summaries[0].complete());
   assert.match(await page.locator('#v15Puerta').innerText(),/3 \/ 25/);
   assert.match(await page.locator('#puertaReservasMGK article').first().innerText(),/3 \/ 25/,'An older summary must not roll the count backwards');
   await compactResult(page);
  });
  console.log('OK: pending admission clears previous green, locks controls, and a slow or reordered summary cannot lose the next entry');

  await door(browser,async page=>{
   await page.evaluate(()=>{
    const original=Html5Qrcode.prototype.stop;
    window.__stopResolvers=[];
    Html5Qrcode.prototype.stop=function(){return new Promise(resolve=>window.__stopResolvers.push(async()=>{await original.call(this);resolve();}));};
   });
   await page.locator('#camara').click();
   await page.evaluate(()=>{
    const tickets=window.__fixture.groups[0].entradas;
    window.__firstScan=window.__scan(tickets[0].codigo);
    window.__duplicateFrame=window.__scan(tickets[0].codigo);
    window.__nextFrame=window.__scan(tickets[1].codigo);
   });
   await page.waitForFunction(()=>window.__fixture.apiCalls.filter(c=>c.name==='mgk_validar_auto').length===1);
   assert.equal(await page.evaluate(()=>window.__fixture.groups[0].entradas.filter(t=>t.utilizada).length),1);
   assert.equal(await page.locator('#camara').isDisabled(),true);
   assert.equal(await page.locator('#validar button').isDisabled(),true);
   await page.evaluate(()=>window.__stopResolvers[0]());
   await page.evaluate(()=>window.__firstScan);
   assert.equal(await page.locator('#v15Puerta').getAttribute('data-state'),'VALIDA');
   assert.match(await page.locator('#v15Puerta').innerText(),/1 \/ 25/);
   assert.doesNotMatch(await page.locator('#v15Puerta').innerText(),/QR YA UTILIZADO/);
   assert.equal(await page.evaluate(()=>window.__fixture.apiCalls.filter(c=>c.name==='mgk_validar_auto').length),1,'Only the first decoded frame gets submitted');
   assert.equal(await page.locator('#camara').isDisabled(),false);
  });
  console.log('OK: repeated or different camera frames during a slow stop produce exactly one validation');

  await door(browser,async page=>{
   await page.evaluate(()=>validar(window.__fixture.groups[0].entradas[0].codigo));
   await page.evaluate(()=>{
    const original=rpc;window.__originalDoorRpc=original;
    rpc=async(name,args)=>{
     const response=await original(name,args);
     if(name==='mgk_validar_auto')throw Error('Conexión perdida después de registrar');
     return response;
    };
   });
   await page.evaluate(()=>validar(window.__fixture.groups[0].entradas[1].codigo));
   assert.equal(await page.locator('#v15Puerta').getAttribute('data-state'),'error');
   assert.match(await page.locator('#v15Puerta').innerText(),/ACCESO SIN CONFIRMAR/);
   assert.doesNotMatch(await page.locator('#v15Puerta').innerText(),/ACCESO AUTORIZADO|PAGO COMPLETO|\/ 25/);
   assert.equal(await page.locator('#camara').isDisabled(),false);
   await page.evaluate(async()=>{rpc=window.__originalDoorRpc;await validar(window.__fixture.groups[0].entradas[1].codigo);});
   assert.match(await page.locator('#v15Puerta').innerText(),/QR YA UTILIZADO/);
   assert.match(await page.locator('#v15Puerta').innerText(),/2 \/ 25/);
   assert.equal(await page.evaluate(()=>window.__fixture.groups[0].entradas.filter(t=>t.utilizada).length),2,'A retry cannot create a second admission after a lost response');
   await page.evaluate(()=>{
    rpc=async(name,args)=>name==='mgk_puerta_reservas'?Promise.reject(Error('Resumen no disponible')):window.__originalDoorRpc(name,args);
   });
   await page.evaluate(()=>validar(window.__fixture.groups[0].entradas[2].codigo));
   await page.waitForFunction(()=>document.querySelector('#v15Aforo').textContent.includes('No se pudo actualizar'));
   assert.equal(await page.locator('#v15Puerta').getAttribute('data-state'),'VALIDA','A summary error cannot undo a confirmed admission');
   assert.match(await page.locator('#v15Puerta').innerText(),/3 \/ 25/);
   await page.evaluate(()=>{rpc=async(name,args)=>name==='mgk_validar_auto'?null:window.__originalDoorRpc(name,args);});
   await page.evaluate(()=>validar(window.__fixture.groups[0].entradas[3].codigo));
   assert.equal(await page.locator('#v15Puerta').getAttribute('data-state'),'error');
   assert.doesNotMatch(await page.locator('#v15Puerta').innerText(),/ACCESO AUTORIZADO/);
   await page.evaluate(()=>validar('no-es-un-qr'));
   assert.match(await page.locator('#v15Puerta').innerText(),/QR NO VÁLIDO/);
   assert.equal(await page.locator('#validar button').isDisabled(),false);
  });
  console.log('OK: uncertain network responses never show green; subsequent duplicate scan preserves one use; summary failure preserves a confirmed admission');

  for(const change of ['session','venue'])await door(browser,async page=>{
   await deferredNetwork(page);
   await startValidation(page,0);
   await page.waitForFunction(()=>window.__ops.validations.length===1);
   await page.evaluate(change=>{
    if(change==='session'){window.mgkTransicionSesion=true;revisionSesionMGK++;rolActual='';menu.hidden=true;}
    else window.localActualMGK={id:'00000000-0000-4000-8000-000000070001',nombre:'Otra vista de prueba'};
   },change);
   await page.evaluate(()=>window.__ops.validations[0].complete());
   await page.evaluate(()=>window.__validation);
   assert.notEqual(await page.locator('#v15Puerta').getAttribute('data-state'),'VALIDA');
   assert.doesNotMatch(await page.locator('#v15Puerta').textContent(),/ACCESO AUTORIZADO|Frank/);
   assert.equal(await page.evaluate(()=>window.__ops.summaries.length),0,'No late summary from an old session or venue');
  });
  console.log('OK: late responses cannot paint an authorization after changing session or venue');

  await door(browser,async page=>{
   await page.evaluate(()=>{
    const original=Html5Qrcode.prototype.start;
    Html5Qrcode.prototype.start=function(...args){return new Promise(resolve=>{window.__openCamera=async()=>{await original.apply(this,args);resolve();};});};
   });
   await page.locator('#camara').click();
   await page.evaluate(()=>detener());
   assert.equal(await page.locator('#camara').isDisabled(),true,'Do not start a second camera while the first is still opening');
   await page.evaluate(()=>window.__openCamera());
   await page.waitForFunction(()=>!document.querySelector('#camara').disabled);
   assert.equal(await page.locator('#parar').isHidden(),true);
   assert.equal(await page.locator('#lector').textContent(),'');
   await page.evaluate(()=>window.__scan(window.__fixture.groups[0].entradas[0].codigo));
   assert.equal(await page.evaluate(()=>window.__fixture.apiCalls.filter(c=>c.name==='mgk_validar_auto').length),0,'A late camera callback cannot submit after stopping');
   await page.evaluate(()=>{window.Html5Qrcode=class{constructor(){throw Error('Cámara no disponible');}};});
   await page.locator('#camara').click();
   assert.match(await page.locator('#resultado').textContent(),/No se pudo abrir la cámara/);
   assert.equal(await page.locator('#codigo').isDisabled(),false);
   assert.equal(await page.locator('#camara').isDisabled(),false);
  });
  console.log('OK: stopping a camera during startup ignores late frames; unavailable camera restores manual validation');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
