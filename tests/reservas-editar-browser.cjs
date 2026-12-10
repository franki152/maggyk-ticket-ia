/* Editing UI smoke: app-only rendering, isolated data, never real requests. */
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {openPage}=require('./compact-browser-smoke.cjs'),{installReservationFixtures}=require('./reservas-editar-fixtures.cjs');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'..','edicion-preview');fs.mkdirSync(out,{recursive:true});
const report=[],errors=[];
async function shot(page,name){
 await page.evaluate(()=>window.scrollTo(0,0));
 const info=await page.evaluate(()=>{
  const visible=e=>e.getClientRects().length&&(!e.checkVisibility||e.checkVisibility())&&getComputedStyle(e).visibility!=='hidden';
  const controls=[...document.querySelectorAll('button,input,select,a')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.top< -1||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1;}).map(e=>e.id||e.textContent);
  return {x:Math.max(0,document.documentElement.scrollWidth-innerWidth),y:Math.max(0,document.documentElement.scrollHeight-innerHeight),controls};
 });
 report.push({name,...info});await page.screenshot({path:path.join(out,name+'.png')});console.log(JSON.stringify({name,...info}));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const viewport of [{width:360,height:740},{width:390,height:780}]){
   const {context,page}=await openPage(browser,viewport);page.on('pageerror',e=>errors.push(e.message));const suf=viewport.width+'x'+viewport.height;
   await page.evaluate(installReservationFixtures);await page.addScriptTag({path:path.join(root,'reservas-editar.js')});await page.addStyleTag({path:path.join(root,'reservas-editar.css')});
   await page.evaluate(async()=>{cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);await cargarGruposV15();});
   await page.locator('[data-action="abrir-reserva"]').first().click();await shot(page,'detalle-modificar-'+suf);
   await page.locator('[data-action="modificar-reserva"]').click();await page.locator('#editarReserva_datos').waitFor();await shot(page,'modificar-menu-'+suf);
   await page.locator('#editarReserva_datos').click();await shot(page,'modificar-datos-'+suf);await page.locator('#editarReserva_nombre').fill('Reserva B actualizada');await page.locator('#editarReservaRevisar').click();await shot(page,'modificar-datos-revisar-'+suf);await page.locator('#editarReservaCorregir').click();await page.locator('#editarReservaVolver').click();
   await page.locator('#editarReserva_anadir').click();await page.locator('#editarReserva_copas').fill('1');await page.locator('#editarReserva_bebidas').fill('1');await shot(page,'modificar-personas-'+suf);await page.locator('#editarReservaRevisar').click();await shot(page,'modificar-personas-precios-'+suf);await page.locator('#editarReservaRevisar').click();await shot(page,'modificar-personas-revisar-'+suf);assert.match(await page.locator('.mgk-edit-comparacion').innerText(),/38/);await page.locator('#editarReservaCorregir').click();await page.locator('#editarReservaVolver').click();await page.locator('#editarReservaVolver').click();
   await page.locator('#editarReserva_cobro').click();await page.locator('#editarReserva_abonado').fill('502.50');await page.locator('#editarReserva_motivo').fill('Corrección del anticipo');await shot(page,'modificar-cobro-'+suf);await page.locator('#editarReservaRevisar').click();await shot(page,'modificar-cobro-revisar-'+suf);await page.locator('#editarReservaCorregir').click();await page.locator('#editarReservaVolver').click();
   await page.locator('#editarReserva_oferta').click();await shot(page,'modificar-oferta-elegir-'+suf);await page.locator('#editarReservaRevisar').click();await shot(page,'modificar-oferta-'+suf);await page.locator('#editarReserva_consumiciones').selectOption('2');await page.locator('#editarReservaRevisar').click();await shot(page,'modificar-oferta-revisar-'+suf);await page.locator('#editarReservaCorregir').click();await page.locator('#editarReservaVolver').click();await page.locator('#editarReservaVolver').click();
   await page.locator('#editarReserva_fusionar').click();await page.locator('#editarReserva_origen').waitFor();await page.locator('#editarReserva_origen').selectOption('00000000-0000-4000-8000-000000000801');await shot(page,'modificar-union-'+suf);await page.locator('#editarReservaRevisar').click();await page.locator('#editarReserva_confirmar_union').waitFor();await shot(page,'modificar-union-revisar-'+suf);await page.locator('#editarReserva_confirmar_union').check();await page.evaluate(()=>{window.__fixture.groups[0].revision='r2';});await page.locator('#editarReservaConfirmar').click();await page.locator('#editarReservaActualizar').waitFor();await shot(page,'modificar-reserva-cambiada-'+suf);await page.locator('#editarReservaActualizar').click();await page.locator('#editarReserva_fusionar').click();await page.locator('#editarReserva_origen').selectOption('00000000-0000-4000-8000-000000000801');await page.locator('#editarReservaRevisar').click();await page.locator('#editarReserva_confirmar_union').check();await page.locator('#editarReservaConfirmar').click();await page.locator('#reservaResultado').waitFor({state:'visible'});assert.match(await page.locator('#reservaResultado').innerText(),/38 entradas/);await shot(page,'modificar-union-guardada-'+suf);
   await context.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(report.filter(r=>r.x>2||r.y>2||r.controls.length),[],'Editors must fit mobile viewport');
  console.log('OK: reservation editor compact in both viewports, reviewed and saved merged fixture only');
 }finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({report,errors},null,2));}
})().catch(err=>{console.error(err);process.exit(1);});
