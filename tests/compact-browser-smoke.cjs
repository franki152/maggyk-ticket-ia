/* Local-only visual and interaction checks. Run with Playwright available and
 * MAGGYK_CHROMIUM_PATH pointing to a compatible executable when required.
 * Every HTTP request is fulfilled from this checkout or blocked; RPC is mocked.
 */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const root=path.resolve(__dirname,'..');
const out=path.resolve(process.env.MAGGYK_PREVIEW_DIR||path.join(root,'..','compact-preview'));
fs.mkdirSync(out,{recursive:true});
const origin='https://maggyk.test';
const report=[],errors=[];
const strict=process.argv.includes('--strict');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
async function openPage(browser,viewport,url='?configurar=jefe',role='admin',options={}){
 const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:true,hasTouch:true,acceptDownloads:true});
 await context.addInitScript(installFixtures,{role,signedIn:options.signedIn,venueName:options.venueName,venueTheme:options.venueTheme});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin)return route.fulfill({status:200,contentType:'text/javascript',body:''});
  const relative=u.pathname==='/'?'index.html':u.pathname.slice(1);
  const target=path.resolve(root,relative);
  if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return route.fulfill({status:404,body:''});
  return route.fulfill({status:200,contentType:mime[path.extname(target)]||'application/octet-stream',body:fs.readFileSync(target)});
 });
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push({url:page.url(),message:e.message}));
 page.on('dialog',d=>d.accept());
 await page.goto(origin+'/'+url,{waitUntil:'domcontentloaded'});
 if(url.includes('#'))await page.locator('main.panel').waitFor({state:'visible'});
 else if(options.signedIn===false)await page.locator('#login').waitFor({state:'visible'});
 else if(role==='ninguno')await page.locator('#altaNegocioMGK').waitFor({state:'visible'});
 else await page.locator('#menu').waitFor({state:'visible'});
 return {context,page};
}
async function runOwnerViewport(browser,viewport){
 const suffix=viewport.width+'x'+viewport.height;
 const {context,page}=await openPage(browser,viewport,'','ninguno',{signedIn:false});
 await page.locator('#entrar').waitFor({state:'visible'});
 assert.equal(await page.locator('#elegirEmpleadoMGK').isVisible(),true);
 await capture(page,'propietario-acceso-'+suffix);
 await page.locator('#accesoCrearMGK').click();
 await page.locator('#registroEmailMGK').fill('buyer@example.test');
 await page.locator('#registroClaveMGK').fill('Isolated-buyer-2030');
 await page.locator('#registroRepetirMGK').fill('Isolated-buyer-2030');
 assert.equal(await page.locator('#elegirEmpleadoMGK').isVisible(),false);
 await capture(page,'propietario-registro-'+suffix);
 await page.locator('#registroNegocioMGK button[type=submit]').click();
 await page.locator('#confirmarCorreoMGK').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>window.__fixture.apiCalls.some(call=>call.name==='mgk_negocio')),false);
 await capture(page,'propietario-confirmar-correo-'+suffix);
 await page.locator('#registroCodigoDetallesMGK>summary').click();
 await capture(page,'propietario-codigo-correo-'+suffix);
 await page.locator('#registroOtpMGK').fill('123456');
 await page.getByRole('button',{name:'Confirmar código',exact:true}).click();
 await page.locator('#altaNegocioFormMGK').waitFor({state:'visible'});
 await page.locator('#altaNegocioNombreMGK').fill('Sala Aurora');
 await page.locator('#altaNegocioTemasMGK [data-tema=elegante]').click();
 await capture(page,'propietario-nuevo-negocio-'+suffix);
 await page.getByRole('button',{name:'Crear mi negocio',exact:true}).click();
 await page.locator('#altaNegocioListaMGK').waitFor({state:'visible'});
 assert.match(await page.locator('#altaNegocioCodigoMGK').inputValue(),/^MGK-[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
 await assertFullCodeVisible(page,'#altaNegocioCodigoMGK');
 await page.locator('#altaNegocioListaMGK .mgk-codigo-fila button').click();
 assert.equal(await page.evaluate(()=>window.__fixture.clipboard),await page.locator('#altaNegocioCodigoMGK').inputValue());
 await capture(page,'propietario-codigo-acceso-'+suffix);
 await page.locator('#altaNegocioContinuarMGK').click();await page.locator('#menu').waitFor({state:'visible'});
 assert.equal(await page.locator('.mgk-compact-reserva-resumen').count(),0);
 assert.equal(await page.locator('header h1').innerText(),'Sala Aurora');
 await capture(page,'negocio-nuevo-vacio-'+suffix);
 await page.locator('#abrirConfiguracionMGK').click();await page.locator('#configTab_locales').click();
 await page.waitForFunction(()=>document.querySelector('#codigoNegocioMGK').value.startsWith('MGK-'));
 await assertFullCodeVisible(page,'#codigoNegocioMGK');
 await capture(page,'negocio-diseno-elegante-'+suffix);
 await page.locator('#negocioNombreMGK').fill('Aurora Eventos');
 for(const tema of ['neon','noche']){
  await page.locator('#negocioTemasMGK [data-tema='+tema+']').click();
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  await page.waitForFunction(tema=>document.documentElement.dataset.mgkTema===tema,tema);
  assert.equal(await page.locator('header h1').innerText(),'Aurora Eventos');
  await capture(page,'negocio-diseno-'+tema+'-'+suffix);
 }
 await context.close();
 const {context:staffContext,page:staff}=await openPage(browser,viewport,'?configurar=personal','portero',{signedIn:false});
 assert.equal(await staff.locator('#accesoNegocioTabsMGK').isVisible(),false);
 await staff.locator('#selectorPuestoMGK').waitFor({state:'visible'});
 await capture(staff,'empleado-elegir-puesto-'+suffix);
 await staffContext.close();
 for(const [name,hash] of [['entrada','#entrada=00000000-0000-4000-8000-000000005001'],['resguardo','#resguardo=00000000-0000-4000-8000-000000009001']]){
  const {context:publicContext,page:publicPage}=await openPage(browser,viewport,hash,'admin',{venueName:'Sala Aurora',venueTheme:'neon'});
  await publicPage.waitForFunction(()=>document.querySelector('header h1').textContent==='Sala Aurora');
  assert.equal(await publicPage.locator('html').getAttribute('data-mgk-tema'),'neon');
  assert.equal(await publicPage.evaluate(()=>window.__fixture.apiCalls.some(call=>call.name==='mgk_negocio')),false);
  assert.equal(await publicPage.locator('#codigoNegocioMGK').inputValue(),'');
  assert.doesNotMatch(await publicPage.locator('main.panel').innerText(),/pagado|pagada|pendiente|€|MGK-[0-9A-F]{4}/i);
  if(name==='entrada')assert.match(await publicPage.locator('a[download]').getAttribute('download'),/^Sala-Aurora-/);
  await capture(publicPage,'negocio-'+name+'-marca-publica-'+suffix);
  await publicContext.close();
 }
}
async function assertFullCodeVisible(page,selector){
 const sizes=await page.locator(selector).evaluate(input=>{
  const style=getComputedStyle(input),ctx=document.createElement('canvas').getContext('2d');ctx.font=style.font;
  return {text:ctx.measureText(input.value).width+(parseFloat(style.letterSpacing)||0)*Math.max(0,input.value.length-1),available:input.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)};
 });
 assert.ok(sizes.text<=sizes.available,'The complete owner access code fits without horizontal scrolling');
}
async function runAccountIsolation(browser,viewport){
 const suffix=viewport.width+'x'+viewport.height;
 for(const change of ['logout','remote-account']){
  const {context,page}=await openPage(browser,viewport);
  await page.locator('.mgk-compact-reserva-resumen').first().waitFor();
  assert.match(await page.locator('#v15Reservas').innerText(),/Frank/);
  await page.locator('#modoPuerta').click();
  await page.evaluate(()=>validar(window.__fixture.groups[0].entradas[0].codigo));
  assert.match(await page.locator('#v15Puerta').innerText(),/Frank/);
  await page.locator('#modoRopero').click();await page.locator('#ropTabPerchas').click();
  assert.ok(await page.locator('[data-ocupada=true]').count()>0);
  if(change==='logout'){
   await page.locator('#abrirConfiguracionMGK').click();await page.locator('#salir').click();
   await page.locator('#login').waitFor({state:'visible'});
  }
  await page.evaluate(change=>{
   const state=window.__fixture;
   state.role='admin';state.userId='00000000-0000-4000-8000-000000074001';state.email='another-buyer@example.test';
   state.activeLocal='00000000-0000-4000-8000-000000070001';state.owned=[state.activeLocal];state.failReservations=true;state.persist();
   if(change==='remote-account')state.emitAuth('SIGNED_IN');
  },change);
  if(change==='logout'){
   await page.locator('#email').fill('another-buyer@example.test');await page.locator('#password').fill('Another-buyer-2030');
   await page.locator('#formLogin button').click();
  }
  await page.waitForFunction(()=>window.localActualMGK?.id==='00000000-0000-4000-8000-000000070001'&&!document.querySelector('#menu').hidden);
  await page.locator('#modoEmitir').click();
  await page.locator('#v15Reservas .mgk-compact-error').waitFor({state:'visible'});
  await capture(page,'cuenta-b-'+change+'-sin-datos-previos-'+suffix);
  for(const selector of ['#v15Reservas','#puertaReservasMGK','#v15Puerta'])assert.doesNotMatch(await page.locator(selector).textContent(),/Frank|Eva|Rosa/,'Previous owner data cannot survive an account change, even if the new fetch fails');
  await page.locator('#modoRopero').click();await page.locator('#ropTabPerchas').click();
  assert.equal(await page.locator('[data-ocupada=true]').count(),0,'Previous owner occupied hangers cannot survive account changes');
  await context.close();
 }
}
async function capture(page,name){
 await page.evaluate(()=>window.scrollTo(0,0));
 const info=await page.evaluate(()=>{
  const visible=e=>{
   if(!e.getClientRects().length||getComputedStyle(e).visibility==='hidden'||(e.checkVisibility&&!e.checkVisibility()))return false;
   for(let p=e.parentElement;p;p=p.parentElement)if(p.matches('details:not([open])')&&!p.querySelector(':scope > summary')?.contains(e))return false;
   return true;
  };
  const rect=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),bottom:Math.round(r.bottom)}};
  const label=e=>e.id||e.getAttribute('aria-label')||e.textContent.trim().slice(0,65);
  const clipped=[...document.querySelectorAll('button,input,select,summary,a')].filter(e=>visible(e)&&e.getBoundingClientRect().width>0).filter(e=>{
   const r=e.getBoundingClientRect();return r.top< -1||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1;
  }).map(e=>({label:label(e),...rect(e)}));
  const containers=[...document.querySelectorAll('main,section,div,form')].filter(e=>visible(e)&&e.clientHeight>0&&e.scrollHeight>e.clientHeight+2&&['auto','scroll','hidden'].includes(getComputedStyle(e).overflowY)).map(e=>({label:label(e),height:e.clientHeight,scrollHeight:e.scrollHeight,overflow:getComputedStyle(e).overflowY}));
  return {viewport:{width:innerWidth,height:innerHeight},height:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight),width:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),clipped,containers,mainChildren:[...document.querySelectorAll('#menu > *')].filter(visible).map(e=>({label:label(e),...rect(e)}))};
 });
 info.name=name;info.overflowY=Math.max(0,info.height-info.viewport.height);info.overflowX=Math.max(0,info.width-info.viewport.width);
 report.push(info);
 await page.screenshot({path:path.join(out,name+'.png'),fullPage:false});
 console.log(JSON.stringify({name,overflowY:info.overflowY,overflowX:info.overflowX,clipped:info.clipped.length,containers:info.containers.length}));
}
async function runViewport(browser,viewport){
 const suffix=viewport.width+'x'+viewport.height;
 const {context:adminContext,page:admin}=await openPage(browser,viewport);
 await admin.locator('.mgk-compact-reserva-resumen').first().waitFor();
 assert.equal(await admin.locator('.mgk-compact-reserva-resumen').count(),3);
 await capture(admin,'jefe-'+suffix);
 await admin.locator('[data-lista="reservas"] [data-direction="next"]').click();
 assert.match(await admin.locator('#v15Reservas').innerText(),/Lucía/);
 await admin.evaluate(()=>cargarGruposV15());
 assert.match(await admin.locator('#v15Reservas').innerText(),/Lucía/);
 await admin.locator('[data-lista="reservas"] [data-direction="prev"]').click();
 await admin.locator('[data-action="abrir-reserva"]').first().click();
 await capture(admin,'reserva-enviar-'+suffix);
 await admin.locator('[data-tab="cobrar"]').click();
 await capture(admin,'reserva-cobrar-'+suffix);
 await admin.locator('[data-tab="imprimir"]').click();
 await capture(admin,'reserva-imprimir-'+suffix);
 await admin.locator('[data-tab="mas"]').click();
 await capture(admin,'reserva-mas-'+suffix);
 await admin.locator('[data-action="volver-reservas"]').click();
 await admin.locator('#crearReservaCompacta').click();
 await capture(admin,'crear-paso1-'+suffix);
 await admin.locator('#formGrupo [name="nombre"]').fill('Prueba compacta');
 await admin.locator('#formGrupo [name="fecha"]').fill('2099-12-12');
 await admin.locator('#formGrupo [name="personas"]').fill('30');
 await admin.locator('#reservaSiguiente').click();
 assert.equal(await admin.locator('#formGrupo').getAttribute('data-paso'),'2');
 await capture(admin,'crear-paso2-'+suffix);
 await admin.locator('#formGrupo [name="mixto"]').fill('10');
 await admin.locator('#formGrupo [name="num_copas"]').selectOption('2');
 await admin.locator('#formGrupo [name="num_bebidas"]').selectOption('3');
 await admin.locator('#reservaSiguiente').click();
 assert.equal(await admin.locator('#formGrupo').getAttribute('data-paso'),'3');
 await capture(admin,'crear-paso3-'+suffix);
 await admin.locator('#generarReserva').click();
 await admin.locator('#reservaResultado').waitFor({state:'visible'});
 const created=await admin.evaluate(()=>window.__fixture.created);
 assert.equal(created.length,1);assert.equal(created[0].copas,10);assert.equal(created[0].bebidas,20);assert.equal(created[0].num_copas,2);assert.equal(created[0].num_bebidas,3);
 await capture(admin,'reserva-creada-'+suffix);
 await admin.locator('#abrirConfiguracionMGK').click();
 await capture(admin,'configuracion-'+suffix);
 await admin.locator('#equipoTab_clave').click();await capture(admin,'configuracion-clave-'+suffix);
 await admin.locator('#equipoTab_instalar').click();await capture(admin,'configuracion-instalar-'+suffix);
 await admin.evaluate(()=>{window.MaggykAndroid={shareApp:async options=>{window.__fixture.sharedApk=options;}};});
 await admin.locator('#compartirEquipoMGK').click();
 assert.match(await admin.locator('#estadoCompartirEquipoMGK').innerText(),/APK preparada/);
 assert.equal(await admin.locator('#estadoCompartirEquipoMGK').isVisible(),true);
 await capture(admin,'configuracion-compartir-apk-'+suffix);
 await admin.evaluate(()=>{window.MaggykAndroid.shareApp=async()=>{throw Error('Chooser unavailable');};});
 await admin.locator('#compartirEquipoMGK').click();
 assert.match(await admin.locator('#estadoCompartirEquipoMGK').innerText(),/No se pudo compartir la APK/);
 assert.equal(await admin.locator('#enlaceEquipoMGK').isVisible(),true);
 await capture(admin,'configuracion-compartir-error-'+suffix);
 await admin.evaluate(()=>{window.MaggykAndroid={version:'19.0'};});
 await admin.locator('#compartirEquipoMGK').click();
 assert.match(await admin.locator('#estadoCompartirEquipoMGK').innerText(),/Enlace de instalación/);
 assert.doesNotMatch(await admin.locator('#estadoCompartirEquipoMGK').innerText(),/APK/);
 await capture(admin,'configuracion-compartir-enlace-'+suffix);
 await admin.locator('#configTab_locales').click();
 await admin.locator('#tabLocalListaMGK').click();
 await capture(admin,'configuracion-locales-'+suffix);
 await admin.locator('#crearLocalDetallesMGK>summary').click();
 await capture(admin,'configuracion-nuevo-local-'+suffix);
 await admin.locator('#crearLocalDetallesMGK>summary').click();
 await admin.locator('#cerrarConfiguracionMGK').click();
 await admin.locator('#modoPuerta').click();
 await admin.locator('#abrirConfiguracionMGK').click();
 await admin.locator('#configTab_eventos').click();
 await admin.locator('#eventos').waitFor({state:'visible'});
 await capture(admin,'configuracion-eventos-desde-puerta-'+suffix);
 await admin.locator('#nuevoEvento summary').click();
 await capture(admin,'configuracion-evento-nuevo-'+suffix);
 await admin.locator('#nuevoEvento summary').click();
 await admin.locator('#admin details').last().locator('summary').click();
 await capture(admin,'configuracion-gestionar-eventos-'+suffix);
 await admin.locator('#cerrarConfiguracionMGK').click();
 await admin.evaluate(()=>validar(window.__fixture.groups[0].entradas[0].codigo));
 assert.equal(await admin.locator('.mgk-reserva-puerta').count(),2);
 await capture(admin,'jefe-puerta-validada-'+suffix);
 await admin.locator('#modoRopero').click();
 await admin.locator('#ropTabPerchas').click();
 await admin.locator('[data-percha]').first().waitFor();
 await capture(admin,'jefe-ropero-perchas-'+suffix);
 await adminContext.close();

 const {context:venueContext,page:venue}=await openPage(browser,viewport);
 await venue.locator('.mgk-compact-reserva-resumen').first().waitFor();
 await venue.locator('#abrirConfiguracionMGK').click();await venue.locator('#configTab_locales').click();await venue.locator('#tabLocalListaMGK').click();
 await venue.locator('#seleccionarLocalMGK').selectOption('00000000-0000-4000-8000-000000070001');
 await venue.locator('#cambiarLocalBotonMGK').click();
 await venue.waitForFunction(()=>document.querySelector('#versionMGK').textContent.includes('Local de prueba B'));
 assert.equal(await venue.locator('.mgk-compact-reserva-resumen').count(),0);
 assert.doesNotMatch(await venue.locator('#v15Reservas').innerText(),/Frank|Eva|Rosa/);
 await capture(venue,'local-b-reservas-vacias-'+suffix);
 await venue.locator('#modoPuerta').click();
 await venue.evaluate(()=>validar(window.__fixture.groups[0].entradas[0].codigo));
 assert.match(await venue.locator('#v15Puerta').innerText(),/QR NO VÁLIDO/);
 assert.equal(await venue.locator('.mgk-reserva-puerta').count(),0);
 await capture(venue,'local-b-rechaza-qr-ajeno-'+suffix);
 await venue.locator('#modoRopero').click();await venue.locator('#ropTabPerchas').click();
 await venue.locator('[data-percha="1"]').waitFor();
 assert.equal(await venue.locator('[data-percha="1"]').getAttribute('data-ocupada'),'false');
 await capture(venue,'local-b-ropero-vacio-'+suffix);
 await venue.locator('#abrirConfiguracionMGK').click();await venue.locator('#configTab_locales').click();await venue.locator('#tabLocalListaMGK').click();
 await venue.locator('#crearLocalDetallesMGK>summary').click();
 await venue.locator('#nombreLocalMGK').fill('Nuevo local de prueba');
 await venue.getByRole('button',{name:'Crear local',exact:true}).click();
 await venue.waitForFunction(()=>document.querySelector('#versionMGK').textContent.includes('Nuevo local de prueba'));
 assert.equal(await venue.locator('.mgk-compact-reserva-resumen').count(),0);
 await capture(venue,'local-nuevo-creado-'+suffix);
 await venue.locator('#abrirConfiguracionMGK').click();await venue.locator('#configTab_locales').click();await venue.locator('#tabLocalListaMGK').click();
 await venue.locator('#seleccionarLocalMGK').selectOption('00000000-0000-4000-8000-000000070000');
 await venue.locator('#cambiarLocalBotonMGK').click();
 await venue.locator('.mgk-compact-reserva-resumen').first().waitFor();
 assert.match(await venue.locator('#v15Reservas').innerText(),/Frank/);
 await venueContext.close();

 const {context:doorContext,page:door}=await openPage(browser,viewport,'?configurar=personal&puesto=puerta','portero');
 await door.locator('.mgk-reserva-puerta').first().waitFor();
 assert.equal(await door.locator('.mgk-reserva-puerta').count(),3);
 await capture(door,'puerta-lista-'+suffix);
 await door.locator('#camara').click();await door.locator('#parar').waitFor({state:'visible'});
 await capture(door,'puerta-camara-'+suffix);
 const code=await door.evaluate(()=>window.__fixture.groups[0].entradas[0].codigo);
 await door.evaluate(code=>window.__scan(code),code);
 assert.equal(await door.locator('#v15Puerta').getAttribute('data-state'),'VALIDA');
 assert.match(await door.locator('#v15Puerta').innerText(),/1 \/ 25/);
 assert.match(await door.locator('#v15Puerta').innerText(),/NO ENTREGAR VALES/);
 await capture(door,'puerta-validada-'+suffix);
 await door.evaluate(code=>validar(code),code);
 assert.equal(await door.locator('#v15Puerta').getAttribute('data-state'),'error');
 assert.match(await door.locator('#v15Puerta').innerText(),/1 \/ 25/);
 await capture(door,'puerta-duplicada-'+suffix);
 await doorContext.close();

 const {context:ropContext,page:rop}=await openPage(browser,viewport,'?configurar=personal&puesto=ropero','portero');
 await rop.locator('#ropTabsCompacto').waitFor({state:'visible'});
 await capture(rop,'ropero-guardar-'+suffix);
 await rop.locator('#ropScanPercha').click();await rop.locator('#ropStopPercha').waitFor({state:'visible'});
 await capture(rop,'ropero-camara-'+suffix);
 await rop.evaluate(()=>window.__scan('MAGGYK-PERCHA-012'));
 await rop.locator('#ropGuardar button').click();await rop.locator('#ropResguardo').waitFor({state:'visible'});
 await capture(rop,'ropero-resguardo-'+suffix);
 await rop.locator('#ropOcultar').click();
 await rop.locator('#ropTabRecoger').click();
 await capture(rop,'ropero-recoger-'+suffix);
 const receipt=await rop.evaluate(()=>window.__fixture.ropa.find(t=>t.percha===12).codigo);
 await rop.locator('#ropCodigoManual').fill(receipt);
 await rop.locator('#ropBuscarManual').click();await rop.waitForFunction(()=>!document.querySelector('#ropRecoger button').disabled);
 assert.equal(await rop.locator('#ropPanelRecoger canvas').count(),0);
 await capture(rop,'ropero-localizada-'+suffix);
 await rop.locator('#ropRecoger button').click();
 await rop.waitForFunction(()=>document.querySelector('#ropRecoger button').disabled);
 await rop.locator('#ropTabPerchas').click();
 assert.equal(await rop.locator('[data-percha]').count(),20);
 await rop.locator('[data-percha="1"]').click();
 await rop.locator('#ropPaginaSiguiente').click();
 await rop.locator('[data-percha="21"]').click();
 await rop.locator('#ropActualizar').click();
 assert.match(await rop.locator('#ropLiberarSeleccionadas').innerText(),/\(2\)/);
 await rop.locator('#ropPaginaAnterior').click();
 assert.equal(await rop.locator('[data-percha="1"]').getAttribute('aria-pressed'),'true');
 await capture(rop,'ropero-perchas-'+suffix);
 await rop.locator('#ropLiberarSeleccionadas').click();
 assert.deepEqual(await rop.evaluate(()=>window.__fixture.releases[0].perchas.map(t=>t.percha)),[1,21]);
 await ropContext.close();

 const {context:publicContext,page:publicPage}=await openPage(browser,viewport,'#grupo=00000000-0000-4000-8000-000000000200');
 await publicPage.locator('.mgk-compact-entrada').first().waitFor();
 assert.equal(await publicPage.locator('.mgk-compact-entrada').count(),3);
 assert.match(await publicPage.locator('main.panel').innerText(),/Tu entrada · RESPONSABLE/);
 assert.match(await publicPage.locator('main.panel').innerText(),/24 entradas de invitados/);
 assert.doesNotMatch(await publicPage.locator('main.panel').innerText(),/pago|pagado|pagada|precio|€|pendiente/i);
 assert.equal(await publicPage.locator('.mgk-compact-entradas [data-entrada="00000000-0000-4000-8000-000000001000"]').count(),0);
 await capture(publicPage,'grupo-publico-'+suffix);
 await publicPage.getByRole('button',{name:'Preparar envío',exact:true}).first().click();
 await capture(publicPage,'grupo-preparado-'+suffix);
 await publicPage.getByRole('button',{name:'Instagram',exact:true}).click();
 assert.match(await publicPage.evaluate(()=>window.__fixture.clipboard),/#entrada=/);
 await capture(publicPage,'grupo-instagram-'+suffix);
 assert.equal(await publicPage.evaluate(()=>window.__fixture.groups[0].entradas[1].envio),'preparado');
 await publicPage.locator('[data-action=confirmar-envio]').click();
 assert.equal(await publicPage.evaluate(()=>window.__fixture.groups[0].entradas[1].envio),'confirmado');
 await publicPage.getByRole('button',{name:'Ver mi QR',exact:true}).click();
 await publicPage.locator('.mgk-entrada-individual img').waitFor({state:'visible'});
 assert.match(await publicPage.locator('main.panel').innerText(),/RESPONSABLE DEL EVENTO/);
 await capture(publicPage,'responsable-qr-'+suffix);
 await publicContext.close();
 const {context:plainGroupContext,page:plainGroup}=await openPage(browser,viewport,'#grupo=00000000-0000-4000-8000-000000000204');
 await plainGroup.locator('.mgk-compact-entrada').first().waitFor();
 assert.equal(await plainGroup.locator('.mgk-compact-entrada').count(),3);
 assert.equal(await plainGroup.getByRole('button',{name:'Ver mi QR',exact:true}).count(),0);
 await capture(plainGroup,'grupo-sin-responsable-'+suffix);
 await plainGroup.getByRole('button',{name:'Preparar envío',exact:true}).first().click();
 await capture(plainGroup,'grupo-sin-responsable-preparado-'+suffix);
 await plainGroupContext.close();
 const {context:ticketContext,page:ticketPage}=await openPage(browser,viewport,'#entrada=00000000-0000-4000-8000-000000005001');
 await ticketPage.locator('main.panel img').waitFor({state:'visible'});
 assert.doesNotMatch(await ticketPage.locator('main.panel').innerText(),/pago|pagado|pagada|precio|€|pendiente/i);
 const save=ticketPage.getByRole('link',{name:'↓ Guardar entrada QR',exact:true});
 const saveBox=await save.boundingBox();
 assert.ok(saveBox.height>=52&&saveBox.width>=300,'Prominent save button');
 const downloadPromise=ticketPage.waitForEvent('download');
 await save.click();
 const download=await downloadPromise;
 assert.equal(download.suggestedFilename(),'MAGGYK-00000000-0000-4000-8000-000000003001.png');
 const png=fs.readFileSync(await download.path());
 assert.equal(png.subarray(1,4).toString(),'PNG');
 assert.equal(png.readUInt32BE(16),900);assert.equal(png.readUInt32BE(20),1320);
 await capture(ticketPage,'entrada-publica-'+suffix);
 await ticketContext.close();
 const {context:receiptContext,page:receiptPage}=await openPage(browser,viewport,'#resguardo=00000000-0000-4000-8000-000000009001');
 await receiptPage.locator('.ropTarjetaCliente canvas').waitFor({state:'visible'});
 await capture(receiptPage,'resguardo-publico-'+suffix);
 await receiptContext.close();
}
module.exports={openPage,capture,runViewport,runOwnerViewport,runAccountIsolation};
if(require.main===module)(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const viewport of [{width:360,height:740},{width:390,height:780}]){await runViewport(browser,viewport);await runOwnerViewport(browser,viewport);await runAccountIsolation(browser,viewport);}
  fs.writeFileSync(path.join(out,'layout-report.json'),JSON.stringify({report,errors},null,2));
  assert.deepEqual(errors,[],'Browser page errors');
  if(strict)assert.deepEqual(report.filter(r=>r.overflowY>2||r.overflowX>2||r.clipped.length||r.containers.length).map(r=>r.name),[],'Unexpected scrolling or clipped controls');
  console.log('OK: browser flows with isolated data, page navigation, single-use QR, creation and wardrobe selection');
 }finally{await browser.close();fs.writeFileSync(path.join(out,'layout-report.json'),JSON.stringify({report,errors},null,2));}
})().catch(e=>{console.error(e);process.exit(1);});
