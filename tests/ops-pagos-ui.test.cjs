/* Real reservation/payment UI, isolated in-memory RPC. No live writes. */
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','v15.js'),'utf8').split("fg.addEventListener('submit'")[0];
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const clone=x=>JSON.parse(JSON.stringify(x));
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const group=()=>({id:id(100),token:id(200),nombre:'SYNTHETIC RESERVA',total:100,abonado:0,pendiente:100,seguimiento_version:240,
 evento:{id:id(300),nombre:'SYNTHETIC EVENTO',fecha:'2099-12-12T19:00:00Z',activo:true},
 entradas:[{id:id(400),invitacion:id(500),numero_paquete:1,cliente:'SYNTHETIC RESPONSABLE',responsable:true,tipo_consumo:'bebidas',consumiciones:2,envio:'pendiente',utilizada:false,anulada:false}]});
function backend(){
 const b={groups:[group()],calls:[],ledger:[],requests:new Map(),loseBefore:false,loseAfter:false,listError:false,hook:null,listHook:null};
 b.rpc=async(name,p)=>{
  if(name==='mgk_v15_admin'){assert.equal(p.p_accion,'listar_todas');if(b.listError)throw Error('Network failed');return b.listHook?b.listHook():clone(b.groups);}
  assert.equal(name,'mgk_reserva_cobrar');const d=clone(p.p_datos);b.calls.push({action:p.p_accion,data:d});
  if(b.hook)return b.hook(p);
  if(b.loseBefore){b.loseBefore=false;throw Error('Network failed');}
  const g=b.groups.find(x=>x.id===d.grupo);let record=b.requests.get(d.solicitud);
  if(record)assert.deepEqual(record.data,d,'A pending attempt keeps its UUID and every financial field');
  if(!record&&p.p_accion==='registrar'){
   const stale=g.total!==d.total_esperado||g.abonado!==d.abonado_esperado;
   record={data:d,estado:stale?'revisar':'registrado'};b.requests.set(d.solicitud,record);
   if(!stale){g.abonado+=d.importe;g.pendiente=g.total-g.abonado;b.ledger.push(d);}
  }
  if(b.loseAfter){b.loseAfter=false;throw Error('Response lost after commit');}
  return {estado:record?.estado||'sin_confirmar',grupo:d.grupo,solicitud:d.solicitud,importe:d.importe,metodo:d.metodo,disponible:true,reserva:clone(g)};
 };
 return b;
}
function setup(b=backend(),saved={}){
 const dom=new JSDOM('<div id="menu"><div id="emision"><div id="v15Reservas"></div><div id="reservaResultado" hidden></div></div></div><div id="notice"></div>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://maggyk.test/'}),w=dom.window;
 for(const [key,value]of Object.entries(saved))w.localStorage.setItem(key,value);
 w.rolActual='admin';w.usuarioVistaMGK=id(600);w.revisionSesionMGK=0;w.localActualMGK={id:id(700)};w.el=id=>w.document.getElementById(id);
 const confirms=[];w.confirm=text=>{confirms.push(text);return true;};w.aviso=text=>{w.document.querySelector('#notice').textContent=text;};
 w.nombreNegocioMGK=()=> 'MAGGYK';w.numeroEntradaMGK=t=>t.numero_paquete;w.ordenarEntradasMGK=t=>[...t];w.tituloEntradaMGK=t=>'Entrada '+t.numero_paquete;
 w.rpc=(...args)=>b.rpc(...args);w.cargarAforoV15=async()=>{if(b.listError)throw Error('Auxiliary door read failed');};
 w.eval(code+'\nObject.assign(window,{cargarGruposV15,abrirReservaV15,mostrarListaReservasV15,mostrarResultadoReservaV15});');
 const doc=w.document,q=s=>doc.querySelector(s);
 const open=async()=>{await w.cargarGruposV15();w.abrirReservaV15(clone(b.groups[0]));q('[data-tab="cobrar"]').click();};
 const click=async action=>{const el=q('[data-action="'+action+'"]');assert.ok(el,action);await el.onclick();await tick();};
 const fill=(amount,method='efectivo')=>{q('[data-panel="cobrar"] input').value=String(amount);q('[data-panel="cobrar"] select').value=method;};
 const storage=()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return [k,w.localStorage.getItem(k)];}));
 return {w,doc,q,b,confirms,open,click,fill,storage,close:()=>w.close()};
}
(async()=>{
 // Durable receipt recovery after closing the whole app, including a paid group
 // that no longer has a normal payment form when reloaded.
 const b=backend(),a=setup(b);await a.open();a.fill(100,'tarjeta');b.loseAfter=true;await a.click('confirmar-cobro');
 assert.equal(b.ledger.length,1);assert.equal(b.groups[0].pendiente,0);assert.match(a.q('[data-cobro-estado]').textContent,/Sin confirmación/);
 assert.equal(a.q('[data-panel="cobrar"] input').disabled,true);assert.equal(a.q('[data-panel="cobrar"] input').closest('label').hidden,true);
 assert.match(a.q('[data-cobro-intento]').textContent,/100,00\s*€ · tarjeta/);assert.equal(a.q('#notice').textContent,'','Only the local live state is visible');
 const saved=a.storage(),request=b.calls[0].data;a.close();
 const reopened=setup(b,saved);await reopened.open();assert.ok(reopened.q('[data-action="comprobar-cobro"]'));await reopened.click('comprobar-cobro');
 assert.equal(b.ledger.length,1);assert.deepEqual(b.calls.at(-1),{action:'consultar',data:request});assert.match(reopened.q('[data-panel="cobrar"]').textContent,/Pago completo/);
 assert.match(reopened.q('[data-cobro-estado]').textContent,/Registrado:.*100,00/);assert.equal(Object.keys(reopened.storage()).length,0);reopened.close();

 // A read saying "not yet recorded" never starts a new payment or a new UUID.
 const absent=setup();await absent.open();absent.fill(25,'transferencia');absent.b.loseBefore=true;await absent.click('confirmar-cobro');
 const absentRequest=absent.b.calls[0].data;await absent.click('comprobar-cobro');assert.equal(absent.b.ledger.length,0);assert.match(absent.q('[data-cobro-estado]').textContent,/Aún no consta/);
 assert.equal(absent.q('[data-panel="cobrar"] input').disabled,true);await absent.click('confirmar-cobro');
 assert.equal(absent.b.ledger.length,1);assert.deepEqual(absent.b.calls.at(-1).data,absentRequest);assert.equal(absent.confirms.length,1,'Retry is the same already-confirmed receipt');assert.match(absent.q('[data-cobro-estado]').textContent,/Registrado/);absent.close();

 // Double clicks and rerendering during a request cannot produce a second
 // operation. A late acknowledgment refreshes the current card, not the old one.
 const double=setup();await double.open();double.fill(10);const wait=deferred();double.b.hook=()=>wait.promise;
 const oldButton=double.q('[data-action="confirmar-cobro"]'),first=oldButton.onclick();await tick();await oldButton.onclick();assert.equal(double.b.calls.length,1);
 double.w.mostrarListaReservasV15();double.w.abrirReservaV15(clone(double.b.groups[0]));double.q('[data-tab="cobrar"]').click();
 assert.equal(double.q('[data-action="confirmar-cobro"]').disabled,true);const d=double.b.calls[0].data;
 double.b.groups[0].abonado=10;double.b.groups[0].pendiente=90;wait.resolve({estado:'registrado',grupo:d.grupo,solicitud:d.solicitud,importe:d.importe,metodo:d.metodo,disponible:true,reserva:clone(double.b.groups[0])});await first;await tick();
 assert.equal(double.q('[data-action="confirmar-cobro"]').disabled,false);assert.match(double.q('.mgk-compact-total').textContent,/Recibido 10,00/);
 await oldButton.onclick();assert.equal(double.b.calls.length,1,'Detached stale controls cannot submit again');double.close();

 // Changed balance requires a new explicit review/confirmation. It does not
 // turn the old attempt into an automatic charge with updated expected totals.
 const stale=setup();await stale.open();stale.fill(10);stale.b.groups[0].abonado=20;stale.b.groups[0].pendiente=80;await stale.click('confirmar-cobro');
 assert.equal(stale.b.ledger.length,0);assert.equal(stale.b.calls.length,1);assert.match(stale.q('[data-cobro-estado]').textContent,/no se añadió ningún pago/);
 assert.equal(stale.q('[data-panel="cobrar"] input').disabled,false);assert.equal(stale.q('[data-panel="cobrar"] input').closest('label').hidden,false);assert.equal(stale.q('[data-cobro-intento]').hidden,true);
 assert.match(stale.q('.mgk-compact-total').textContent,/Recibido 20,00/);stale.fill(10);await stale.click('confirmar-cobro');
 assert.equal(stale.confirms.length,2);assert.equal(stale.b.ledger.length,1);assert.notEqual(stale.b.calls[0].data.solicitud,stale.b.calls[1].data.solicitud);assert.equal(stale.b.calls[1].data.abonado_esperado,20);stale.close();

 // A confirmed payment remains confirmed even if refreshing lists/door fails.
 const refresh=setup();await refresh.open();refresh.fill(10);refresh.b.listError=true;await refresh.click('confirmar-cobro');
 assert.equal(refresh.b.ledger.length,1);assert.match(refresh.q('[data-cobro-estado]').textContent,/Registrado:.*10,00/);assert.match(refresh.q('.mgk-compact-total').textContent,/Recibido 10,00/);
 assert.equal(refresh.q('[data-panel="cobrar"] input').value,'90');assert.equal(Object.keys(refresh.storage()).length,0);refresh.close();

 // Malformed acknowledgments and an account/local transition keep the original
 // attempt recoverable and never paint another session with stale money data.
 for(const incorrect of ['solicitud','grupo','importe','metodo','reserva']){
  const bad=setup();await bad.open();bad.fill(10);bad.b.hook=async p=>{const d=p.p_datos,r={estado:'registrado',grupo:d.grupo,solicitud:d.solicitud,importe:d.importe,metodo:d.metodo,disponible:true,reserva:clone(bad.b.groups[0])};r[incorrect]=incorrect==='reserva'?{...r.reserva,id:id(999)}:incorrect==='importe'?11:'incorrect';return r;};
  await bad.click('confirmar-cobro');assert.ok(bad.q('[data-action="comprobar-cobro"]'));assert.equal(bad.q('[data-panel="cobrar"] input').disabled,true);assert.equal(Object.keys(bad.storage()).length,1);bad.close();
 }
 for(const change of ['local','usuario','sesion']){
  const moved=setup();await moved.open();moved.fill(10);const response=deferred();moved.b.hook=()=>response.promise;const running=moved.q('[data-action="confirmar-cobro"]').onclick();await tick();const d=moved.b.calls[0].data;
  if(change==='local')moved.w.localActualMGK={id:id(701)};if(change==='usuario')moved.w.usuarioVistaMGK=id(601);if(change==='sesion')moved.w.revisionSesionMGK++;
  const original=moved.q('.mgk-compact-total').textContent;response.resolve({estado:'registrado',grupo:d.grupo,solicitud:d.solicitud,importe:10,metodo:'efectivo',reserva:{...clone(moved.b.groups[0]),abonado:10,pendiente:90}});await running;
  assert.equal(moved.q('.mgk-compact-total').textContent,original);assert.equal(Object.keys(moved.storage()).length,1);moved.close();
 }

 // Older interrupted app versions retain their original UUID on upgrade.
 const legacyBackend=backend(),legacyKey='local_'+id(700)+'_mgk_v15_pago_'+id(100)+'_10_efectivo',legacyId=id(777);
 const legacy=setup(legacyBackend,{[legacyKey]:legacyId});await legacy.open();assert.match(legacy.q('[data-cobro-intento]').textContent,/10,00/);await legacy.click('confirmar-cobro');
 assert.equal(legacyBackend.calls[0].data.solicitud,legacyId);assert.equal(legacyBackend.ledger.length,1);assert.equal(Object.keys(legacy.storage()).length,0);legacy.close();
 const importedBackend=backend(),imported=setup(importedBackend,{[legacyKey]:legacyId});await imported.open();importedBackend.loseAfter=true;await imported.click('confirmar-cobro');
 const importedStorage=imported.storage(),importedRequest=importedBackend.calls[0].data;assert.ok(Object.keys(importedStorage).some(k=>k.includes('mgk_cobro_v243_')));imported.close();
 const importedRestart=setup(importedBackend,importedStorage);await importedRestart.open();await importedRestart.click('comprobar-cobro');
 assert.deepEqual(importedBackend.calls.at(-1).data,importedRequest,'An imported legacy payment keeps its original expected balance after restart');assert.equal(importedBackend.ledger.length,1);assert.equal(Object.keys(importedRestart.storage()).length,0);importedRestart.close();

 // A payment's reservation can have been merged after the receipt. Resolve that
 // historical ACK without rendering a payment form for the destination or
 // replacing the source cache slot with a duplicate destination.
 const destination={...group(),id:id(101),token:id(201),nombre:'DESTINO',abonado:10,pendiente:90},mergedBackend=backend();mergedBackend.groups.push(destination);
 const merged=setup(mergedBackend);await merged.open();merged.fill(10);merged.b.loseBefore=true;await merged.click('confirmar-cobro');
 merged.b.hook=async p=>({...p.p_datos,estado:'registrado',disponible:false,reserva:clone(destination)});merged.b.listError=true;
 await merged.click('comprobar-cobro');assert.equal(Object.keys(merged.storage()).length,0);assert.match(merged.q('[data-panel="cobrar"]').textContent,/Vuelve a la lista/);
 assert.equal(merged.q('[data-action="confirmar-cobro"]'),null);merged.w.mostrarListaReservasV15();assert.equal(merged.doc.querySelectorAll('[data-reserva="'+destination.id+'"]').length,1,'A canonical destination is never duplicated into the stale source cache slot');merged.close();

 // No durable storage means no write is sent, so a response cannot become
 // untraceable after closing the app.
 const storage=setup();await storage.open();storage.fill(10);storage.w.Storage.prototype.setItem=()=>{throw Error('Storage unavailable');};await storage.click('confirmar-cobro');
 assert.equal(storage.b.calls.length,0);assert.match(storage.q('[data-cobro-estado]').textContent,/almacenamiento/);storage.close();
 console.log('OK: payment response loss/restart, read-only recovery, duplicate clicks, review, refresh errors, session isolation, legacy UUIDs and merged ACKs');
})().catch(err=>{console.error(err);process.exitCode=1;});
