/* Isolated UI regressions for uncertain cancellation and delayed camera startup.
 * Browser tests cover the mobile layout and main flow; these cases exercise
 * recovery after a reload without issuing duplicate cancellation requests.
 */
const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const {installCancellationFixtures}=require('./anulacion-fixtures.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const inline=html.split('<script>')[1].split('</script>')[0];
const scripts=['locales.js','negocios.js','v15.js','mobile.js','compact.js','reservas-editar.js','envios.js'].map(x=>fs.readFileSync(path.join(root,x),'utf8')).join('\n');
const pause=()=>new Promise(resolve=>setTimeout(resolve,25)),copy=x=>JSON.parse(JSON.stringify(x));
async function setup({storage={},failBefore=false,rejectUsed=false,slowCamera=false}={}){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});
 const dom=new JSDOM(html,{url:'https://example.test/?configurar=jefe',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window;
 Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});
 w.URL.createObjectURL=()=>`blob:${w.location.origin}/isolated`;w.URL.revokeObjectURL=()=>{};
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>target[key]||(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
 w.eval('('+installFixtures.toString()+')();('+installCancellationFixtures.toString()+')();');
 for(const [key,value]of Object.entries(storage))w.localStorage.setItem(key,value);
 w.__fixture.failBefore=failBefore;w.__fixture.rejectUsed=rejectUsed;
 w.eval(`(()=>{
  const create=supabase.createClient;
  supabase.createClient=(...args)=>{const client=create(...args),original=client.rpc;client.rpc=async(name,p={})=>{
   if(name==='mgk_reserva_editar'&&p.p_accion==='anular'){
    __fixture.lastAttempt=JSON.parse(JSON.stringify(p.p_datos));
    if(__fixture.failBefore){__fixture.failBefore=false;return {data:null,error:{message:'No se pudo recibir la respuesta del servidor.'}};}
    if(__fixture.rejectUsed){__fixture.rejectUsed=false;__fixture.groups[0].entradas[38].consumidas=1;return {data:null,error:{message:'Esta entrada ya utilizó consumiciones y no se puede eliminar.'}};}
   }
   return original.call(client,name,p);
  };return client;};
 })();`);
 if(slowCamera)w.eval(`(()=>{
  window.__cameras=[];
  window.Html5Qrcode=class{
   constructor(id){this.id=id;this.running=false;this.starts=0;this.stops=0;this.clears=0;__cameras.push(this);}
   start(options,config,callback){this.callback=callback;this.starts++;return new Promise((resolve,reject)=>{this.finish=()=>{this.running=true;resolve();};this.fail=()=>{this.running=true;reject(Error('Late start failure'));};});}
   async stop(){this.stops++;if(!this.running)throw Error('Camera is still starting');this.running=false;}
   clear(){this.clears++;}
  };
 })();`);
 w.eval(inline+'\n'+scripts);await pause();
 const doc=w.document,state=w.__fixture;
 const click=async selector=>{const el=doc.querySelector(selector);assert.ok(el,selector);el.click();await pause();};
 const key=()=>Object.keys(w.localStorage).find(k=>k.includes('mgk_anular_v244_'));
 const saved=()=>Object.fromEntries(Object.keys(w.localStorage).filter(k=>k.includes('mgk_anular_v244_')).map(k=>[k,w.localStorage.getItem(k)]));
 async function open(){await click('[data-action="abrir-reserva"]');await click('[data-action="estado-envios"]');}
 async function ticket(number=39){const search=doc.querySelector('#enviosNumero');assert.ok(search);search.value=String(number);search.dispatchEvent(new w.Event('input'));await click('[data-envio-id] button');}
 async function review(){await open();await ticket();await click('#enviosEliminarEntrada');assert.ok(doc.querySelector('#enviosEliminarConfirmar'));}
 const close=()=>{assert.deepEqual(errors,[],'No unhandled UI errors');w.close();};
 return {w,doc,state,click,key,saved,open,ticket,review,close};
}
(async()=>{
 // Reload with an unconfirmed request: the same request ID, reason and snapshot
 // survive. Editing the disabled DOM value must not mutate that frozen payload.
 const first=await setup({failBefore:true});await first.review();
 first.doc.querySelector('#enviosEliminarMotivo').value='El invitado no puede asistir';
 await first.click('#enviosEliminarConfirmar');
 assert.match(first.doc.querySelector('#enviosEstado').textContent,/sin confirmar/);
 assert.equal(first.doc.querySelector('#enviosEliminarCancelar').textContent,'Comprobar eliminación');
 const attempted=copy(first.state.lastAttempt),storage=first.saved();assert.equal(Object.keys(storage).length,1);assert.equal(first.state.cancelMutations,0);first.close();
 const reloaded=await setup({storage});await reloaded.review();
 assert.equal(reloaded.doc.querySelector('#enviosEliminarConfirmar').textContent,'Reintentar eliminación');
 assert.equal(reloaded.doc.querySelector('#enviosEliminarMotivo').disabled,true);
 reloaded.doc.querySelector('#enviosEliminarMotivo').value='A changed DOM value';
 await reloaded.click('#enviosEliminarConfirmar');assert.deepEqual(copy(reloaded.state.lastAttempt),attempted);
 assert.equal(reloaded.state.cancelMutations,1);assert.equal(reloaded.key(),undefined);
 assert.equal(reloaded.doc.querySelector('.mgk-envios-contenido').dataset.estado,'anulada');reloaded.close();

 // A lost response after commit can be resolved through a read-only preview.
 const committed=await setup();await committed.review();committed.state.failCancelAfterCommit=true;
 await committed.click('#enviosEliminarConfirmar');assert.equal(committed.state.cancelMutations,1);assert.ok(committed.key());
 await committed.click('#enviosEliminarCancelar');
 assert.equal(committed.doc.querySelector('.mgk-envios-contenido').dataset.estado,'anulada');
 assert.equal(committed.key(),undefined);assert.equal(committed.state.cancelCalls.filter(c=>c.action==='anular').length,1,'Checking the result must not issue another cancellation');
 assert.equal(committed.state.groups[0].abonado,502.5);committed.close();

 // A storage failure prevents mutation, leaves the reason editable and permits
 // a fresh request after storage recovers. No partially saved intent is sent.
 const blockedStorage=await setup();await blockedStorage.review();
 const prototype=blockedStorage.w.Storage.prototype,setItem=prototype.setItem;
 prototype.setItem=function(key,value){if(key.includes('mgk_anular_v244_'))throw new blockedStorage.w.DOMException('Quota','QuotaExceededError');return setItem.call(this,key,value);};
 await blockedStorage.click('#enviosEliminarConfirmar');assert.equal(blockedStorage.state.cancelMutations,0);assert.equal(blockedStorage.key(),undefined);
 assert.match(blockedStorage.doc.querySelector('#enviosEstado').textContent,/guardar el intento/);assert.equal(blockedStorage.doc.querySelector('#enviosEliminarMotivo').disabled,false);
 prototype.setItem=setItem;blockedStorage.doc.querySelector('#enviosEliminarMotivo').value='Motivo revisado';
 await blockedStorage.click('#enviosEliminarConfirmar');assert.equal(blockedStorage.state.lastAttempt.motivo,'Motivo revisado');assert.equal(blockedStorage.state.cancelMutations,1);blockedStorage.close();

 // A definitive business rejection cannot trap the operator in an endless
 // retry loop. A fresh preview explains the blocked entry without mutation.
 const denied=await setup({rejectUsed:true});await denied.review();await denied.click('#enviosEliminarConfirmar');
 assert.equal(denied.state.cancelMutations,0);assert.equal(denied.key(),undefined);assert.equal(denied.doc.querySelector('#enviosEliminarConfirmar'),null);
 assert.match(denied.doc.querySelector('.mgk-envios-contenido').textContent,/consumiciones/);denied.close();

 // Leaving while getUserMedia/start is pending must also stop the stream that
 // resolves afterwards. Its callback can never become an admission or lookup.
 const camera=await setup({slowCamera:true});await camera.open();await camera.click('#enviosLeerQR');
 assert.equal(camera.w.__cameras.length,1);const old=camera.w.__cameras[0];
 await camera.click('#enviosVolver');old.finish();await pause();
 assert.equal(old.running,false);assert.ok(old.stops>=2,'Stop again after the delayed start resolves');
 await old.callback(camera.state.groups[0].entradas[38].codigo);await pause();
 assert.equal(camera.state.cancelCalls.filter(c=>c.action==='buscar_qr').length,0);
 assert.equal(camera.doc.querySelector('.mgk-envios-head h3').textContent,'Estado de entradas');
 await camera.click('#enviosLeerQR');const current=camera.w.__cameras[1];current.finish();await pause();
 await current.callback(camera.state.groups[0].entradas[38].codigo);await pause();
 assert.equal(current.running,false);assert.match(camera.doc.querySelector('.mgk-envios-head h3').textContent,/039/);
 assert.equal(camera.state.apiCalls.filter(c=>c.name==='mgk_validar_auto'||c.name==='mgk_validar').length,0);
 await camera.click('#enviosVolver');await camera.click('#enviosLeerQR');const failed=camera.w.__cameras[2];
 await camera.click('#enviosVolver');failed.fail();await pause();
 assert.equal(failed.running,false,'A late rejected start also releases its stream');assert.ok(failed.stops>=2);camera.close();
 console.log('OK: V244 durable cancellation after reload, read-only recovery, storage guard, definitive rejection and delayed scanner cleanup');
})().catch(error=>{console.error(error);process.exit(1);});
