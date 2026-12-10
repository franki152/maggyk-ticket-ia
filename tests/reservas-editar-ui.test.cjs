/* Real editing UI, mocked Auth/RPC only; no live writes or message sending. */
const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs'),{installReservationFixtures}=require('./reservas-editar-fixtures.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),inline=html.split('<script>')[1].split('</script>')[0];
const scripts=['locales.js','negocios.js','v15.js','mobile.js','compact.js','reservas-editar.js'].map(file=>fs.readFileSync(path.join(root,file),'utf8')).join('\n');
const tick=()=>new Promise(resolve=>setTimeout(resolve,35));
async function setup({url='?configurar=jefe',role='admin',merged=false}={}){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});
 const dom=new JSDOM(html,{url:'https://example.test/'+url,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window;
 Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});
 w.URL.createObjectURL=()=>`blob:${w.location.origin}/isolated`;w.URL.revokeObjectURL=()=>{};
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>target[key]||(()=>{})});w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
 w.eval('('+installFixtures.toString()+')('+JSON.stringify({role,signedIn:true})+')');w.eval('('+installReservationFixtures.toString()+')('+JSON.stringify({merged})+')');w.eval(inline+'\n'+scripts);await tick();
 const doc=w.document,state=w.__fixture;
 const click=async selector=>{const el=doc.querySelector(selector);assert.ok(el,selector);el.click();await tick();};
 const submit=async()=>{doc.querySelector('.mgk-edit-contenido form').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));await tick();};
 const editor=async()=>{await click('[data-action="abrir-reserva"]');await click('[data-action="modificar-reserva"]');};
 const close=()=>{assert.deepEqual(errors,[]);w.close();};return {w,doc,state,click,submit,editor,close};
}
const writes=a=>a.state.edits.filter(e=>e.action!=='ver');
const ids=g=>Array.from(g.entradas,t=>[t.id,t.codigo,t.invitacion,t.utilizada,t.envio]);
const fill=(a,name,value)=>{const input=a.doc.querySelector('#editarReserva_'+name);assert.ok(input,name);input.value=String(value);input.dispatchEvent(new a.w.Event('input',{bubbles:true}));return input;};
const hiddenField=(a,name,hidden)=>{const input=a.doc.querySelector('#editarReserva_'+name);assert.ok(input,name);assert.equal(input.disabled,hidden,name+' enabled state');assert.equal(input.closest('label').hidden,hidden,name+' visibility');};
(async()=>{
 const a=await setup();await a.editor();assert.match(a.doc.querySelector('#editarReservaTitulo').textContent,/Modificar/);assert.equal(writes(a).length,0);
 const originals=JSON.stringify(ids(a.state.groups[0]));await a.click('#editarReserva_datos');a.doc.querySelector('#editarReserva_nombre').value='';await a.submit();assert.match(a.doc.querySelector('#editarReservaEstado').textContent,/nombre/);assert.equal(writes(a).length,0);
 a.doc.querySelector('#editarReserva_nombre').value='Reserva B actualizada';a.doc.querySelector('#editarReserva_fecha').value='2099-12-14';await a.submit();assert.equal(writes(a).length,0,'Review does not save');await a.click('#editarReservaConfirmar');
 assert.equal(a.state.groups[0].nombre,'Reserva B actualizada');assert.equal(a.state.groups[0].evento.fecha_local,'2099-12-14');assert.equal(JSON.stringify(ids(a.state.groups[0])),originals,'Editing metadata preserves QR and access state');assert.ok(writes(a)[0].data.revision);a.close();

 const add=await setup();await add.editor();await add.click('#editarReserva_anadir');await add.submit();assert.match(add.doc.querySelector('#editarReservaEstado').textContent,/cuántas/);
 add.doc.querySelector('#editarReserva_copas').value='1';add.doc.querySelector('#editarReserva_bebidas').value='1';await add.submit();assert.match(add.doc.querySelector('.mgk-edit-contenido').textContent,/36 → 38/);await add.submit();assert.match(add.doc.querySelector('.mgk-edit-comparacion').textContent,/38/);assert.equal(writes(add).length,0);
 add.state.failEditAfterCommit=true;await add.click('#editarReservaConfirmar');assert.equal(add.state.groups[0].entradas.length,38);assert.match(add.doc.querySelector('#editarReservaEstado').textContent,/interrumpida/);await add.click('#editarReservaConfirmar');
 assert.equal(add.state.groups[0].entradas.length,38);assert.equal(writes(add).length,2);assert.equal(writes(add)[0].data.solicitud,writes(add)[1].data.solicitud);assert.equal(add.state.groups[0].entradas.filter(t=>t.responsable).length,1);assert.equal(add.state.groups[0].total,1035);add.close();

 // A zero or blank category never asks for a price/consumption count. Adding
 // one beverage ticket must not manufacture a cup ticket or replace old QR.
 const drinks=await setup();const oldDrinks=JSON.stringify(ids(drinks.state.groups[0]));await drinks.editor();await drinks.click('#editarReserva_anadir');
 hiddenField(drinks,'num_copas',true);hiddenField(drinks,'num_bebidas',true);
 fill(drinks,'copas','');fill(drinks,'bebidas',1);hiddenField(drinks,'num_copas',true);hiddenField(drinks,'num_bebidas',false);fill(drinks,'num_bebidas',2);await drinks.submit();
 hiddenField(drinks,'precio_copas',true);hiddenField(drinks,'precio_bebidas',false);fill(drinks,'precio_copas','');fill(drinks,'precio_bebidas','');await drinks.submit();assert.match(drinks.doc.querySelector('#editarReservaEstado').textContent,/precio de otras bebidas/);assert.equal(writes(drinks).length,0);
 fill(drinks,'precio_bebidas',15);await drinks.submit();assert.equal(writes(drinks).length,0);await drinks.click('#editarReservaConfirmar');
 assert.equal(drinks.state.groups[0].entradas.length,37);assert.equal(drinks.state.groups[0].total,1005);assert.equal(JSON.stringify(ids(drinks.state.groups[0]).slice(0,36)),oldDrinks);assert.equal(drinks.state.groups[0].entradas.filter(t=>t.responsable).length,1);
 assert.equal(writes(drinks)[0].data.copas,0);assert.equal(writes(drinks)[0].data.precio_copas,0);const drinkTicket=drinks.state.groups[0].entradas.at(-1);assert.equal(drinkTicket.tipo_consumo,'bebidas');assert.equal(drinkTicket.consumiciones,2);assert.equal(drinkTicket.precio,15);drinks.close();

 const cups=await setup();await cups.editor();await cups.click('#editarReserva_anadir');fill(cups,'copas',1);fill(cups,'bebidas','');fill(cups,'num_copas',2);hiddenField(cups,'num_copas',false);hiddenField(cups,'num_bebidas',true);await cups.submit();
 hiddenField(cups,'precio_copas',false);hiddenField(cups,'precio_bebidas',true);fill(cups,'precio_bebidas','');fill(cups,'precio_copas',25);await cups.submit();await cups.click('#editarReservaConfirmar');
 assert.equal(cups.state.groups[0].entradas.length,37);assert.equal(cups.state.groups[0].total,1015);assert.equal(writes(cups)[0].data.bebidas,0);assert.equal(writes(cups)[0].data.precio_bebidas,0);assert.equal(cups.state.groups[0].entradas.at(-1).tipo_consumo,'copas');assert.equal(cups.state.groups[0].entradas.at(-1).consumiciones,2);cups.close();

 // Previously reviewing an unused category overwrote its draft price with 0.
 // Returning and enabling that category could silently create free tickets.
 const back=await setup();await back.editor();await back.click('#editarReserva_anadir');fill(back,'bebidas',1);await back.submit();fill(back,'precio_bebidas','17.50');await back.submit();
 await back.click('#editarReservaVolver');await back.click('#editarReservaVolver');fill(back,'copas',1);await back.submit();assert.equal(back.doc.querySelector('#editarReserva_precio_copas').value,'30');assert.equal(back.doc.querySelector('#editarReserva_precio_bebidas').value,'17.5');
 fill(back,'precio_copas','27.50');await back.click('#editarReservaVolver');fill(back,'copas',0);await back.submit();await back.submit();await back.click('#editarReservaVolver');await back.click('#editarReservaVolver');fill(back,'copas',1);await back.submit();
 assert.equal(back.doc.querySelector('#editarReserva_precio_copas').value,'27.50','Custom price survives hiding, review and re-enabling');assert.equal(back.doc.querySelector('#editarReserva_precio_bebidas').value,'17.5');await back.submit();await back.click('#editarReservaConfirmar');assert.equal(back.state.groups[0].total,1035);assert.equal(writes(back).length,1);back.close();

 const invalidAdd=await setup();await invalidAdd.editor();await invalidAdd.click('#editarReserva_anadir');
 for(const [a,b,message]of [[0,0,/cuántas/],['','',/cuántas/],[-1,1,/personas con copas/],[0,1.5,/otras bebidas/],[0,65,/100 personas/]]){fill(invalidAdd,'copas',a);fill(invalidAdd,'bebidas',b);await invalidAdd.submit();assert.match(invalidAdd.doc.querySelector('#editarReservaEstado').textContent,message);assert.equal(writes(invalidAdd).length,0);}
 invalidAdd.close();

 const payment=await setup();await payment.editor();await payment.click('#editarReserva_cobro');payment.doc.querySelector('#editarReserva_abonado').value='502.50';await payment.submit();assert.match(payment.doc.querySelector('#editarReservaEstado').textContent,/motivo/);payment.doc.querySelector('#editarReserva_motivo').value='Corrección del anticipo';await payment.submit();assert.equal(writes(payment).length,0);await payment.click('#editarReservaConfirmar');assert.equal(payment.state.groups[0].abonado,502.50,'Absolute received total, not added payment');assert.equal(payment.state.groups[0].pendiente,487.50);payment.close();

 const stale=await setup();await stale.editor();await stale.click('#editarReserva_datos');stale.doc.querySelector('#editarReserva_nombre').value='No sobrescribir';await stale.submit();stale.state.groups[0].revision='r2';await stale.click('#editarReservaConfirmar');assert.match(stale.doc.querySelector('#editarReservaEstado').textContent,/ha cambiado/);assert.equal(stale.state.groups[0].nombre,'RESERVA B');await stale.click('#editarReservaActualizar');assert.match(stale.doc.querySelector('#editarReservaTitulo').textContent,/Modificar/);stale.close();

 const offer=await setup();await offer.editor();await offer.click('#editarReserva_oferta');await offer.submit();offer.doc.querySelector('#editarReserva_consumiciones').value='1';await offer.submit();assert.match(offer.doc.querySelector('#editarReservaEstado').textContent,/consumido/);assert.equal(writes(offer).length,0);offer.doc.querySelector('#editarReserva_consumiciones').value='2';offer.doc.querySelector('#editarReserva_precio').value='25';await offer.submit();await offer.click('#editarReservaConfirmar');assert.equal(offer.state.groups[0].entradas[1].consumidas,2);assert.equal(offer.state.groups[0].entradas[1].consumiciones,2);assert.equal(offer.state.groups[0].total,840);assert.equal(offer.state.groups[0].entradas.length,36);offer.close();

 const merge=await setup();const before=[...ids(merge.state.groups[0]),...ids(merge.state.groups[1])];await merge.editor();await merge.click('#editarReserva_fusionar');merge.doc.querySelector('#editarReserva_origen').value=merge.state.groups[1].id;await merge.submit();assert.equal(writes(merge).length,0);assert.match(merge.doc.querySelector('.mgk-edit-comparacion').textContent,/38/);assert.match(merge.doc.querySelector('.mgk-edit-comparacion').textContent,/1\.?035,00/);assert.match(merge.doc.querySelector('.mgk-edit-comparacion').textContent,/502,50/);assert.match(merge.doc.querySelector('.mgk-edit-comparacion').textContent,/532,50/);await merge.click('#editarReservaConfirmar');assert.equal(writes(merge).length,0,'Merge requires explicit review confirmation');merge.doc.querySelector('#editarReserva_confirmar_union').checked=true;await merge.click('#editarReservaConfirmar');assert.equal(merge.state.groups[0].entradas.length,38);assert.equal(merge.state.groups[0].entradas.filter(t=>t.responsable).length,1);assert.deepEqual(ids(merge.state.groups[0]),before);assert.equal(merge.state.groups[1].cancelada,true);merge.close();

 const forbidden=await setup({url:'?configurar=personal&puesto=puerta',role:'portero'});const div=forbidden.doc.createElement('article');forbidden.doc.body.append(div);await assert.rejects(forbidden.w.abrirEditorReservaMGK(forbidden.state.groups[0],div),/Solo el jefe/);assert.equal(forbidden.state.edits.length,0);forbidden.close();
 const oldLink=await setup({url:'#grupo=00000000-0000-4000-8000-000000000901',merged:true});const oldPanel=oldLink.doc.querySelector('main.panel');assert.match(oldPanel.textContent,/2 entradas/);assert.match(oldPanel.textContent,/Tu entrada/);assert.doesNotMatch(oldPanel.textContent,/RESPONSABLE|Recibido|Pendiente|1035|502|532|€/);assert.equal(oldPanel.querySelectorAll('.mgk-compact-entrada').length,2);assert.equal(oldPanel.querySelectorAll('[data-action="modificar-reserva"]').length,0);oldLink.close();
 const mainLink=await setup({url:'#grupo=00000000-0000-4000-8000-000000000900',merged:true});const mainPanel=mainLink.doc.querySelector('main.panel');assert.match(mainPanel.textContent,/38 entradas/);for(let n=0;n<17;n++)await mainPanel.querySelector('[data-lista="entradas"] [data-direction="next"]').onclick();const locked=mainPanel.querySelector('[data-entrada="'+mainLink.state.extraOwn+'"]');assert.ok(locked);assert.match(locked.textContent,/personal ya vinculada/);assert.equal(locked.querySelector('button'),null,'Destination cannot redistribute the original private ticket');assert.doesNotMatch(mainPanel.textContent,/Recibido|Pendiente|1035|502|532|€/);mainLink.close();
 console.log('OK: edición versionada, solo bebidas/copas con precio y QR correctos, borradores al volver, cantidades inválidas, reintentos, cobro absoluto y unión conservando QR');
})().catch(err=>{console.error(err);process.exit(1);});
