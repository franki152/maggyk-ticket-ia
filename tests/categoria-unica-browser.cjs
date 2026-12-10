/* Mobile layout regression for selecting just one category. All HTTP and RPC
 * are isolated by openPage; this never creates a real reservation. */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {openPage}=require('./compact-browser-smoke.cjs');
const {installReservationFixtures}=require('./reservas-editar-fixtures.cjs');
const out=path.resolve(__dirname,'../../categoria-preview');fs.mkdirSync(out,{recursive:true});
const report=[],errors=[];
async function capture(page,name){
 await page.evaluate(()=>window.scrollTo(0,0));
 const sizes=await page.evaluate(()=>{
  const visible=e=>e.getClientRects().length&&(!e.checkVisibility||e.checkVisibility())&&getComputedStyle(e).visibility!=='hidden';
  return {x:Math.max(0,document.documentElement.scrollWidth-innerWidth),y:Math.max(0,document.documentElement.scrollHeight-innerHeight),clipped:[...document.querySelectorAll('button,input,select,a')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.top< -1||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1;}).map(e=>e.id||e.textContent)};
 });
 report.push({name,...sizes});await page.screenshot({path:path.join(out,name+'.png')});console.log(JSON.stringify({name,...sizes}));
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.MAGGYK_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const viewport of [{width:360,height:740},{width:390,height:780}]){
   const {context,page}=await openPage(browser,viewport);page.on('pageerror',e=>errors.push(e.message));const suffix=viewport.width+'x'+viewport.height;
   await page.locator('#crearReservaCompacta').click();
   await page.locator('#formGrupo [name=nombre]').fill('Evento prueba');await page.locator('#formGrupo [name=fecha]').fill('2099-12-12');await page.locator('#formGrupo [name=personas]').fill('1');
   await page.locator('#reservaSiguiente').click();
   await page.locator('#formGrupo [name=mixto]').fill('0');
   assert.equal(await page.locator('#formGrupo [name=num_copas]').isVisible(),false);
   assert.equal(await page.locator('#formGrupo [name=num_bebidas]').inputValue(),'2');
   await capture(page,'crear-bebidas-'+suffix);await page.locator('#reservaSiguiente').click();
   assert.equal(await page.locator('#formGrupo [name=pc]').isVisible(),false);
   assert.equal(await page.locator('#formGrupo [name=pr]').inputValue(),'15');
   await capture(page,'crear-bebidas-precio-'+suffix);
   await page.locator('#reservaAnterior').click();await page.locator('#formGrupo [name=mixto]').fill('1');await page.locator('#reservaSiguiente').click();
   assert.equal(await page.locator('#formGrupo [name=pr]').isVisible(),false);
   assert.equal(await page.locator('#formGrupo [name=pc]').inputValue(),'30');
   await capture(page,'crear-copas-precio-'+suffix);await page.locator('#volverReservasCompacto').click();
   await page.evaluate(installReservationFixtures);
   await page.evaluate(async()=>{cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);await cargarGruposV15();});
   await page.locator('[data-action=abrir-reserva]').first().click();await page.locator('[data-action=modificar-reserva]').click();await page.locator('#editarReserva_anadir').click();
   await page.locator('#editarReserva_copas').fill('0');await page.locator('#editarReserva_bebidas').fill('1');
   assert.equal(await page.locator('#editarReserva_num_copas').isVisible(),false);
   await capture(page,'ampliar-bebidas-'+suffix);await page.locator('#editarReservaRevisar').click();
   assert.equal(await page.locator('#editarReserva_precio_copas').isVisible(),false);assert.equal(await page.locator('#editarReserva_precio_bebidas').inputValue(),'15');
   await capture(page,'ampliar-bebidas-precio-'+suffix);await page.locator('#editarReservaRevisar').click();
   await capture(page,'ampliar-bebidas-revisar-'+suffix);
   assert.equal(await page.evaluate(()=>window.__fixture.edits.some(x=>x.action!=='ver')),false,'Review has not saved an addition');
   await context.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(report.filter(r=>r.x>2||r.y>2||r.clipped.length),[],'Single-category forms must fit the viewport');
  console.log('OK: single-category create/add forms fit both mobile viewports with only relevant fields');
 }finally{await browser.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({report,errors},null,2));}
})().catch(err=>{console.error(err);process.exit(1);});
