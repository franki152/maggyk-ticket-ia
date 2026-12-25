/* Editor real, reservas y llamadas RPC de prueba sin conexiones externas. */
const assert=require('node:assert/strict');
const {JSDOM,VirtualConsole}=require('jsdom');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const {installReservationFixtures}=require('./reservas-editar-fixtures.cjs');
const read=f=>readFileSync(resolve(__dirname,'..',f),'utf8');
const html=read('index.html');
const app=[html.split('<script>')[1].split('</script>')[0],...['locales.js','negocios.js','v15.js','mobile.js','compact.js','reservas-editar.js'].map(read)].join('\n');
const tick=()=>new Promise(r=>setTimeout(r,25));
function conBarra(g,minutos){
 g.barra_libre_minutos=minutos;g.iva_tipo=10;
 for(const t of g.entradas)Object.assign(t,{barra_libre_minutos:minutos,tipo_consumo:'barra_libre',consumiciones:0,consumidas:0,precio:55});
 g.total=g.entradas.length*60.5;g.pendiente=g.total-g.abonado;
}
async function prueba(fn){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM(html,{url:'https://example.test/?configurar=jefe',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
 const w=dom.window,doc=w.document;
 try{
  Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});
  w.URL.createObjectURL=()=> 'blob:https://example.test/isolated';w.URL.revokeObjectURL=()=>{};
  w.eval('('+installFixtures.toString()+')()');w.eval('('+installReservationFixtures.toString()+')()');
  const {groups,edits}=w.__fixture;
  conBarra(groups[0],180);conBarra(groups[1],180);
  const otra=JSON.parse(JSON.stringify(groups[2]));otra.id=w.crypto.randomUUID();conBarra(otra,120);groups.push(otra);
  w.eval(app);await tick();
  const host=doc.createElement('article');doc.body.append(host);
  const campo=n=>host.querySelector('#editarReserva_'+n);
  const pulsar=async selector=>{const b=host.querySelector(selector);assert.ok(b,selector);b.click();await tick();};
  const abrir=g=>w.abrirEditorReservaMGK(g,host);
  const enviar=()=>pulsar('#editarReservaRevisar');
  const guardar=()=>pulsar('#editarReservaConfirmar');
  const cambios=()=>edits.filter(e=>e.action!=='ver');
  const aviso=()=>host.querySelector('#editarReservaEstado').textContent;
  await abrir(groups[0]);
  await fn({host,groups,campo,pulsar,abrir,enviar,guardar,cambios,aviso});
  assert.deepEqual(errors,[]);
 }finally{w.close();}
}
(async()=>{
 await prueba(async({host,campo,pulsar,enviar,guardar,cambios,aviso})=>{
  assert.match(host.textContent,/Barra libre · 3 horas/);
  await pulsar('#editarReserva_datos');campo('inicio').value='23:30';campo('fin').value='02:29';
  await enviar();assert.match(aviso(),/barra libre/);assert.equal(cambios().length,0);
  campo('fin').value='02:30';await enviar();await guardar();
  assert.equal(cambios()[0].data.fin,'02:30');
 });
 await prueba(async({host,campo,pulsar,enviar,guardar,cambios,aviso})=>{
  await pulsar('#editarReserva_anadir');
  assert.equal(campo('copas'),null);assert.equal(campo('num_bebidas'),null);
  assert.equal(campo('precio_bebidas').value,'55');
  campo('bebidas').value='65';await enviar();assert.match(aviso(),/100 personas/);
  campo('bebidas').value='2';campo('precio_bebidas').value='52.345';await enviar();assert.match(aviso(),/precio/);
  campo('precio_bebidas').value='52.50';campo('ropero').checked=true;await enviar();
  assert.match(host.textContent,/Barra libre · 3 horas/);assert.match(host.querySelector('table').textContent,/2\.?293,50/);
  assert.equal(cambios().length,0);await pulsar('#editarReservaCorregir');
  assert.equal(campo('precio_bebidas').value,'52.5');assert.equal(campo('ropero').checked,true);
  await enviar();await guardar();
  const {action,data}=cambios()[0];assert.equal(action,'anadir');
  const {grupo,revision,solicitud,...oferta}=data;
  assert.deepEqual(oferta,{copas:0,bebidas:2,num_copas:3,num_bebidas:1,precio_copas:0,precio_bebidas:52.5,ropero:true,barra_libre_minutos:180});
 });
 for(const una of [false,true])await prueba(async({host,groups,campo,pulsar,abrir,enviar,guardar,cambios})=>{
  groups[0].entradas[3].anulada=true;
  await abrir(groups[0]);
  await pulsar('#editarReserva_oferta');
  assert.deepEqual(Array.from(campo('alcance').options,o=>o.value),['barra_libre','una']);
  const elegido=groups[0].entradas[2].id;
  if(una){campo('alcance').value='una';campo('alcance').onchange();campo('entrada').value=elegido;}
  await enviar();assert.equal(campo('tipo_consumo'),null);assert.equal(campo('consumiciones'),null);
  campo('precio').value='58';campo('ropero').checked=true;await enviar();assert.match(host.textContent,/3 horas/);
  await guardar();const {action,data}=cambios()[0];assert.equal(action,'oferta');
  assert.deepEqual(Object.keys(data).sort(),['entradas','grupo','precio','revision','ropero','solicitud']);
  assert.equal(data.precio,58);assert.equal(data.ropero,true);
  if(una)assert.deepEqual(Array.from(data.entradas),[elegido]);
  else assert.deepEqual(Array.from(data.entradas),Array.from(groups[0].entradas).filter(t=>!t.anulada).map(t=>t.id));
 });
 await prueba(async({host,groups,campo,pulsar,abrir,enviar,guardar,cambios,aviso})=>{
  await pulsar('#editarReserva_fusionar');
  assert.deepEqual(Array.from(campo('origen').options,o=>o.value),['',groups[1].id]);
  campo('origen').value=groups[1].id;groups[1].barra_libre_minutos=120;
  await enviar();assert.match(aviso(),/duración/);assert.equal(cambios().length,0);
  groups[1].barra_libre_minutos=180;await enviar();assert.match(host.textContent,/Barra libre · 3 horas · 38/);
  await guardar();assert.equal(cambios().length,0);
  campo('confirmar_union').checked=true;await guardar();assert.equal(cambios()[0].action,'fusionar');
  await abrir(groups[2]);await pulsar('#editarReserva_fusionar');
  assert.equal(campo('origen'),null);assert.match(host.textContent,/compatible/);
 });
 console.log('OK: edición de barra libre, horario nocturno, nuevos pases con IVA, ofertas y unión compatible');
})().catch(err=>{console.error(err);process.exit(1);});
