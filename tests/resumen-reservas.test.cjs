/* Owner summary contracts. Only in-memory fixtures; no real API or tickets. */
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const code=fs.readFileSync(path.join(root,'v15.js'),'utf8').split("fg.addEventListener('submit'")[0];
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const receipt='2026-12-10T20:00:00Z';
const entry=(n,data={})=>({id:id(n),invitacion:id(100+n),numero_paquete:n,cliente:'Invitado '+n,consumiciones:2,tipo_consumo:'bebidas',envio:'pendiente',utilizada:false,anulada:false,...data});
const group=(n,nombre,entradas,pending=0,modern=true)=>({id:id(1000+n),token:id(2000+n),nombre,evento:{id:id(3000+n),fecha:'2026-12-12T19:00:00Z'},total:100,abonado:100-pending,pendiente:pending,...(modern?{seguimiento_version:240}:{}),entradas});
function fixture(){
 return [
  group(1,'Lucía',[
   entry(1,{responsable:true,recepcion_aceptada_en:receipt,envio_confirmacion:'manual_publico'}),
   entry(2,{envio_confirmacion:'manual_jefe'}),
   entry(3,{recepcion_aceptada_en:receipt}),
   entry(4,{envio:'confirmado',envio_estado:'anterior',qr_guardado_en:receipt}),
   entry(5,{envio:'preparado'}),
   entry(6,{utilizada:true}),
   entry(7,{anulada:true,utilizada:true,recepcion_aceptada_en:receipt,envio_confirmacion:'manual_jefe'})
  ],15),
  group(2,'Eva',[entry(1,{responsable:true,recepcion_aceptada_en:receipt})]),
  group(3,'Rosa',[entry(1)],10,false),
  group(4,'Frank',[entry(1),entry(2)])
 ];
}
function setup(){
 const dom=new JSDOM('<div id="menu"><div id="emision"><div id="v15Reservas"></div><div id="reservaResultado" hidden></div></div></div>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://maggyk.test/'});
 const w=dom.window,state={groups:fixture(),calls:[],reply:null};
 w.rolActual='admin';w.localActualMGK={id:id(70000)};w.el=id=>w.document.getElementById(id);w.aviso=()=>{};w.confirm=()=>true;
 w.nombreNegocioMGK=()=> 'MAGGYK';w.numeroEntradaMGK=t=>t.numero_paquete;w.ordenarEntradasMGK=t=>[...t].sort((a,b)=>a.numero_paquete-b.numero_paquete);w.tituloEntradaMGK=t=>'Entrada '+t.numero_paquete;
 w.rpc=async(name,params)=>{state.calls.push({name,params});assert.equal(name,'mgk_v15_admin');assert.equal(params.p_accion,'listar_todas');return state.reply?state.reply():structuredClone(state.groups);};
 w.eval(code+'\nObject.assign(window,{cargarGruposV15,resumenReservaV242,abrirReservaV15,mostrarListaReservasV15,mostrarResultadoReservaV15,__summaryState:estadoReservasV242});');return {dom,w,doc:w.document,state};
}
const data=o=>JSON.parse(JSON.stringify(o));
const defer=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
async function run(){
 const {dom,w,doc,state}=setup();
 await w.cargarGruposV15();
 assert.deepEqual(data(w.resumenReservaV242(state.groups[0])),{total:6,repartidas:3,aceptadas:2,accesos:1},'Exclude cancelled tickets and count manual OR accepted exactly once, including the organiser');
 assert.equal(w.resumenReservaV242(state.groups[2]).aceptadas,null,'Legacy rows without receipt fields must not pretend to have zero acceptances');
 assert.equal(doc.querySelectorAll('.mgk-compact-reserva-resumen').length,3);
 const lucia=doc.querySelector('[data-reserva="'+state.groups[0].id+'"]');
 assert.match(lucia.textContent,/6 entradas/);assert.equal(lucia.querySelector('.mgk-reservas-progreso').textContent,'2 aceptadas · 1 acceso');
 assert.match(doc.querySelector('[data-reserva="'+state.groups[2].id+'"]').textContent,/Aceptación sin datos/);
 assert.match(doc.querySelector('#alcanceReservasMGK').textContent,/4 de 4 reservas · 10 entradas/);
 const buscar=doc.querySelector('#buscarReservasMGK');buscar.focus();buscar.value='lucia';buscar.setSelectionRange(2,2);buscar.dispatchEvent(new w.Event('input'));
 assert.equal(doc.activeElement,buscar);assert.equal(buscar.selectionStart,2);assert.equal(doc.querySelectorAll('.mgk-compact-reserva-resumen').length,1);assert.match(doc.querySelector('#alcanceReservasMGK').textContent,/1 de 4 reservas · 6 entradas/);
 await w.cargarGruposV15();
 assert.equal(doc.activeElement.id,'buscarReservasMGK');assert.equal(doc.activeElement.value,'lucia');assert.equal(doc.activeElement.selectionStart,2,'A successful refresh preserves search text, focus and caret');
 const clear=doc.querySelector('#buscarReservasMGK');clear.value='';clear.dispatchEvent(new w.Event('input'));
 const filter=doc.querySelector('#filtrarReservasMGK');filter.value='pago';filter.dispatchEvent(new w.Event('change'));
 assert.match(doc.querySelector('#alcanceReservasMGK').textContent,/2 de 4 reservas · 7 entradas/);
 filter.value='aceptacion';filter.dispatchEvent(new w.Event('change'));
 assert.deepEqual([...doc.querySelectorAll('.mgk-compact-reserva-resumen h3')].map(n=>n.textContent),['Lucía','Frank']);
 filter.value='';filter.dispatchEvent(new w.Event('change'));
 doc.querySelector('.mgk-compact-paginacion [data-direction="next"]').click();
 assert.equal(doc.querySelectorAll('.mgk-compact-reserva-resumen').length,1);assert.match(doc.querySelector('.mgk-compact-reserva-info h3').textContent,/Frank/);
 await w.cargarGruposV15();assert.match(doc.querySelector('.mgk-compact-reserva-info h3').textContent,/Frank/,'Refresh retains the current page');
 w.abrirReservaV15(state.groups[0]);
 assert.deepEqual([...doc.querySelectorAll('.mgk-reservas-contadores strong')].map(n=>n.textContent),['3','2','1']);
 assert.deepEqual([...doc.querySelectorAll('.mgk-reservas-contadores span')].map(n=>n.textContent),['Repartidas','Aceptadas','Accesos']);
 assert.match(doc.querySelector('.mgk-pago-pendiente').textContent,/acceso permitido/);
 w.mostrarListaReservasV15();
 const last=doc.querySelector('[data-reservas-sync]').textContent;
 state.reply=async()=>{throw Error('Network failed');};
 assert.equal(await w.cargarGruposV15(),null);
 assert.match(doc.querySelector('[data-reservas-sync]').textContent,/No se pudo actualizar\. Datos de (?:la 1:|las \d\d:)/);
 assert.equal(doc.querySelector('[data-reservas-sync]').getAttribute('role'),'alert');
 assert.equal(doc.querySelectorAll('.mgk-compact-reserva-resumen').length,1,'Failed refresh retains the last complete list');
 assert.equal(doc.querySelector('[data-action="actualizar-reservas"]').disabled,false);
 state.reply=null;await w.cargarGruposV15();assert.match(doc.querySelector('[data-reservas-sync]').textContent,/Actualizado a (?:la 1:|las \d\d:)/);assert.ok(last);

 // A late response cannot overwrite a more recent response.
 const older=defer(),newer=defer();let n=0;state.reply=()=>++n===1?older.promise:newer.promise;
 const first=w.cargarGruposV15();const second=w.cargarGruposV15();
 assert.match(doc.querySelector('[data-reservas-sync]').textContent,/Actualizando/);
 newer.resolve([group(9,'Respuesta nueva',[entry(1)])]);await second;
 older.resolve([group(8,'Respuesta antigua',[entry(1)])]);await first;
 assert.match(doc.querySelector('.mgk-compact-reserva-info h3').textContent,/Respuesta nueva/);

 // List refresh returning after a user opens an editor must preserve their draft.
 for(const fail of [false,true])for(const hostClass of ['mgk-editor-reserva','mgk-envios']){
  state.reply=null;await w.cargarGruposV15();w.mostrarListaReservasV15();
  const pending=defer();state.reply=()=>pending.promise;const read=w.cargarGruposV15();
  w.abrirReservaV15(state.groups[0]);
  const card=doc.querySelector('.mgk-reserva-detalle');card.classList.add(hostClass);card.replaceChildren();
  const draft=doc.createElement('input');draft.value='Borrador sin guardar';card.append(draft);draft.focus();
  if(fail)pending.reject(Error('Offline'));else pending.resolve(structuredClone(state.groups));await read;
  assert.equal(draft.isConnected,true);assert.equal(draft.value,'Borrador sin guardar');assert.equal(doc.activeElement,draft);
 }
 // Editing a payment while a read is pending remains safe even after focus moves.
 state.reply=null;await w.cargarGruposV15();w.__summaryState.actualizado=new w.Date('2026-12-10T18:07:08Z');w.abrirReservaV15(state.groups[0]);
 doc.querySelector('[data-tab="cobrar"]').click();
 const oldStatus=doc.querySelector('[data-reservas-detalle]'),oldText=oldStatus.textContent;
 const payment=doc.querySelector('[data-panel="cobrar"] input');
 const waiting=defer();state.reply=()=>waiting.promise;const refresh=w.cargarGruposV15();
 payment.focus();payment.value='3.50';payment.dispatchEvent(new w.Event('input',{bubbles:true}));payment.blur();
 waiting.resolve(structuredClone(state.groups));await refresh;
 assert.equal(payment.isConnected,true);assert.equal(payment.value,'3.50');assert.equal(oldStatus.textContent,oldText,'A preserved detail must keep the timestamp of the figures it actually shows');
 // The result shown after creating/editing is also protected while editing.
 state.reply=null;w.mostrarResultadoReservaV15(state.groups[0],'Reserva actualizada');
 const resultHost=doc.querySelector('#reservaResultado .mgk-reserva-detalle');resultHost.classList.add('mgk-editor-reserva');
 const draft=doc.createElement('input');draft.value='Otro borrador';resultHost.append(draft);
 await w.cargarGruposV15();assert.equal(draft.isConnected,true);
 resultHost.classList.remove('mgk-editor-reserva');draft.remove();state.groups[0].entradas[1].recepcion_aceptada_en=receipt;
 await w.cargarGruposV15();assert.equal(doc.querySelectorAll('#reservaResultado .mgk-reservas-contadores strong')[1].textContent,'3','Refreshing a normal result updates its displayed counters');

 // Changing venue and failing cannot expose the previous venue's cached rows or a fake zero.
 w.mostrarListaReservasV15();w.localActualMGK={id:id(70001)};state.reply=async()=>{throw Error('Offline');};await w.cargarGruposV15();
 assert.equal(doc.querySelectorAll('.mgk-compact-reserva-resumen').length,0);assert.doesNotMatch(doc.querySelector('#v15Reservas').textContent,/Lucía|Eva|Rosa|Frank/);
 assert.equal(doc.querySelector('#alcanceReservasMGK').hidden,true);assert.match(doc.querySelector('.mgk-compact-error').textContent,/No se pudo actualizar/);
 w.rolActual='portero';assert.equal(await w.cargarGruposV15(),null);assert.equal(doc.querySelector('#v15Reservas').childNodes.length,0);
 dom.window.close();
 console.log('Owner summary: receipt/manual distinctions, cancellation, filters, focus, refresh errors/races, editor preservation and venue isolation passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
