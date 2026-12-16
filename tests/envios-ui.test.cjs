const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs'),{installEnviosFixtures}=require('./envios-fixtures.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),inline=html.split('<script>')[1].split('</script>')[0];
const scripts=['locales.js','negocios.js','v15.js','mobile.js','compact.js','reservas-editar.js','envios.js'].map(x=>fs.readFileSync(path.join(root,x),'utf8')).join('\n'),tick=()=>new Promise(r=>setTimeout(r,35));
async function setup(url='?configurar=jefe'){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});const dom=new JSDOM(html,{url:'https://example.test/'+url,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window;
 Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});w.URL.createObjectURL=()=>`blob:${w.location.origin}/isolated`;w.URL.revokeObjectURL=()=>{};const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})});w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
 w.eval('('+installFixtures.toString()+')()');w.eval('('+installEnviosFixtures.toString()+')()');w.eval(inline+'\n'+scripts);await tick();const doc=w.document,state=w.__fixture;
 const click=async selector=>{const el=doc.querySelector(selector);assert.ok(el,selector);el.click();await tick();};
 const textButton=async(text,scope=doc)=>{const el=[...scope.querySelectorAll('button')].find(x=>x.textContent===text);assert.ok(el,text);await el.onclick();await tick();};
 const close=()=>{assert.deepEqual(errors,[]);w.close();};return {w,doc,state,click,textButton,close};
}
const confirms=a=>a.state.enviosCalls.filter(c=>c.action==='confirmar_envio');
async function registroPDF(){
 const ui=await setup(),g=ui.state.groups[0],guardados=[];
 ui.w.Blob=Blob;
 ui.w.MaggykAndroid={saveFile:async(blob,nombre)=>guardados.push({blob,nombre})};
 g.seguimiento_version=240;
 g.entradas.forEach((t,i)=>{t.numero_paquete=i+1;t.recepcion_aceptada_en=null;});
 await ui.click('[data-action="abrir-reserva"]');
 await ui.click('[data-tab="imprimir"]');
 const imprimir='[data-panel="imprimir"] [data-action="registro-pdf"]';
 await ui.click(imprimir);
 assert.equal(guardados.length,0);
 assert.match(ui.doc.querySelector('[data-panel="imprimir"] .mgk-registro-pdf').textContent,/no hay entradas aceptadas/);
 // New acceptances after the detail was opened must be reflected in the PDF.
 const aceptada={recepcion_aceptada_en:'2099-12-10T18:00:00Z'};
 Object.assign(g.entradas[0],aceptada,{invitado:'Ana Sol',telefono:'600111222'});
 Object.assign(g.entradas[1],{invitado:'PendientePrueba'});
 Object.assign(g.entradas[2],aceptada,{invitado:'Ana Sol',utilizada:true});
 Object.assign(g.entradas[3],aceptada,{invitado:'AnuladaPrueba',anulada:true});
 Object.assign(g.entradas[4],aceptada,{invitado:'  '});
 Object.assign(g.entradas[24],aceptada,{invitado:'Abel Norte'});
 await ui.click(imprimir);
 assert.equal(guardados.length,1);
 assert.equal(guardados[0].blob.type,'application/pdf');
 assert.match(guardados[0].nombre,/Registro-Frank-.*\.pdf$/);
 const pdf=await guardados[0].blob.text();
 assert.match(pdf,/^%PDF-/);
 assert.match(pdf,/\(4 de 24\)/);
 assert.match(pdf,/\(025\).*Abel Norte.*\(001\).*Ana Sol.*\(003\).*Ana Sol.*\(005\).*Sin nombre registrado/s);
 assert.match(pdf,/Las entradas 001 y 003 figuran con el mismo nombre/);
 assert.doesNotMatch(pdf,/PendientePrueba|AnuladaPrueba|600111222/);
 for(const t of g.entradas)assert.ok(!pdf.includes(t.codigo)&&!pdf.includes(t.invitacion));
 await ui.click('[data-action="estado-envios"]');
 const buscar=ui.doc.querySelector('#enviosNumero');
 buscar.value='001';buscar.dispatchEvent(new ui.w.Event('input'));
 assert.match(ui.doc.querySelector('.mgk-envios-lista').textContent,/Ana Sol/);
 assert.doesNotMatch(ui.doc.querySelector('.mgk-envios-lista').textContent,/Abel Norte/);
 await ui.click('#estadoEnviosMGK [data-action="registro-pdf"]');
 assert.equal(guardados.length,2);
 assert.equal(await guardados[1].blob.text(),pdf);
 assert.ok(ui.state.enviosCalls.every(c=>c.action==='ver'&&c.data.grupo===g.id));
 ui.close();
}
(async()=>{
 await registroPDF();
 const owner=await setup();await owner.click('[data-action="abrir-reserva"]');await owner.click('[data-action="estado-envios"]');const d=owner.doc;
 assert.match(d.querySelector('#estadoEnviosMGK').textContent,/001/);assert.match(d.querySelector('#estadoEnviosMGK').textContent,/Frank · 002/);assert.match(d.querySelector('#estadoEnviosMGK').textContent,/Sin confirmar anterior/);
 d.querySelector('#enviosFiltro').value='anterior';d.querySelector('#enviosFiltro').dispatchEvent(new owner.w.Event('change'));assert.equal(d.querySelectorAll('[data-envio-id]').length,2);
 const t=owner.state.groups[0].entradas[1],before={codigo:t.codigo,invitacion:t.invitacion,id:t.id};await owner.click('[data-envio-id] button');await owner.click('#enviosReactivar');await owner.click('#enviosCancelar');assert.equal(t.envio_estado,'anterior');await owner.click('#enviosReactivar');await owner.click('#enviosGuardar');assert.equal(t.envio_estado,'disponible');assert.deepEqual({codigo:t.codigo,invitacion:t.invitacion,id:t.id},before);assert.equal(d.querySelector('[data-lista="envios"] [data-direction="prev"]').disabled,true,'Refresh does not re-enable disabled pagination');
 d.querySelector('#enviosFiltro').value='personal';d.querySelector('#enviosFiltro').dispatchEvent(new owner.w.Event('change'));await owner.click('[data-envio-id] button');assert.equal(d.querySelector('#enviosReactivar'),null);assert.equal(d.querySelector('#enviosConfirmar'),null);owner.state.groups[0].entradas[0].utilizada=true;await owner.click('#enviosActualizarEntrada');assert.equal(d.querySelector('#enviosReactivar'),null);await owner.click('#enviosVolver');assert.match(d.querySelector('.mgk-envios-resumen').textContent,/1 personales/);owner.close();
 const pub=await setup('#grupo=00000000-0000-4000-8000-000000000200');const panel=pub.doc.querySelector('main.panel');assert.match(panel.textContent,/0 envíos confirmados|1 envíos confirmados/);assert.doesNotMatch(panel.textContent,/375|Pendiente|€/);pub.state.groups[0].entradas[4].utilizada=true;await pub.textButton('Actualizar estado',panel);assert.match(panel.querySelector('.mgk-compact-reparto-resumen').textContent,/1 envíos confirmados/,'Entering does not erase the manual shipment record');
 assert.equal(panel.querySelector('[data-action="registro-pdf"]'),null);
 // The first two legacy tickets cannot be treated as delivered or prepared publicly.
 assert.equal([...panel.querySelectorAll('button')].some(b=>b.textContent==='Preparar envío'),false);assert.match(panel.textContent,/Sin confirmar anterior/);
 await panel.querySelector('[data-lista="entradas"] [data-direction="next"]').onclick();await pub.textButton('Continuar envío',panel);const prepared=pub.state.groups[0].entradas[3],inv=prepared.invitacion;
 pub.w.navigator.share=async()=>{throw new pub.w.DOMException('cancelled','AbortError');};await pub.textButton('Compartir',panel);assert.equal(prepared.envio_estado,'preparada');assert.equal(confirms(pub).length,0);assert.match(panel.textContent,/cancelado/);
 pub.w.navigator.share=async data=>{pub.state.shared=data;};await pub.textButton('Compartir',panel);assert.equal(confirms(pub).length,0);assert.ok(!pub.state.shared.text.includes('#entrada='));assert.ok(pub.state.shared.url.includes('#entrada='));
 await pub.textButton('Instagram',panel);assert.equal(confirms(pub).length,0);assert.ok(pub.state.clipboard.includes(inv));await pub.textButton('Copiar enlace',panel);assert.equal(confirms(pub).length,0);assert.ok(panel.querySelector('a[href^="https://wa.me/"]'));await pub.click('[data-action="cerrar-envio"]');assert.equal(prepared.envio_estado,'preparada');await pub.textButton('Continuar envío',panel);assert.equal(prepared.invitacion,inv);
 pub.state.failEnvioResponse='confirmar_envio';await pub.click('[data-action="confirmar-envio"]');assert.equal(prepared.envio_estado,'confirmada');await pub.click('[data-action="confirmar-envio"]');assert.equal(confirms(pub).length,2);assert.equal(confirms(pub)[0].data.solicitud,confirms(pub)[1].data.solicitud);assert.equal(panel.querySelector('[data-action="confirmar-envio"]'),null);assert.match(panel.textContent,/Confirmación manual/);pub.close();
 console.log('OK: estados numerados, legado incierto, reactivación mismo QR, personales protegidas y confirmación pública solo manual');
})().catch(e=>{console.error(e);process.exit(1);});
