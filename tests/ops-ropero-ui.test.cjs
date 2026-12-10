/* Wardrobe operations with delayed/failing responses. Every RPC is isolated;
 * no request reaches the live database and no receipt is sent to a customer. */
const {test}=require('node:test');
const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const inline=html.split('<script>')[1].split('</script>')[0];
const scripts=['locales.js','negocios.js','v15.js','mobile.js','compact.js'].map(name=>fs.readFileSync(path.join(root,name),'utf8')).join('\n');
const tick=()=>new Promise(resolve=>setTimeout(resolve,25));

async function setup({admin=false}={}){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});
 const dom=new JSDOM(html,{url:'https://example.test/'+(admin?'?configurar=jefe':'?configurar=personal&puesto=ropero'),runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window;
 Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});
 w.URL.createObjectURL=()=>`blob:${w.location.origin}/isolated`;w.URL.revokeObjectURL=()=>{};
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>target[key]||(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
 w.eval('('+installFixtures.toString()+')('+JSON.stringify({role:admin?'admin':'portero',signedIn:true})+')');
 const holds=[],calls=[],create=w.supabase.createClient;
 w.supabase.createClient=(...args)=>{
  const c=create(...args),original=c.rpc.bind(c);
  c.rpc=async(name,p)=>{
   if(name!=='mgk_ropero_operar')return original(name,p);
   calls.push(JSON.parse(JSON.stringify(p)));
   const gate=holds.find(h=>!h.requested&&h.action===p.p_accion);
   if(!gate)return original(name,p);
   gate.requested=true;gate.params=JSON.parse(JSON.stringify(p));
   gate.reply=await original(name,p);
   return new Promise(resolve=>{gate.resolve=resolve;});
  };
  return c;
 };
 w.eval(inline+'\n'+scripts);await tick();
 const doc=w.document,state=w.__fixture;
 const click=async selector=>{const n=doc.querySelector(selector);assert.ok(n,selector);n.click();await tick();};
 if(admin)await click('#modoRopero');
 const delay=action=>{
  const gate={action,requested:false,release(){assert.ok(this.resolve,'RPC reached the delay');this.resolve(this.reply);},fail(message='Sin conexión'){assert.ok(this.resolve,'RPC reached the delay');this.resolve({data:null,error:{message}});}};
  holds.push(gate);return gate;
 };
 const scan=async(code,{wait=true,percha=false}={})=>{
  await click(percha?'#ropScanPercha':'#ropScan');const result=w.__scan(code);
  if(wait)await result;await tick();return {result};
 };
 const query=async code=>{await click('#ropTabRecoger');doc.querySelector('#ropCodigoManual').value=code;await click('#ropBuscarManual');};
 const submit=selector=>doc.querySelector(selector).dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));
 const receipt=percha=>state.ropa.find(t=>t.percha===percha).codigo;
 return {w,doc,state,calls,delay,click,scan,query,submit,receipt,close(){w.close();assert.deepEqual(errors,[]);}};
}

test('An older failed lookup cannot overwrite the next customer’s valid receipt',async t=>{
 const a=await setup();t.after(()=>a.close());await a.click('#ropTabRecoger');
 const old=a.delay('consultar'),first=await a.scan(a.receipt(1),{wait:false});
 await a.scan(a.receipt(2));old.fail();await first.result;await tick();
 assert.match(a.doc.querySelector('.mgk-recogida-resultado').textContent,/PERCHA 002/);
 assert.match(a.doc.querySelector('#ropEstado').textContent,/Resguardo válido/);
 assert.equal(a.doc.querySelector('#ropRecoger button').disabled,false);
});

for(const fail of [false,true])test('A delayed '+(fail?'failed':'successful')+' delivery leaves the next customer selected',async t=>{
 const a=await setup();t.after(()=>a.close());await a.query(a.receipt(1));
 const delivery=a.delay('entregar');a.submit('#ropRecoger');a.submit('#ropRecoger');await tick();
 assert.equal(a.calls.filter(c=>c.p_accion==='entregar').length,1,'Double click submits only once');
 await a.query(a.receipt(2));if(fail)delivery.fail('Entrega sin confirmar');else delivery.release();await tick();
 assert.match(a.doc.querySelector('.mgk-recogida-resultado').textContent,/PERCHA 002/);
 assert.equal(a.doc.querySelector('#ropRecoger button').disabled,false);
 assert.match(a.doc.querySelector('#ropEstado').textContent,/Resguardo válido/);
 await a.click('#ropRecoger button');assert.equal(a.state.ropa.find(p=>p.percha===2).entregada,true);
});

test('A delivery network failure clears its selection and requires a fresh check',async t=>{
 const a=await setup();t.after(()=>a.close());await a.query(a.receipt(1));
 const delivery=a.delay('entregar');await a.click('#ropRecoger button');delivery.fail('No se confirmó la entrega');await tick();
 assert.equal(a.doc.querySelector('#ropRecoger button').disabled,true);
 assert.match(a.doc.querySelector('#ropEstado').textContent,/No se confirmó/);
 await a.query(a.receipt(1));assert.match(a.doc.querySelector('#ropEstado').textContent,/ya fue entregada/);
 assert.equal(a.doc.querySelector('#ropRecoger button').disabled,true);
 assert.equal(a.doc.querySelectorAll('#ropPanelRecoger canvas').length,0,'Pickup never displays a receipt QR');
});

test('Saving prevents another hanger scan or garment change until it is confirmed',async t=>{
 const a=await setup();t.after(()=>a.close());await a.scan('MAGGYK-PERCHA-012',{percha:true});
 const save=a.delay('guardar');a.submit('#ropGuardar');a.submit('#ropGuardar');await tick();
 assert.equal(a.calls.filter(c=>c.p_accion==='guardar').length,1);
 assert.equal(a.doc.querySelector('#ropScanPercha').disabled,true);
 assert.equal(a.doc.querySelector('#ropGuardar').elements.tipo.disabled,true);
 assert.equal(a.doc.querySelector('#ropTabRecoger').disabled,true);
 save.release();await tick();
 assert.match(a.doc.querySelector('#ropDetalle').textContent,/PERCHA 012/);
 assert.equal(a.doc.querySelector('#ropResguardo').hidden,false);
 assert.equal(a.doc.querySelector('#ropScanPercha').disabled,false);
 assert.equal(a.doc.querySelector('#ropGuardar').elements.tipo.disabled,false);
 assert.equal(a.doc.querySelector('#ropTabRecoger').disabled,false);
});

test('A save completed after leaving wardrobe never reveals a stale receipt and retains its retry key',async t=>{
 const a=await setup({admin:true});t.after(()=>a.close());await a.scan('MAGGYK-PERCHA-012',{percha:true});
 const save=a.delay('guardar');await a.click('#ropGuardar button');await a.click('#modoPuerta');save.release();await tick();
 assert.equal(a.doc.querySelector('#roperoReal').hidden,true);
 assert.equal(a.doc.querySelector('#ropResguardo').hidden,true);
 await a.click('#modoRopero');await a.scan('MAGGYK-PERCHA-012',{percha:true});await a.click('#ropGuardar button');
 const saves=a.calls.filter(c=>c.p_accion==='guardar');assert.equal(saves.length,2);
 assert.equal(saves[0].p_datos.solicitud,saves[1].p_datos.solicitud,'Retry recovers the first receipt instead of creating another garment');
});

test('Leaving a tab while camera start waits cannot open a camera in the hidden panel',async t=>{
 const a=await setup();t.after(()=>a.close());let finishStop;
 a.w.detener=()=>new Promise(resolve=>{finishStop=resolve;});
 await a.click('#ropScanPercha');assert.ok(finishStop);await a.click('#ropTabRecoger');finishStop();await tick();
 assert.equal(a.doc.querySelector('#ropCamPercha').children.length,0);
 assert.equal(a.doc.querySelector('#ropStopPercha').hidden,true);
});

test('A lookup returned after leaving its tab cannot enable a hidden delivery',async t=>{
 const a=await setup();t.after(()=>a.close());await a.click('#ropTabRecoger');
 const lookup=a.delay('consultar'),reading=await a.scan(a.receipt(1),{wait:false});await a.click('#ropTabGuardar');lookup.release();await reading.result;await tick();
 assert.equal(a.doc.querySelector('#ropRecoger button').disabled,true);
 assert.doesNotMatch(a.doc.querySelector('#ropEstado').textContent,/Resguardo válido/);
});

test('Bulk release preserves a different customer’s pickup and newly selected hangers',async t=>{
 const a=await setup();t.after(()=>a.close());await a.click('#ropTabPerchas');await a.click('[data-percha="1"]');
 const release=a.delay('liberar');await a.click('#ropLiberarSeleccionadas');await a.click('[data-percha="2"]');
 assert.equal(a.doc.querySelector('#ropLiberarSeleccionadas').disabled,true,'Selecting another hanger cannot reopen an in-flight release');
 await a.query(a.receipt(2));release.release();await tick();
 assert.match(a.doc.querySelector('.mgk-recogida-resultado').textContent,/PERCHA 002/);
 assert.equal(a.doc.querySelector('#ropRecoger button').disabled,false);
 assert.match(a.doc.querySelector('#ropEstado').textContent,/Resguardo válido/);
 await a.click('#ropTabPerchas');assert.equal(a.doc.querySelector('[data-percha="2"]').getAttribute('aria-pressed'),'true');
 assert.equal(a.calls.filter(c=>c.p_accion==='liberar').length,1);
});

test('A list response after leaving wardrobe cannot replace the next view’s status',async t=>{
 const a=await setup({admin:true});t.after(()=>a.close());await a.click('#ropTabPerchas');
 const list=a.delay('listar');await a.click('#ropActualizar');await a.click('#modoPuerta');
 const before=a.doc.querySelector('#ropResumenCompacto').textContent;
 list.fail();await tick();assert.equal(a.doc.querySelector('#ropResumenCompacto').textContent,before);
});

for(const event of ['SIGNED_OUT','SIGNED_IN'])test('An in-flight save stays hidden after auth '+event+' in the same venue',async t=>{
 const a=await setup();t.after(()=>a.close());await a.scan('MAGGYK-PERCHA-012',{percha:true});
 const save=a.delay('guardar');await a.click('#ropGuardar button');const local=a.state.activeLocal;
 if(event==='SIGNED_OUT')a.state.signedIn=false;else a.state.userId='00000000-0000-4000-8000-000000074001';
 a.state.emitAuth(event);await tick();assert.equal(a.state.activeLocal,local,'The fixture venue remains the same');
 assert.equal(a.w.mgkTransicionSesion,true);save.release();await tick();
 assert.equal(a.doc.querySelector('#menu').hidden,true);
 assert.equal(a.doc.querySelector('#ropResguardo').hidden,true);
 assert.doesNotMatch(a.doc.querySelector('#ropDetalle').textContent,/PERCHA 012/);
});
