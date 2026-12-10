const {JSDOM}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'..');
const html=fs.readFileSync(root+'/index.html','utf8'),js=fs.readFileSync(root+'/v15.js','utf8'),mobile=fs.readFileSync(root+'/mobile.js','utf8');
const inline=html.split('<script>')[1].split('</script>')[0];
const E='00000000-0000-4000-8000-000000000010',G='00000000-0000-4000-8000-000000000011',T='00000000-0000-4000-8000-000000000012',I='00000000-0000-4000-8000-000000000013';
const delay=()=>new Promise(r=>setTimeout(r,30));
let entrada={id:I,cliente:'Prueba · 001',precio:25,pagada:false,consumiciones:2,ropero:false,invitacion:T,envio:'pendiente',utilizada:false,anulada:false};
let prenda=null,vaciados=0,ultimaReserva=null,canceladaTest=false,puertaCompleta=false;
let estadoPuerta='VALIDA',accesosPuerta=0,errorPuerta=false;
const rosaPruebas=Array.from({length:30},(_,i)=>({codigo:'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),demo_token:'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),cliente:'ROSA PRUEBA '+String(i+1).padStart(2,'0'),precio:25,pagada:false,consumiciones:2,ropero:false,tipo:'2 refrescos / cervezas',evento:{nombre:'ROSA — PRUEBA V12',fecha:'2026-12-12T19:00:00Z'}}));
let grupo={id:G,token:G,nombre:'Prueba',total:50,abonado:25,pendiente:25,evento:{id:E,nombre:'Evento aislado',fecha:'2026-12-12T19:00:00Z'},entradas:[entrada]};
function setup(hash='',role='admin',perfil){
 const dom=new JSDOM(html,{url:'https://example.test/'+hash,runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 w.confirm=()=>true;
 w.Html5Qrcode=class{async start(c,o,fn){w.scanTest=fn;}async stop(){}clear(){}};
 if(perfil)w.localStorage.setItem('maggyk_perfil_equipo_v1',perfil);
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=(tipo)=>tipo==='image/jpeg'?'data:image/jpeg;base64,/9j/2Q==':'data:image/png;base64,AA==';
 w.qrcode=()=>({addData(){},make(){},getModuleCount(){return 21},isDark(){return false}});
 w.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{}}}),onAuthStateChange:()=>{},getUser:async()=>({data:{user:{email:'personal@example.test'}}}),signInWithPassword:async({password})=>({error:password==='clave-privada'?null:{message:'incorrecta'}}),signOut:async()=>({})},rpc:async(n,p)=>{
  let data;
  if(n==='mgk_rosa_prueba_enlace'){data=G;}else if(n==='mgk_rosa_prueba_ver'){data=p.p_token===G?rosaPruebas:rosaPruebas.filter(t=>t.demo_token===p.p_token);}else if(n==='mgk_ropero_vaciar'){if(p.p_confirmacion==='VACIAR'){vaciados++;data={archivadas:2};}else data={total:2,ocupadas:1,prev:'prueba'};}else if(n==='mgk_ropero_operar'){
   if(p.p_accion==='listar')data=prenda&&!prenda.entregada?[prenda]:[];
   if(p.p_accion==='guardar'){prenda={codigo:I,percha:p.p_datos.percha,tipo:p.p_datos.tipo,creada:'2026-12-09T12:00:00Z',entregada:false};data=prenda;}
   if(p.p_accion==='consultar')data=prenda;
   if(p.p_accion==='entregar'){prenda.entregada=true;data=prenda;}
  }else if(n==='mgk_ropero_resguardo'){data=prenda;}else if(n==='mgk_v15_admin'){
   if(p.p_accion==='pagar'){grupo.pendiente=0;grupo.abonado=50;entrada.pagada=true;data=grupo;}else if(p.p_accion==='crear_fecha'){ultimaReserva=p.p_datos;data={...grupo,entradas:Array.from({length:p.p_datos.copas+p.p_datos.bebidas},()=>entrada)};}else if(p.p_accion==='cancelar'){canceladaTest=p.p_datos.confirmar==='ELIMINAR';data={cancelada:canceladaTest};}else data=canceladaTest?[]:[grupo];
  }else if(n==='mgk_v15_reparto'){
   if(p.p_accion==='asignar'){entrada.envio='preparado';entrada.invitado=p.p_datos.nombre;entrada.telefono=p.p_datos.telefono;}
   if(p.p_accion==='confirmar')entrada.envio='confirmado';
   if(p.p_accion==='repartir_una_vez'){
    if(entrada.envio==='confirmado')return {data:null,error:{message:'Esta entrada ya está repartida y bloqueada'}};
    entrada.envio='confirmado';data={invitacion:T,cliente:entrada.cliente,bloqueada:true};
   }else data={...grupo,entradas:grupo.entradas.map(({invitacion,...t})=>({...t}))};
  }else if(n==='mgk_validar_auto'){
   if(errorPuerta)return {data:null,error:{message:'Conexión de prueba interrumpida'}};
   if(estadoPuerta==='VALIDA')accesosPuerta++;
   const accesos=puertaCompleta?30:accesosPuerta;
   data={estado:estadoPuerta,cliente:'Prueba',evento:'Evento aislado',reserva:'Prueba',pendiente:grupo.pendiente,total_reserva:30,accesos_reserva:accesos,faltan_reserva:30-accesos};
  }else data=n==='mgk_rol'?role:n==='mgk_eventos_puerta'?[{id:E,nombre:'Evento aislado',fecha:'2026-12-12T19:00:00Z'}]:n==='mgk_v15_aforo'?{aforo:50,emitidas:2,accesos:0}:n==='mgk_puerta_reservas'?[{id:G,evento_id:E,reserva:'Prueba',evento:'Evento aislado',total:30,accesos:puertaCompleta?30:accesosPuerta,pendiente:grupo.pendiente}]:n==='mgk_v15_ticket'?{...entrada,codigo:I,evento:grupo.evento}:null;
  return {data,error:null};
 }} )};
 w.eval(inline+'\n'+js+'\n'+mobile);
 return dom;
}
(async()=>{
 for(const puesto of ['puerta','ropero']){
  const app=setup('?configurar=personal&puesto='+puesto,'portero');await delay();
  const dom=app.window.document;
  assert.equal(dom.querySelector('#modoEmitir').hidden,true);
  assert.equal(dom.querySelector('#modoRopero').hidden,puesto==='puerta');
  assert.equal(dom.querySelector('#modoPuerta').hidden,puesto==='ropero');
  assert.equal(dom.querySelector('#roperoReal').hidden,puesto==='puerta');
  assert.equal(dom.querySelector('#puerta').hidden,puesto==='ropero');
  assert.equal(app.window.emailPuestoMGK('frankilopez6@gmail.com'),'frankilopez6+maggyk-'+puesto+'@gmail.com');
  assert.equal(app.window.emailPuestoMGK('personal@example.test'),'personal@example.test');
  assert.match(dom.querySelector('#tituloAcceso').textContent,new RegExp(puesto,'i'));
  dom.querySelector('#salir').click();
  assert.equal(dom.querySelector('#menu').hidden,false);
  assert.equal(dom.querySelector('#controlSalida').hidden,false);
  dom.querySelector('#claveSalida').value='incorrecta';
  dom.querySelector('#formSalida').dispatchEvent(new app.window.Event('submit',{cancelable:true}));await delay();
  assert.equal(dom.querySelector('#menu').hidden,false);
  assert.match(dom.querySelector('#estadoSalida').textContent,/incorrecta/);
  dom.querySelector('#claveSalida').value='clave-privada';
  dom.querySelector('#formSalida').dispatchEvent(new app.window.Event('submit',{cancelable:true}));await delay();
  assert.equal(dom.querySelector('#menu').hidden,true);
  app.window.close();
 }
 const d=setup();const w=d.window,doc=w.document;await delay();
 assert.equal(doc.querySelector('#menu').hidden,false);
 assert.equal(doc.querySelector('#accesoJefeMGK'),null);
 assert.equal(doc.querySelector('#prepararEquipoMGK').hidden,false);
 doc.querySelector('#compartirEquipoMGK').click();
 assert.equal(doc.querySelector('#enlaceEquipoMGK').value,'https://example.test/?configurar=personal');
 assert.equal(doc.querySelector('#enlaceEquipoMGK').hidden,false);

 doc.querySelector('#abrirGrupo').click();await delay();
 assert.match(doc.querySelector('#v15Reservas').textContent,/PENDIENTE/);
 assert.match(doc.querySelector('#v15Reservas').textContent,/Confirmar pago recibido/);
 doc.querySelector('#modoPuerta').click();
 doc.querySelector('#codigo').value=I;
 doc.querySelector('#validar').dispatchEvent(new w.Event('submit',{cancelable:true}));await delay();
 const puertaVista=doc.querySelector('#v15Puerta');
 assert.equal(puertaVista.dataset.state,'VALIDA');
 assert.match(puertaVista.textContent,/ACCESO AUTORIZADO · DEJAR PASAR/);assert.match(puertaVista.textContent,/NO ENTREGAR VALES/);
 assert.match(puertaVista.querySelector('.mgk-pago-pendiente').textContent,/Pendiente/);
 assert.doesNotMatch(puertaVista.textContent,/NO DEJAR PASAR/);
 assert.match(puertaVista.textContent,/Prueba/);assert.match(puertaVista.textContent,/Evento aislado/);
 assert.match(puertaVista.textContent,/1 \/ 30/);assert.match(puertaVista.textContent,/Faltan 29 personas/);
 assert.match(doc.querySelector('#puertaReservasMGK').textContent,/1 \/ 30 personas/);
 for(const [estado,mensaje] of [['DUPLICADA',/QR YA UTILIZADO/],['EVENTO_INACTIVO',/EVENTO DESACTIVADO/]]){
  estadoPuerta=estado;await w.validar(I);
  assert.equal(puertaVista.dataset.state,'error');assert.match(puertaVista.textContent,mensaje);
  assert.doesNotMatch(puertaVista.textContent,/ACCESO AUTORIZADO/);
  assert.match(puertaVista.textContent,/1 \/ 30/);assert.equal(accesosPuerta,1);
 }
 errorPuerta=true;await w.validar(I);
 assert.equal(puertaVista.dataset.state,'error');assert.match(puertaVista.textContent,/NO SE HA VALIDADO/);
 assert.doesNotMatch(puertaVista.textContent,/ACCESO AUTORIZADO/);
 assert.equal(puertaVista.querySelector('.mgk-contador-puerta'),null);assert.equal(accesosPuerta,1);
 errorPuerta=false;estadoPuerta='VALIDA';
 console.log('OK: puerta autoriza con saldo pendiente, muestra conteo y rechaza duplicados, eventos inactivos y errores');
 puertaCompleta=true;await w.cargarAforoV15();
 assert.match(doc.querySelector('#puertaReservasMGK').textContent,/COMPLETA/);
 await [...doc.querySelectorAll('#puertaReservasMGK button')].find(b=>b.textContent==='Retirar de puerta').onclick();
 assert.equal(doc.querySelector('#puertaReservasMGK article'),null);
 await doc.querySelector('#puertaReservasMGK button').onclick();
 assert.match(doc.querySelector('#puertaReservasMGK').textContent,/30 \/ 30/);
 puertaCompleta=false;
 doc.querySelector('#modoRopero').click();await delay();
 assert.equal(doc.querySelector('#ropVaciarAdmin').hidden,false);
 w.prompt=()=>null;doc.querySelector('#ropVaciarBoton').click();await delay();
 assert.equal(vaciados,0);
 w.prompt=()=>'VACIAR';doc.querySelector('#ropVaciarBoton').click();await delay();
 assert.equal(vaciados,1);
 assert.match(doc.querySelector('#ropVaciarEstado').textContent,/2 registros archivados/);

 d.window.close();
 const igAdmin=setup();await delay();
 let igTexto='';
 Object.defineProperty(igAdmin.window.navigator,'clipboard',{value:{writeText:async t=>{igTexto=t;}}});
 const igReserva=[...igAdmin.window.document.querySelectorAll('#v15Reservas button')].find(x=>/entradas por Instagram/.test(x.textContent));
 assert.ok(igReserva);await igReserva.onclick();
 assert.ok(igTexto.includes('#grupo='+G));assert.ok(igAdmin.window.document.querySelector('#v15Reservas a[href="https://www.instagram.com/direct/inbox/"]'));
 igAdmin.window.close();
 const d2=setup('#grupo='+G);await delay();
 const p=d2.window.document.querySelector('main.panel');
 assert.match(p.textContent,/1 entradas · 0 repartidas y bloqueadas/);
 assert.equal(p.querySelector('input[type=tel]'),null);
 assert.equal(p.querySelector('input[placeholder="Nombre del invitado"]'),null);
 const preparar=[...p.querySelectorAll('button')].find(x=>x.textContent==='Preparar envío');
 assert.ok(preparar);assert.equal(p.querySelector('a[href*="#entrada="]'),null);
 await preparar.onclick();
 assert.match(p.textContent,/1 repartidas y bloqueadas/);
 let compartido=null;
 d2.window.navigator.share=async x=>{compartido=x;};
 await [...p.querySelectorAll('button')].find(x=>x.textContent==='Compartir').onclick();
 assert.ok(compartido.url.endsWith('#entrada='+T));
 assert.match(p.textContent,/REPARTIDA/);
 assert.ok(![...p.querySelectorAll('button')].some(x=>/Compartir|Preparar envío|Enviar por WhatsApp/.test(x.textContent)));
 const otroMovil=setup('#grupo='+G);await delay();
 assert.match(otroMovil.window.document.querySelector('main.panel').textContent,/REPARTIDA/);
 assert.ok(![...otroMovil.window.document.querySelectorAll('main.panel button')].some(x=>/Preparar envío|Compartir/.test(x.textContent)));
 otroMovil.window.close();
 d2.window.close();
 entrada.envio='pendiente'; // escenario independiente, API simulada
 const igCliente=setup('#grupo='+G);await delay();const igPanel=igCliente.window.document.querySelector('main.panel');
 let igIndividual='';
 Object.defineProperty(igCliente.window.navigator,'clipboard',{value:{writeText:async t=>{igIndividual=t;}}});
 await [...igPanel.querySelectorAll('button')].find(x=>x.textContent==='Preparar envío').onclick();
 await [...igPanel.querySelectorAll('button')].find(x=>x.textContent==='Enviar por Instagram').onclick();
 assert.ok(igIndividual.includes('#entrada='+T));assert.ok(!igIndividual.includes('#grupo='));
 assert.ok(igPanel.querySelector('a[href="https://www.instagram.com/direct/inbox/"]'));
 assert.ok(![...igPanel.querySelectorAll('button')].some(x=>/Preparar envío|Enviar por Instagram|Enviar por WhatsApp|Compartir/.test(x.textContent)));
 const igOtro=setup('#grupo='+G);await delay();assert.match(igOtro.window.document.querySelector('main.panel').textContent,/REPARTIDA/);
 igOtro.window.close();igCliente.window.close();
 console.log('OK: Instagram reserva completa, enlace individual y bloqueo de reenvío');

 const d3=setup('#entrada='+T);await delay();
 assert.match(d3.window.document.querySelector('main.panel').textContent,/ACCESO PERMITIDO/);
 assert.ok(d3.window.document.querySelector('main.panel img'));
 d3.window.close();
 const adminStaff=setup('?configurar=personal','admin');await delay();assert.equal(adminStaff.window.document.querySelector('#menu').hidden,true);adminStaff.window.close();
 const staff=setup('?configurar=personal','portero');await delay();
 const sd=staff.window.document;
 assert.equal(staff.window.localStorage.getItem('maggyk_perfil_equipo_v1'),'personal');
 assert.equal(sd.querySelector('#prepararEquipoMGK').hidden,true);
 assert.equal(sd.querySelector('#accesoJefeMGK'),null);
 for(const [url,role,perfil,restricted] of [
  ['?personal=1','admin','jefe',false],
  ['?jefe=1','portero','personal',true],
  ['?configurar=jefe','admin','personal',false],
  ['','portero',null,true]
 ]){
  const equipo=setup(url,role,perfil);await delay();const ui=equipo.window.document;
  assert.equal(ui.querySelector('#modoEmitir').hidden,restricted);
  assert.equal(ui.querySelector('#prepararEquipoMGK').hidden,restricted);
  assert.equal(ui.querySelector('#accesoJefeMGK'),null);equipo.window.close();
 }

 assert.equal(sd.querySelector('#modoEmitir').hidden,true);
 assert.equal(sd.querySelector('#puerta').hidden,false);
 assert.equal(sd.querySelector('#instalacionMovil').hidden,false);
 sd.querySelector('#modoRopero').click();await delay();
 assert.equal(sd.querySelector('#roperoReal').hidden,false);
 assert.equal(sd.querySelector('#ropVaciarAdmin').hidden,true);
 assert.equal(sd.querySelector('#roperoDemo').hidden,true);
 const guardar=sd.querySelector('#ropGuardar');guardar.elements.percha.value=12;
 guardar.dispatchEvent(new staff.window.Event('submit',{cancelable:true}));await delay();
 assert.match(sd.querySelector('#ropDetalle').textContent,/012/);
 assert.equal(sd.querySelector('#ropResguardo').hidden,false);
 assert.equal(sd.querySelector('#ropTel'),null);
 assert.equal(sd.querySelector('#ropWA'),null);
 assert.equal(sd.querySelector('#ropEnlace').href,'https://example.test/#resguardo='+I);
 sd.querySelector('#ropOcultar').click();
 assert.equal(sd.querySelector('#ropResguardo').hidden,true);
 assert.equal(prenda.entregada,false);

 const clienteR=setup('#resguardo='+I);await delay();
 assert.match(clienteR.window.document.querySelector('main.panel').textContent,/PRENDA GUARDADA/);
 const tarjeta=clienteR.window.document.querySelector('.ropTarjetaCliente');
 assert.match(tarjeta.textContent,/ROPERO DIGITAL/);
 assert.equal(tarjeta.querySelector('.ropTarjetaNumero').textContent,'012');
 assert.ok(tarjeta.querySelector('canvas'));
 assert.doesNotMatch(tarjeta.textContent,/PRUEBA/);

 const recoger=sd.querySelector('#ropRecoger');
 sd.querySelector('#ropScan').click();await delay();
 await staff.window.scanTest('https://example.test/#resguardo='+I);await delay();
 assert.match(recoger.textContent,/PERCHA 012/);
 assert.equal(recoger.querySelector('button').disabled,false);
 recoger.dispatchEvent(new staff.window.Event('submit',{cancelable:true}));await delay();
 assert.match(sd.querySelector('#ropEstado').textContent,/ENTREGADA/);
 const recogida=setup('#resguardo='+I);await delay();
 const tarjetaEntregada=recogida.window.document.querySelector('.ropTarjetaCliente');
 assert.match(tarjetaEntregada.textContent,/PRENDA YA ENTREGADA/);
 assert.equal(tarjetaEntregada.querySelector('canvas'),null);
 recogida.window.close();

 staff.window.close();clienteR.window.close();
 const pruebaRosa=setup('#prueba='+G);await delay();
 const pd=pruebaRosa.window.document;
 assert.match(pd.querySelector('main.panel').textContent,/SIMULACIÓN/);
 assert.equal(pd.querySelectorAll('main.panel section').length,30);
 const primera=pd.querySelector('main.panel section');
 assert.equal(primera.querySelector('input'),null);
 const envio=[...primera.querySelectorAll('a')].find(x=>x.textContent==='Enviar por WhatsApp').href;
 assert.ok(decodeURIComponent(envio).includes('#prueba='+rosaPruebas[0].demo_token));
 assert.ok(!decodeURIComponent(envio).includes('#entradas='));
 pruebaRosa.window.close();
 const individual=setup('#prueba='+rosaPruebas[0].demo_token);await delay();
 assert.equal(individual.window.document.querySelectorAll('main.panel section').length,1);
 assert.ok(individual.window.document.querySelector('main.panel img'));
 assert.match(individual.window.document.querySelector('main.panel').textContent,/ROSA PRUEBA 01/);
 individual.window.close();
 console.log('OK: Rosa, enlaces cortos de prueba y 30 entradas sin duplicados');
 const directo=setup();await delay();
 const dd=directo.window.document,form=dd.querySelector('#formGrupo');
 assert.equal(dd.querySelector('#grupo').hidden,false);
 assert.notEqual(directo.window.getComputedStyle(form).display,'none');
 assert.equal(dd.querySelector('#mezclaReserva').hidden,false);
 form.elements.nombre.value='Eva';form.elements.fecha.value='2099-12-12';form.elements.personas.value='30';form.elements.paquete.value='mixto';form.elements.mixto.value='10';
 form.dispatchEvent(new directo.window.Event('input',{bubbles:true}));
 assert.match(dd.querySelector('#totalGrupo').textContent,/30 entradas/);
 assert.equal(form.elements.bebidasVisibles.value,'20');
 form.elements.bebidasVisibles.value='12';form.elements.bebidasVisibles.dispatchEvent(new directo.window.Event('input',{bubbles:true}));
 assert.equal(form.elements.mixto.value,'18');
 form.elements.mixto.value='10';form.elements.mixto.dispatchEvent(new directo.window.Event('input',{bubbles:true}));
 assert.equal(form.elements.bebidasVisibles.value,'20');
 form.elements.nombre.value='';form.dispatchEvent(new directo.window.Event('submit',{cancelable:true}));await delay();
 assert.match(dd.querySelector('#estadoGeneracion').textContent,/nombre/);
 form.elements.nombre.value='Eva';
 directo.window.confirm=()=>{throw Error('No debe abrir una confirmación al generar');};
 form.dispatchEvent(new directo.window.Event('submit',{cancelable:true}));await delay();
 assert.equal(ultimaReserva.nombre,'Eva');assert.equal(ultimaReserva.fecha,'2099-12-12');assert.equal(ultimaReserva.copas,10);assert.equal(ultimaReserva.bebidas,20);assert.equal(ultimaReserva.ropero,false);assert.equal(ultimaReserva.num_copas,3);assert.equal(ultimaReserva.num_bebidas,2);
 assert.match(dd.querySelector('#resultado').textContent,/30 QR guardados/);
 assert.match(dd.querySelector('#estadoGeneracion').textContent,/30 QR guardados/);
 assert.equal(dd.querySelector('#reservaResultado').hidden,false);
 assert.ok([...dd.querySelectorAll('#reservaResultado a')].some(a=>/Enviar las 30 entradas/.test(a.textContent)));
 assert.ok([...dd.querySelectorAll('#reservaResultado button')].some(b=>b.textContent==='Imprimir consumiciones (sin QR)'));
 assert.ok([...dd.querySelectorAll('#reservaResultado button')].some(b=>b.textContent==='Guardar consumiciones en PDF'));
 directo.window.close();
 const grupoDirecto=setup('#grupo='+G);await delay();
 const gd=grupoDirecto.window.document.querySelector('main.panel');
 assert.match(gd.textContent,/REPARTIDA/);
 assert.ok(![...gd.querySelectorAll('button')].some(b=>b.textContent==='Preparar envío'));
 assert.equal(gd.querySelector('input[type=tel]'),null);
 entrada.utilizada=true;
 const usado=setup('#entrada='+T);await delay();
 assert.match(usado.window.document.querySelector('main.panel').textContent,/QR YA UTILIZADO/);
 assert.equal(usado.window.document.querySelector('main.panel img'),null);
 usado.window.close();entrada.utilizada=false;
 assert.ok(![...gd.querySelectorAll('button')].some(b=>/Imprimir|consumiciones en PDF/.test(b.textContent)));
 grupoDirecto.window.close();
 const adminVales=setup();await delay();
 const vd=adminVales.window.document;
 const imprimir=[...vd.querySelectorAll('#v15Reservas button')].find(b=>b.textContent==='Imprimir consumiciones (sin QR)');
 assert.ok(imprimir);
 let impreso=0;
 adminVales.window.URL.createObjectURL=()=>{impreso=vd.querySelectorAll('#impresion .cupon').length;assert.equal(vd.querySelectorAll('#impresion canvas,#impresion img').length,0);return 'blob:demo';};adminVales.window.URL.revokeObjectURL=()=>{};adminVales.window.HTMLAnchorElement.prototype.click=()=>{};
 await imprimir.onclick();
 assert.equal(impreso,2);
 const ejemplo=adminVales.window.valesV16([{t:{id:I,cliente:'Eva 001',consumiciones:3},evento:grupo.evento},{t:{id:T,cliente:'Eva 002',consumiciones:2},evento:grupo.evento}]);
 assert.equal(ejemplo.length,2);assert.equal(ejemplo[0].n,3);assert.equal(ejemplo[1].n,2);assert.equal(ejemplo.filter(x=>x.copa).length,1);
 const pdfClaro=adminVales.window.pdfValesV16(Array.from({length:30},(_,i)=>ejemplo[i%2]));
 assert.match(pdfClaro,/\/Type \/Pages \/Count 5 /);assert.ok(pdfClaro.includes('1 COPA'));assert.ok(pdfClaro.includes('1 CONSUMICI'));assert.ok(pdfClaro.includes('EVENTO:'));assert.ok(pdfClaro.includes('PERSONA 01/02'));assert.ok(pdfClaro.includes('3 COPAS'));assert.ok(pdfClaro.includes('2 CONSUMICIONES'));assert.ok(pdfClaro.includes('1 1 1 rg'));assert.ok(!pdfClaro.includes('/Subtype /Image'));
 assert.equal(pdfClaro.slice(Number(pdfClaro.match(/startxref\n(\d+)/)[1]),Number(pdfClaro.match(/startxref\n(\d+)/)[1])+4),'xref');
 assert.match(vd.querySelector('#impresion').textContent,/TINTO DE VERANO/);
 assert.ok([...vd.querySelectorAll('#v15Reservas button')].some(b=>b.textContent==='Guardar consumiciones en PDF'));
 const eliminar=[...vd.querySelectorAll('#v15Reservas button')].find(b=>b.textContent==='Eliminar reserva');
 assert.ok(eliminar);
 adminVales.window.confirm=()=>false;await eliminar.onclick();assert.equal(canceladaTest,false);
 adminVales.window.confirm=()=>true;await eliminar.onclick();assert.equal(canceladaTest,true);
 assert.match(vd.querySelector('#v15Reservas').textContent,/Aún no hay reservas/);
 adminVales.window.close();
 console.log('OK: vales sin QR solo administración y eliminar reserva con confirmación');

 console.log('OK: formulario simple de reserva y QR individuales desde el enlace compartido');
 console.log('OK: instalación, modo personal y flujo ropero (interfaz con API simulada)');
 console.log('OK: interfaz DOM de administración, puerta, reparto y tarjeta QR (API y canvas de prueba)');
})().catch(e=>{console.error(e);process.exit(1)});

