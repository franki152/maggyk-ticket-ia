const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'..');
const html=fs.readFileSync(root+'/index.html','utf8'),js=fs.readFileSync(root+'/v15.js','utf8'),mobile=fs.readFileSync(root+'/mobile.js','utf8');
const compact=fs.existsSync(root+'/compact.js')?fs.readFileSync(root+'/compact.js','utf8'):'';
const locales=fs.existsSync(root+'/locales.js')?fs.readFileSync(root+'/locales.js','utf8'):'';
const negocios=fs.existsSync(root+'/negocios.js')?fs.readFileSync(root+'/negocios.js','utf8'):'';
const inline=html.split('<script>')[1].split('</script>')[0];
const E='00000000-0000-4000-8000-000000000010',G='00000000-0000-4000-8000-000000000011',T='00000000-0000-4000-8000-000000000012',I='00000000-0000-4000-8000-000000000013';
const delay=()=>new Promise(r=>setTimeout(r,30));
let entrada={id:I,cliente:'Prueba · 001',precio:25,pagada:false,consumiciones:2,ropero:false,invitacion:T,envio:'pendiente',utilizada:false,anulada:false};
let prenda=null,vaciados=0,ultimaReserva=null,canceladaTest=false,puertaCompleta=false;
let estadoPuerta='VALIDA',accesosPuerta=0,errorPuerta=false;
const rosaPruebas=Array.from({length:30},(_,i)=>({codigo:'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),demo_token:'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),cliente:'ROSA PRUEBA '+String(i+1).padStart(2,'0'),precio:25,pagada:false,consumiciones:2,ropero:false,tipo:'2 refrescos / cervezas',evento:{nombre:'ROSA — PRUEBA V12',fecha:'2026-12-12T19:00:00Z'}}));
let grupo={id:G,token:G,nombre:'Prueba',total:50,abonado:25,pendiente:25,evento:{id:E,nombre:'Evento aislado',fecha:'2026-12-12T19:00:00Z'},entradas:[entrada]};
function setup(hash='',role='admin',perfil,fixture={}){
 const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>{if(!/Not implemented: navigation/.test(error.message))throw error;});
 const dom=new JSDOM(html,{url:'https://example.test/'+hash,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
 const w=dom.window;
 w.fetch=async()=>({ok:true,json:async()=>({})});w.Headers=Headers;w.Request=Request;w.Response=Response;
 w.confirm=()=>true;
 w.Html5Qrcode=class{async start(c,o,fn){w.scanTest=fn;}async stop(){}clear(){}};
 if(perfil)w.localStorage.setItem('maggyk_perfil_equipo_v1',perfil);
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=(tipo)=>tipo==='image/jpeg'?'data:image/jpeg;base64,/9j/2Q==':'data:image/png;base64,AA==';
 w.qrcode=()=>({addData(){},make(){},getModuleCount(){return 21},isDark(){return false}});
 w.supabase={createClient:()=>({from:fixture.from,auth:{getSession:async()=>({data:{session:{user:{id:'00000000-0000-4000-8000-000000074000',email:'personal@example.test'}}}}),onAuthStateChange:()=>{},getUser:async()=>({data:{user:{id:'00000000-0000-4000-8000-000000074000',email:'personal@example.test'}}}),signInWithPassword:async({password})=>{fixture.signInCalls??=[];fixture.signInCalls.push(password);return {error:password==='clave-privada'?null:{message:'incorrecta'}};},signOut:async()=>({})},rpc:async(n,p)=>{
  let data;
  if(n==='mgk_clave_puesto'){data={configurada:fixture.privateExitConfigured!==false,valida:fixture.privateExitConfigured!==false&&p.p_clave==='clave-privada',mensaje:fixture.privateExitConfigured===false?'Configura la contraseña desde el móvil del jefe.':'Clave incorrecta. La sesión continúa abierta.'};}else if(n==='mgk_locales'){const venue={id:'00000000-0000-4000-8000-000000070000',nombre:'MAGGYK'};data={actual:venue,locales:[venue],puede_crear:role==='admin'};}else if(n==='mgk_rosa_prueba_enlace'){data=G;}else if(n==='mgk_rosa_prueba_ver'){data=p.p_token===G?rosaPruebas:rosaPruebas.filter(t=>t.demo_token===p.p_token);}else if(n==='mgk_ropero_vaciar'){if(p.p_confirmacion==='VACIAR'){vaciados++;data={archivadas:2};}else data={total:2,ocupadas:1,prev:'prueba'};}else if(n==='mgk_ropero_operar'){
   if(p.p_accion==='listar')data=fixture.ropa?fixture.ropa.filter(t=>!t.entregada):prenda&&!prenda.entregada?[prenda]:[];
   if(p.p_accion==='guardar'){prenda={codigo:I,percha:p.p_datos.percha,tipo:p.p_datos.tipo,creada:'2026-12-09T12:00:00Z',entregada:false};data=prenda;}
   if(p.p_accion==='consultar')data=prenda;
   if(p.p_accion==='entregar'){prenda.entregada=true;data=prenda;}
   if(p.p_accion==='liberar'){fixture.liberaciones??=[];fixture.liberaciones.push(p.p_datos.perchas);for(const x of p.p_datos.perchas){const t=fixture.ropa?.find(t=>t.percha===x.percha&&t.creada===x.creada);if(t)t.entregada=true;}data={};}
  }else if(n==='mgk_reserva_cobrar'){
   fixture.cobros??={};const d=p.p_datos,anterior=fixture.cobros[d.solicitud];
   if(anterior)assert.deepEqual(anterior.datos,d,'A pending UI payment keeps the same payload');
   if(!anterior&&p.p_accion==='registrar'){
    const estado=grupo.total===d.total_esperado&&grupo.abonado===d.abonado_esperado?'registrado':'revisar';
    fixture.cobros[d.solicitud]={datos:{...d},estado};if(estado==='registrado'){grupo.abonado+=d.importe;grupo.pendiente=grupo.total-grupo.abonado;entrada.pagada=grupo.pendiente===0;}
   }
   data={estado:fixture.cobros[d.solicitud]?.estado||'sin_confirmar',grupo:d.grupo,solicitud:d.solicitud,importe:d.importe,metodo:d.metodo,disponible:true,reserva:grupo};
  }else if(n==='mgk_ropero_resguardo'){data=prenda;}else if(n==='mgk_v15_admin'){
   if(p.p_accion==='pagar'){grupo.pendiente=0;grupo.abonado=50;entrada.pagada=true;data=grupo;}else if(p.p_accion==='crear_fecha'){ultimaReserva=p.p_datos;data={...grupo,entradas:Array.from({length:p.p_datos.copas+p.p_datos.bebidas},()=>entrada)};fixture.createdGroups=[data];}else if(p.p_accion==='cancelar'){canceladaTest=p.p_datos.confirmar==='ELIMINAR';data={cancelada:canceladaTest};}else data=fixture.createdGroups||fixture.groups||(canceladaTest?[]:[grupo]);
  }else if(n==='mgk_v15_reparto'){
   if(p.p_accion==='asignar'){entrada.envio='preparado';entrada.invitado=p.p_datos.nombre;entrada.telefono=p.p_datos.telefono;}
   if(p.p_accion==='confirmar')entrada.envio='confirmado';
   if(p.p_accion==='mi_entrada'){const t=fixture.publicGroup?.entradas.find(x=>x.responsable);data={invitacion:t?.invitacion,utilizada:t?.utilizada};}
   else if(['preparar_envio','confirmar_envio'].includes(p.p_accion)){
    const target=fixture.publicGroup?.entradas.find(t=>t.id===p.p_datos.entrada)||entrada;
    if(p.p_datos.revision!==target.envio_revision)return {data:null,error:{message:'Estado cambiado'}};
    if(p.p_accion==='preparar_envio'){
     if(target.envio==='confirmado')return {data:null,error:{message:'Entrada bloqueada'}};
     target.envio='preparado';target.envio_estado='preparada';target.preparacion=w.crypto.randomUUID();target.envio_revision=w.crypto.randomUUID();data={invitacion:target.invitacion,cliente:target.cliente,estado:'preparada',preparacion:target.preparacion,revision:target.envio_revision,bloqueada:false};
    }else{
     assert.equal(p.p_datos.preparacion,target.preparacion);target.envio='confirmado';target.envio_estado='confirmada';target.envio_confirmacion='manual_publico';target.envio_revision=w.crypto.randomUUID();data={estado:'confirmada',revision:target.envio_revision,bloqueada:true};
    }
   }else {const visible=fixture.publicGroup||grupo;for(const t of visible.entradas){t.envio_revision??=w.crypto.randomUUID();if(t.envio==='pendiente'){t.envio_estado='disponible';t.envio_confirmacion=null;}}data={...visible,entradas:visible.entradas.map(({invitacion,...t})=>({...t}))};}
  }else if(n==='mgk_validar_auto'){
   if(fixture.lecturas){
    fixture.acciones.push(p.p_accion);
    return {data:fixture.lecturas.shift(),error:null};
   }
   if(errorPuerta)return {data:null,error:{message:'Conexión de prueba interrumpida'}};
   if(estadoPuerta==='VALIDA')accesosPuerta++;
   const accesos=puertaCompleta?30:accesosPuerta;
   data={estado:estadoPuerta,cliente:'Prueba',evento:'Evento aislado',reserva:'Prueba',pendiente:grupo.pendiente,total_reserva:30,accesos_reserva:accesos,faltan_reserva:30-accesos};
  }else data=n==='mgk_rol'?role:n==='mgk_eventos_puerta'?[{id:E,nombre:'Evento aislado',fecha:'2026-12-12T19:00:00Z'}]:n==='mgk_v15_aforo'?{aforo:50,emitidas:2,accesos:0}:n==='mgk_puerta_reservas'?(fixture.door||[{id:G,evento_id:E,reserva:'Prueba',evento:'Evento aislado',total:30,accesos:puertaCompleta?30:accesosPuerta,pendiente:grupo.pendiente}]):n==='mgk_v15_ticket'?{...entrada,codigo:I,evento:grupo.evento}:null;
  return {data,error:null};
 }} )};
 const sales=fixture.from?fs.readFileSync(root+'/ventas.js','utf8'):'';
 w.eval(inline+'\n'+locales+'\n'+negocios+'\n'+js+'\n'+mobile+'\n'+compact+'\n'+sales);
 return dom;
}
(async()=>{
 for(const puesto of ['puerta','ropero']){
  const exitFixture={};const app=setup('?configurar=personal&puesto='+puesto,'portero',undefined,exitFixture);await delay();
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
  assert.equal(exitFixture.signInCalls?.length||0,0,'Configured private exit uses the per-venue server check, not the generated device account password');
  app.window.close();
 }
 const legacyExit={privateExitConfigured:false};
 const legacyStaff=setup('?configurar=personal&puesto=puerta','portero',undefined,legacyExit);await delay();
 const legacyDoc=legacyStaff.window.document;
 legacyDoc.querySelector('#salir').click();
 legacyDoc.querySelector('#claveSalida').value='incorrecta';
 legacyDoc.querySelector('#formSalida').dispatchEvent(new legacyStaff.window.Event('submit',{cancelable:true}));await delay();
 assert.equal(legacyDoc.querySelector('#menu').hidden,false);
 assert.match(legacyDoc.querySelector('#estadoSalida').textContent,/móvil del jefe/);
 legacyDoc.querySelector('#claveSalida').value='clave-privada';
 legacyDoc.querySelector('#formSalida').dispatchEvent(new legacyStaff.window.Event('submit',{cancelable:true}));await delay();
 assert.equal(legacyDoc.querySelector('#menu').hidden,true);
 assert.deepEqual(legacyExit.signInCalls,['incorrecta','clave-privada']);
 legacyStaff.window.close();
 console.log('OK: private per-venue exit password and legacy account fallback');
 const d=setup();const w=d.window,doc=w.document;await delay();
 assert.equal(doc.querySelector('#menu').hidden,false);
 assert.equal(doc.querySelector('#accesoJefeMGK'),null);
 assert.equal(doc.querySelector('#prepararEquipoMGK').hidden,false);
 doc.querySelector('#abrirConfiguracionMGK').click();await delay();
 doc.querySelector('#equipoTab_instalar').click();
 doc.querySelector('#compartirEquipoMGK').click();
 assert.equal(doc.querySelector('#enlaceEquipoMGK').value,'https://example.test/?configurar=personal');
 assert.equal(doc.querySelector('#enlaceEquipoMGK').hidden,false);

 doc.querySelector('#cerrarConfiguracionMGK').click();await delay();
 doc.querySelector('#modoPuerta').click();
 doc.querySelector('#abrirConfiguracionMGK').click();await delay();
 doc.querySelector('#configTab_eventos').click();
 assert.equal(doc.querySelector('#eventos').closest('[role="tabpanel"]').hidden,false);
 let retiroConfirmado=false;w.confirm=()=>{retiroConfirmado=true;return false;};
 await doc.querySelector('#retirarEvento').onclick();
 assert.equal(retiroConfirmado,true,'Retirar llega a confirmación aunque Atrás del asistente esté deshabilitado');
 w.confirm=()=>true;
 doc.querySelector('#cerrarConfiguracionMGK').click();await delay();
 doc.querySelector('#modoEmitir').click();await delay();
 assert.match(doc.querySelector('#v15Reservas').textContent,/PENDIENTE/);
 doc.querySelector('#v15Reservas [data-action="abrir-reserva"]').click();
 doc.querySelector('#v15Reservas [data-tab="cobrar"]').click();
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
 assert.equal(puertaVista.dataset.state,'error');assert.match(puertaVista.textContent,/ACCESO SIN CONFIRMAR/);
 assert.doesNotMatch(puertaVista.textContent,/ACCESO AUTORIZADO/);
 assert.equal(puertaVista.querySelector('.mgk-contador-puerta'),null);assert.equal(accesosPuerta,1);
 errorPuerta=false;estadoPuerta='VALIDA';
 console.log('OK: puerta autoriza con saldo pendiente, muestra conteo y rechaza duplicados, eventos inactivos y errores');
 puertaCompleta=true;await w.cargarAforoV15();
 assert.match(doc.querySelector('#puertaReservasMGK').textContent,/COMPLETA/);
 await doc.querySelector('#puertaReservasMGK .mgk-compact-retirar').onclick();
 assert.equal(doc.querySelector('#puertaReservasMGK article'),null);
 await doc.querySelector('#puertaReservasMGK .mgk-compact-restaurar').onclick();
 assert.match(doc.querySelector('#puertaReservasMGK').textContent,/30 \/ 30/);
 puertaCompleta=false;
 doc.querySelector('#modoRopero').click();await delay();
 assert.equal(doc.querySelector('#ropVaciarAdmin').hidden,false);
 doc.querySelector('#ropTabPerchas').click();
 doc.querySelector('#ropVaciarAdmin summary').click();
 w.prompt=()=>null;doc.querySelector('#ropVaciarBoton').click();await delay();
 assert.equal(vaciados,0);
 w.prompt=()=>'VACIAR';doc.querySelector('#ropVaciarBoton').click();await delay();
 assert.equal(vaciados,1);
 assert.match(doc.querySelector('#ropVaciarEstado').textContent,/2 registros archivados/);

 d.window.close();
 // Simular el lector en el móvil del portero sin registrar consumos.
 {
  const pagada={estado:'VALIDA',evento:'Evento Prueba',reserva:'Prueba',cliente:'Persona',pendiente:0,pago_confirmado:true};
  const fixture={acciones:[],lecturas:[
   {...pagada,tipo_consumo:'copas',numero_paquete:12,restantes:2},
   {...pagada,tipo_consumo:'copas',restantes:2,estado:'DUPLICADA'},
   {...pagada,tipo_consumo:'bebidas',restantes:3},
   {...pagada,tipo_consumo:'copas',restantes:1,pendiente:25,pago_confirmado:false},
   {...pagada,tipo_consumo:'copas',restantes:1,pago_confirmado:false},
   {...pagada,tipo_consumo:'copas',restantes:1,pendiente:null},
   {...pagada,tipo_consumo:'bebidas',restantes:0},
   {...pagada,tipo_consumo:null,restantes:1,numero_venta_v251:8},
   {...pagada,tipo_consumo:'copas',restantes:null},
   {...pagada,tipo_consumo:'copas',restantes:1},
   {...pagada,tipo_consumo:'copas',restantes:1,estado:'ANULADA'}
  ]};
  const puerta=setup('?configurar=personal&puesto=puerta','portero',undefined,fixture);await delay();
  const w=puerta.window,d=w.document,box=d.querySelector('#v15Puerta');
  const siguiente=async()=>{
   await d.querySelector('#camara').onclick();
   assert.equal(box.querySelector('.mgk-vales-puerta'),null);
   await w.scanTest(I);
   return box.querySelector('.mgk-vales-oferta')?.textContent;
  };
  assert.equal(await siguiente(),'2 COPAS');assert.match(box.textContent,/Entrada 012/);
  assert.equal(await siguiente(),undefined);assert.equal(box.querySelector('.mgk-vales-puerta'),null);
  assert.match(box.textContent,/QR YA UTILIZADO/);
  assert.equal(await siguiente(),'3 BEBIDAS');assert.match(box.textContent,/Cerveza · Tinto de verano · Refresco/);
  for(let i=0;i<3;i++){
   assert.equal(await siguiente(),undefined);
   assert.match(box.textContent,/DEJAR PASAR/);assert.match(box.textContent,/NO ENTREGAR VALES/);
  }
  assert.equal(await siguiente(),undefined);assert.match(box.textContent,/SIN CONSUMICIONES/);
  assert.equal(await siguiente(),'1 CONSUMICIÓN');assert.match(box.textContent,/Entrada 008/);
  assert.equal(await siguiente(),undefined);assert.match(box.textContent,/Cantidad sin confirmar/);
  assert.equal(await siguiente(),'1 COPA');assert.equal(await siguiente(),undefined);
  assert.match(box.textContent,/ENTRADA ANULADA/);assert.equal(box.querySelector('.mgk-vales-puerta'),null);
  assert.deepEqual(fixture.acciones,Array(11).fill('entrada'));assert.equal(fixture.lecturas.length,0);
  puerta.window.close();
  console.log('OK: Puerta muestra la cantidad disponible y la oferta de cada QR, sin canjear bebidas ni repetir entregas');
 }
 const igAdmin=setup();await delay();
 igAdmin.window.document.querySelector('#v15Reservas [data-action="abrir-reserva"]').click();
 let igTexto='';
 Object.defineProperty(igAdmin.window.navigator,'clipboard',{value:{writeText:async t=>{igTexto=t;}}});
 const igReserva=[...igAdmin.window.document.querySelectorAll('#v15Reservas button')].find(x=>/Enviar la entrada por Instagram/.test(x.textContent));
 assert.ok(igReserva);await igReserva.onclick();
 assert.ok(igTexto.includes('#grupo='+G));assert.ok(igAdmin.window.document.querySelector('#v15Reservas a[href="https://www.instagram.com/direct/inbox/"]'));
 igAdmin.window.close();
 const d2=setup('#grupo='+G);await delay();
 const p=d2.window.document.querySelector('main.panel');
 assert.match(p.textContent,/1 entrada · 0 envíos confirmados/);
 assert.equal(p.querySelector('input[type=tel]'),null);
 assert.equal(p.querySelector('input[placeholder="Nombre del invitado"]'),null);
 const preparar=[...p.querySelectorAll('button')].find(x=>x.textContent==='Preparar envío');
 assert.ok(preparar);assert.equal(p.querySelector('a[href*="#entrada="]'),null);
 await preparar.onclick();
 assert.match(p.textContent,/0 envíos confirmados/);assert.equal(entrada.envio,'preparado');
 let compartido=null;
 d2.window.navigator.share=async x=>{compartido=x;};
 await [...p.querySelectorAll('button')].find(x=>x.textContent==='Compartir').onclick();
 assert.ok(compartido.url.endsWith('#entrada='+T));
 assert.equal(entrada.envio,'preparado');await p.querySelector('[data-action=confirmar-envio]').onclick();assert.match(p.textContent,/Confirmación manual/);
 assert.ok(![...p.querySelectorAll('button')].some(x=>/Compartir|Preparar envío|Enviar por WhatsApp/.test(x.textContent)));
 const otroMovil=setup('#grupo='+G);await delay();
 assert.match(otroMovil.window.document.querySelector('main.panel').textContent,/Confirmación manual/);
 assert.ok(![...otroMovil.window.document.querySelectorAll('main.panel button')].some(x=>/Preparar envío|Compartir/.test(x.textContent)));
 otroMovil.window.close();
 d2.window.close();
 entrada.envio='pendiente'; // escenario independiente, API simulada
 const igCliente=setup('#grupo='+G);await delay();const igPanel=igCliente.window.document.querySelector('main.panel');
 let igIndividual='';
 Object.defineProperty(igCliente.window.navigator,'clipboard',{value:{writeText:async t=>{igIndividual=t;}}});
 await [...igPanel.querySelectorAll('button')].find(x=>x.textContent==='Preparar envío').onclick();
 await [...igPanel.querySelectorAll('button')].find(x=>x.textContent==='Instagram').onclick();
 assert.ok(igIndividual.includes('#entrada='+T));assert.ok(!igIndividual.includes('#grupo='));
 assert.ok(igPanel.querySelector('a[href="https://www.instagram.com/direct/inbox/"]'));
 assert.equal(entrada.envio,'preparado');await igPanel.querySelector('[data-action=confirmar-envio]').onclick();
 assert.ok(![...igPanel.querySelectorAll('button')].some(x=>/Preparar envío|Enviar por Instagram|Enviar por WhatsApp|Compartir/.test(x.textContent)));
 const igOtro=setup('#grupo='+G);await delay();assert.match(igOtro.window.document.querySelector('main.panel').textContent,/Confirmación manual/);
 igOtro.window.close();igCliente.window.close();
 console.log('OK: Instagram reserva completa, enlace individual y bloqueo de reenvío');

 const d3=setup('#entrada='+T);await delay();
 assert.match(d3.window.document.querySelector('main.panel').textContent,/ACCESO PERMITIDO/);
 assert.doesNotMatch(d3.window.document.querySelector('main.panel').textContent,/pago|pagado|pendiente|pagada/i);
 assert.ok(d3.window.document.querySelector('a.mgk-guardar-entrada[download]'));
 assert.doesNotMatch(inline.match(/function dibujarEntrada[^\n]+/)[0],/PAGO COMPLETO|VALES PENDIENTES|t\.pagada/);
 const legacyUrl=d3.window.enlaceEntradas([{t:{...entrada,codigo:I},evento:grupo.evento,tipo:'2 consumiciones'}]);
 const legacyTicket=JSON.parse(decodeURIComponent(legacyUrl.split('#entradas=')[1]))[0];
 assert.equal(legacyTicket.codigo,I);
 assert.ok(!('precio' in legacyTicket));
 assert.ok(!('pagada' in legacyTicket));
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
 sd.querySelector('#ropTabRecoger').click();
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
 assert.equal(form.hidden,true);
 dd.querySelector('#crearReservaCompacta').click();
 assert.equal(form.dataset.paso,'1');assert.equal(form.hidden,false);
 assert.notEqual(directo.window.getComputedStyle(form).display,'none');
 assert.equal(dd.querySelector('#mezclaReserva').hidden,false);
 form.elements.nombre.value='';dd.querySelector('#reservaSiguiente').click();await delay();
 assert.match(dd.querySelector('#estadoGeneracion').textContent,/nombre/);
 assert.equal(form.dataset.paso,'1');
 form.elements.nombre.value='Eva';form.elements.fecha.value='2099-12-12';form.elements.personas.value='30';form.elements.paquete.value='mixto';form.elements.mixto.value='10';
 form.dispatchEvent(new directo.window.Event('input',{bubbles:true}));
 dd.querySelector('#reservaSiguiente').click();await delay();
 assert.equal(form.dataset.paso,'2');
 dd.querySelector('#reservaAnterior').click();await delay();
 assert.equal(form.dataset.paso,'1');assert.equal(dd.querySelector('#reservaAnterior').disabled,true);
 dd.querySelector('#reservaSiguiente').click();await delay();
 assert.equal(form.dataset.paso,'2');
 assert.match(dd.querySelector('#totalGrupo').textContent,/30 entradas/);
 assert.equal(form.elements.bebidasVisibles.value,'20');
 form.elements.bebidasVisibles.value='12';form.elements.bebidasVisibles.dispatchEvent(new directo.window.Event('input',{bubbles:true}));
 assert.equal(form.elements.mixto.value,'18');
 form.elements.mixto.value='10';form.elements.mixto.dispatchEvent(new directo.window.Event('input',{bubbles:true}));
 assert.equal(form.elements.bebidasVisibles.value,'20');
 form.dispatchEvent(new directo.window.Event('submit',{cancelable:true}));await delay();
 assert.equal(form.dataset.paso,'3');assert.equal(ultimaReserva,null);
 assert.equal(form.elements.iva_tipo.required,false);
 assert.equal(form.elements.iva_tipo.value,'');
 assert.equal(form.elements.iva_tipo.selectedOptions[0].textContent,'Sin añadir IVA');
 assert.match(dd.querySelector('#totalGrupo').textContent,/Total: 600,00/);
 form.elements.iva_tipo.value='10';form.elements.iva_tipo.dispatchEvent(new directo.window.Event('change',{bubbles:true}));
 assert.match(dd.querySelector('#totalGrupo').textContent,/IVA \(10 %\): 60,00.*TOTAL CON IVA: 660,00/s);
 form.elements.iva_tipo.value='';form.elements.iva_tipo.dispatchEvent(new directo.window.Event('change',{bubbles:true}));
 assert.match(dd.querySelector('#totalGrupo').textContent,/Total: 600,00/);
 assert.doesNotMatch(dd.querySelector('#totalGrupo').textContent,/IVA/);
 form.elements.iva_tipo.value='21';form.elements.iva_tipo.dispatchEvent(new directo.window.Event('change',{bubbles:true}));
 assert.match(dd.querySelector('#totalGrupo').textContent,/IVA \(21 %\): 126,00.*TOTAL CON IVA: 726,00/s);
 form.elements.anticipo.value='99999';form.dispatchEvent(new directo.window.Event('submit',{cancelable:true}));await delay();
 assert.match(dd.querySelector('#estadoGeneracion').textContent,/superar el total/);assert.equal(ultimaReserva,null);
 form.elements.anticipo.value='0';
 directo.window.confirm=()=>{throw Error('No debe abrir una confirmación al generar');};
 form.dispatchEvent(new directo.window.Event('submit',{cancelable:true}));await delay();
 assert.equal(ultimaReserva.iva_tipo,21);assert.equal(ultimaReserva.nombre,'Eva');assert.equal(ultimaReserva.fecha,'2099-12-12');assert.equal(ultimaReserva.copas,10);assert.equal(ultimaReserva.bebidas,20);assert.equal(ultimaReserva.ropero,false);assert.equal(ultimaReserva.num_copas,3);assert.equal(ultimaReserva.num_bebidas,2);
 assert.match(dd.querySelector('#resultado').textContent,/30 QR guardados/);
 assert.match(dd.querySelector('#estadoGeneracion').textContent,/30 QR guardados/);
 assert.equal(form.elements.iva_tipo.value,'','La siguiente reserva empieza sin añadir IVA');
 assert.equal(dd.querySelector('#reservaResultado').hidden,false);
 assert.ok([...dd.querySelectorAll('#reservaResultado a')].some(a=>/Enviar las 30 entradas/.test(a.textContent)));
 assert.ok([...dd.querySelectorAll('#reservaResultado button')].some(b=>b.textContent==='Imprimir tickets (sin QR)'));
 assert.ok([...dd.querySelectorAll('#reservaResultado button')].some(b=>b.textContent==='Guardar tickets en PDF'));
 const creado=dd.querySelector('#reservaResultado [data-panel="imprimir"]');
 assert.equal(creado.querySelector('select[name=contenidoImpresion]').value,'completo');
 assert.match(creado.textContent,/30 para clientes \+ 30 para el personal/);
 directo.window.close();
 const grupoDirecto=setup('#grupo='+G);await delay();
 const gd=grupoDirecto.window.document.querySelector('main.panel');
 assert.match(gd.textContent,/Confirmación manual/);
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
 vd.querySelector('#v15Reservas [data-action="abrir-reserva"]').click();
 vd.querySelector('#v15Reservas [data-tab="imprimir"]').click();
 const imprimir=[...vd.querySelectorAll('#v15Reservas button')].find(b=>b.textContent==='Imprimir tickets (sin QR)');
 assert.ok(imprimir);
 let impreso=0;
 adminVales.window.URL.createObjectURL=()=>{impreso=vd.querySelectorAll('#impresion .cupon').length;assert.equal(vd.querySelectorAll('#impresion canvas,#impresion img').length,0);return 'blob:demo';};adminVales.window.URL.revokeObjectURL=()=>{};adminVales.window.HTMLAnchorElement.prototype.click=()=>{};
 await imprimir.onclick();
 assert.equal(impreso,2);
 assert.deepEqual(Array.from(vd.querySelectorAll('#impresion .ropa .destino'),e=>e.textContent),['CLIENTE','PERSONAL']);
 assert.deepEqual(Array.from(vd.querySelectorAll('#impresion .ropa .numero'),e=>e.textContent),['001','001']);
 const ejemplo=adminVales.window.valesV16([{t:{id:I,cliente:'Eva 001',consumiciones:3},evento:grupo.evento},{t:{id:T,cliente:'Eva 002',consumiciones:2},evento:grupo.evento}]);
 assert.equal(ejemplo.length,2);assert.equal(ejemplo[0].n,3);assert.equal(ejemplo[1].n,2);assert.equal(ejemplo.filter(x=>x.copa).length,1);
 const pdfClaro=adminVales.window.pdfValesV16(Array.from({length:30},(_,i)=>ejemplo[i%2]));
 assert.match(pdfClaro,/\/Type \/Pages \/Count 5 /);assert.ok(pdfClaro.includes('1 COPA'));assert.ok(pdfClaro.includes('1 CONSUMICI'));assert.ok(pdfClaro.includes('EVENTO:'));assert.ok(pdfClaro.includes('ENTRADA 001/002'));assert.ok(pdfClaro.includes('3 COPAS'));assert.ok(pdfClaro.includes('2 CONSUMICIONES'));assert.ok(pdfClaro.includes('1 1 1 rg'));assert.ok(!pdfClaro.includes('/Subtype /Image'));
 assert.equal(pdfClaro.split('(PERSONAL)').length-1,30);
 assert.equal(pdfClaro.split('(CLIENTE)').length-1,30);
 assert.ok(!pdfClaro.includes(T)&&!pdfClaro.includes(I));
 assert.equal(pdfClaro.slice(Number(pdfClaro.match(/startxref\n(\d+)/)[1]),Number(pdfClaro.match(/startxref\n(\d+)/)[1])+4),'xref');
 assert.match(vd.querySelector('#impresion').textContent,/TINTO DE VERANO/);
 assert.ok([...vd.querySelectorAll('#v15Reservas button')].some(b=>b.textContent==='Guardar tickets en PDF'));
 const eliminar=[...vd.querySelectorAll('#v15Reservas button')].find(b=>b.textContent==='Eliminar reserva');
 assert.ok(eliminar);
 vd.querySelector('#v15Reservas [data-tab="mas"]').click();
 adminVales.window.confirm=()=>false;await eliminar.onclick();assert.equal(canceladaTest,false);
 adminVales.window.confirm=()=>true;await eliminar.onclick();assert.equal(canceladaTest,true);
 assert.match(vd.querySelector('#v15Reservas').textContent,/Aún no hay reservas/);
 adminVales.window.close();
 console.log('OK: vales sin QR solo administración y eliminar reserva con confirmación');

 // Lists stay on the selected page during server refreshes; detail actions remain
 // reachable without rendering every reservation's controls at once.
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const many={groups:Array.from({length:7},(_,i)=>({...grupo,id:uid(i+1),nombre:'Reserva '+(i+1),entradas:[{...entrada,id:uid(100+i)}]}))};
 const pages=setup('','admin',null,many);await delay();const pg=pages.window.document;
 assert.equal(pg.querySelectorAll('.mgk-compact-reserva-resumen').length,3);
 assert.match(pg.querySelector('#v15Reservas').textContent,/Reserva 1/);
 await pg.querySelector('[data-lista="reservas"] [data-direction="next"]').onclick();
 assert.match(pg.querySelector('#v15Reservas').textContent,/Reserva 4/);
 assert.doesNotMatch(pg.querySelector('#v15Reservas').textContent,/Reserva 1/);
 await pages.window.cargarGruposV15();assert.match(pg.querySelector('#v15Reservas').textContent,/Reserva 4/);
 pg.querySelector('[data-action="abrir-reserva"]').click();
 assert.equal(pg.querySelector('[data-panel="enviar"]').hidden,false);
 pg.querySelector('[data-tab="imprimir"]').click();
 assert.equal(pg.querySelector('[data-panel="enviar"]').hidden,true);
 assert.equal(pg.querySelector('[data-panel="imprimir"]').hidden,false);
 await pages.window.cargarGruposV15();assert.equal(pg.querySelector('[data-panel="imprimir"]').hidden,false);
 pg.querySelector('[data-action="volver-reservas"]').click();
 assert.match(pg.querySelector('#v15Reservas').textContent,/Reserva 4/);
 many.groups.splice(2);await pages.window.cargarGruposV15();
 assert.equal(pg.querySelectorAll('.mgk-compact-reserva-resumen').length,2);
 assert.match(pg.querySelector('#v15Reservas').textContent,/Reserva 1/);
 pages.window.close();
 const doorData={door:Array.from({length:7},(_,i)=>({id:uid(300+i),evento_id:E,reserva:'Puerta '+(i+1),evento:'Puerta '+(i+1),total:25,accesos:i,pendiente:25}))};
 const doorPages=setup('?configurar=personal&puesto=puerta','portero',null,doorData);await delay();const dp=doorPages.window.document;
 assert.equal(dp.querySelectorAll('.mgk-reserva-puerta').length,3);
 await dp.querySelector('[data-lista="puerta"] [data-direction="next"]').onclick();
 assert.match(dp.querySelector('#puertaReservasMGK').textContent,/Puerta 4/);
 await doorPages.window.cargarAforoV15();assert.match(dp.querySelector('#puertaReservasMGK').textContent,/Puerta 4/);
 doorPages.window.close();
 console.log('OK: reservas y puerta paginadas, detalle por pestañas y refresco sin perder la página');

 const hangers={ropa:[1,21,200].map(n=>({percha:n,codigo:uid(500+n),tipo:'Abrigo',creada:'2099-12-12T19:00:00Z',entregada:false}))};
 const coatPages=setup('?configurar=personal&puesto=ropero','portero',null,hangers);await delay();const cp=coatPages.window.document;
 cp.querySelector('#ropTabGuardar').dispatchEvent(new coatPages.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
 assert.equal(cp.querySelector('#ropPanelRecoger').hidden,false,'Una flecha avanza una única pestaña');
 assert.equal(cp.querySelector('#ropPanelPerchas').hidden,true);
 cp.querySelector('#ropTabPerchas').click();
 assert.equal(cp.querySelectorAll('[data-percha]').length,20);
 assert.equal(cp.querySelector('#ropPaginaAnterior').disabled,true);
 cp.querySelector('[data-percha="1"]').click();
 await cp.querySelector('#ropPaginaSiguiente').onclick();
 assert.equal(cp.querySelector('[data-percha="1"]'),null);
 cp.querySelector('[data-percha="21"]').click();await coatPages.window.listaRoperoReal();
 assert.equal(cp.querySelector('[data-percha="21"]').getAttribute('aria-pressed'),'true');
 assert.match(cp.querySelector('#ropLiberarSeleccionadas').textContent,/\(2\)/);
 await cp.querySelector('#ropPaginaAnterior').onclick();
 assert.equal(cp.querySelector('[data-percha="1"]').getAttribute('aria-pressed'),'true');
 coatPages.window.confirm=()=>false;await cp.querySelector('#ropLiberarSeleccionadas').onclick();
 assert.equal(hangers.liberaciones,undefined);
 coatPages.window.confirm=()=>true;await cp.querySelector('#ropLiberarSeleccionadas').onclick();
 assert.deepEqual(Array.from(hangers.liberaciones[0],t=>t.percha),[1,21]);
 assert.equal(cp.querySelector('#ropLiberarSeleccionadas').disabled,true);
 assert.match(cp.querySelector('#ropResumenCompacto').textContent,/1 ocupadas.*199 libres/);
 for(let i=0;i<9;i++)await cp.querySelector('#ropPaginaSiguiente').onclick();
 assert.equal(cp.querySelectorAll('[data-percha]').length,20);
 assert.ok(cp.querySelector('[data-percha="200"]'));
 assert.equal(cp.querySelector('#ropPaginaSiguiente').disabled,true);
 coatPages.window.close();
 console.log('OK: 200 perchas accesibles por páginas de 20 y selección múltiple conservada al refrescar');

 const rangeGroup={...grupo,id:uid(800),nombre:'Impresión por rango',entradas:[2,3,1,2,3].map((n,i)=>({...entrada,id:uid(810+i),cliente:'Persona '+(i+1),consumiciones:n,tipo_consumo:i%2?'bebidas':'copas'}))};
 const ranges=setup('','admin',null,{groups:[rangeGroup]});await delay();const rd=ranges.window.document;
 rd.querySelector('[data-action="abrir-reserva"]').click();rd.querySelector('[data-tab="imprimir"]').click();
 const inputs=rd.querySelectorAll('[data-panel="imprimir"] input');
 inputs[0].value='2';inputs[0].dispatchEvent(new ranges.window.Event('input'));inputs[1].value='2';
 let rangeCoupons=0;
 ranges.window.URL.createObjectURL=()=>{rangeCoupons=rd.querySelectorAll('#impresion .cupon').length;return 'blob:fixture';};ranges.window.URL.revokeObjectURL=()=>{};ranges.window.HTMLAnchorElement.prototype.click=()=>{};
 await [...rd.querySelectorAll('[data-panel="imprimir"] button')].find(b=>b.textContent==='Imprimir tickets (sin QR)').onclick();
 assert.equal(rangeCoupons,4); // Personas 2 y 3: tres bebidas y una copa.
 assert.equal(rd.querySelectorAll('#impresion canvas,#impresion img').length,0);
 const refs=()=>Array.from(rd.querySelectorAll('#impresion .ropa .ref'),n=>n.textContent);
 const pares=refs();
 assert.deepEqual(Array.from(rd.querySelectorAll('#impresion .ropa .numero'),n=>n.textContent),['002','002','003','003']);
 assert.ok(pares[0]===pares[1]&&pares[2]===pares[3]&&pares[0]!==pares[2]);
 const contenido=rd.querySelector('[data-panel="imprimir"] select[name=contenidoImpresion]');
 const pdfBtn=[...rd.querySelectorAll('[data-panel="imprimir"] button')].find(b=>b.textContent==='Guardar tickets en PDF');
 contenido.value='ropero';contenido.onchange();await pdfBtn.onclick();
 assert.equal(rangeCoupons,0);assert.deepEqual(refs(),pares);
 contenido.value='consumos';contenido.onchange();await pdfBtn.onclick();
 assert.equal(rangeCoupons,4);assert.deepEqual(refs(),[]);
 ranges.window.close();

 // A cancellation leaves a gap in stable ticket numbers. Never print the
 // cancelled coupon or label a later ticket as an impossible "039/038".
 const cancelGroup={...grupo,id:uid(850),nombre:'Impresión con anulación',entradas:Array.from({length:39},(_,i)=>({...entrada,id:uid(8500+i),numero_paquete:i+1,cliente:'Invitado '+(i+1),consumiciones:2,anulada:i===20}))};
 const cancelPrint=setup('','admin',null,{groups:[cancelGroup]});await delay();const cd=cancelPrint.window.document;
 const printable=cancelPrint.window.consumosParaImprimirMGK(cancelGroup),strips=cancelPrint.window.valesV16(printable);
 assert.equal(strips.length,38);assert.equal(strips.at(-1).persona,39);assert.equal(strips.at(-1).total,38);assert.equal(strips.at(-1).ocultarTotal,true);
 const cancelledPDF=cancelPrint.window.pdfValesV16(strips);assert.ok(cancelledPDF.includes('ENTRADA 039)'));assert.ok(!cancelledPDF.includes('ENTRADA 021'));assert.ok(!cancelledPDF.includes('ENTRADA 039/'));
 const soloRopero=cancelPrint.window.pdfValesV16(cancelPrint.window.valesV16(printable,'ropero'));
 assert.ok(soloRopero.includes('/Count 4 ')&&!soloRopero.includes('(021)')&&!soloRopero.includes('1 COPA'));
 assert.equal(soloRopero.split('(039)').length-1,2);
 assert.equal(soloRopero.split('(PERSONAL)').length-1,38);
 assert.equal(soloRopero.split('(CLIENTE)').length-1,38);
 cancelPrint.window.URL.createObjectURL=()=> 'blob:cancelled';cancelPrint.window.URL.revokeObjectURL=()=>{};cancelPrint.window.HTMLAnchorElement.prototype.click=()=>{};
 cancelPrint.window.imprimirConsumosV15(cancelGroup,'pdf',38,2);
 assert.deepEqual(Array.from(cd.querySelectorAll('#impresion .cab .nota'),x=>x.textContent),['Entrada 038','Entrada 039']);
 assert.equal(cd.querySelectorAll('#impresion .cupon').length,4);cancelPrint.window.close();
 console.log('OK: anular conserva números, excluye vales anulados y evita denominadores incorrectos');

 // Venta mixta, con y sin ropero. No se toca la base de datos.
 const sesion={id:E,nombre:'Venta · Prueba',fecha:'2099-12-12T19:00:00Z',activo:true,precio:12,aforo:300};
 const ventas=[1,2,3,4,5,6].map(n=>({id:uid(9010+n),evento_id:E,codigo:uid(9100+n),numero_venta_v251:n,
  precio:12,consumiciones:1,pagada:n!==6,utilizada:n===4,anulada:n===3,ropero:n!==2}));
 const from=tabla=>({select(){return this;},eq(){return this;},order(){return this;},range(){return {data:tabla==='eventos'?[sesion]:ventas};}});
 const sale=setup('','admin',null,{groups:[],from});await delay();
 const sw=sale.window,sdSale=sw.document;
 const descargas=[];sw.Blob=Blob;sw.URL.createObjectURL=blob=>{descargas.push(blob);return 'blob:sale';};
 sw.URL.revokeObjectURL=()=>{};sw.HTMLAnchorElement.prototype.click=()=>{};
 sdSale.querySelector('#modoVentas249').click();await delay();
 const rangoVenta=sdSale.querySelector('#ventas249 div.venta-print-range form');
 const imprimirVenta=async()=>{const prev=descargas.length;rangoVenta.requestSubmit();assert.equal(descargas.length,prev+1);return descargas.at(-1).text();};
 const pdfVenta=await imprimirVenta();
 assert.equal(pdfVenta.split('(QR: un solo acceso)').length-1,3);
 assert.equal(pdfVenta.split('(CLIENTE)').length-1,2);assert.equal(pdfVenta.split('(PERSONAL)').length-1,2);
 const codigosRopero=pdf=>pdf.match(/V-[A-F0-9]{8}/g);
 assert.deepEqual(codigosRopero(pdfVenta),['V-00009011','V-00009011','V-00009015','V-00009015']);
 rangoVenta.querySelector('input[type=checkbox]').checked=true;
 const talonesVenta=await imprimirVenta();
 assert.deepEqual(codigosRopero(talonesVenta),codigosRopero(pdfVenta));
 assert.ok(!talonesVenta.includes('QR:')&&!talonesVenta.includes('PAGADA')&&!talonesVenta.includes(ventas[0].codigo));
 sdSale.querySelector('.venta-registro .venta-registro-acciones button').click();
 const emitirSeleccionada=[...sdSale.querySelectorAll('.venta-ticket button')].find(b=>b.textContent==='Imprimir entrada seleccionada');
 emitirSeleccionada.click();
 const pdfIndividualVenta=await descargas.at(-1).text();
 assert.deepEqual(codigosRopero(pdfIndividualVenta),['V-00009015','V-00009015']);assert.equal(pdfIndividualVenta.split('(QR: un solo acceso)').length-1,1);
 sale.window.close();
 console.log('OK: dos copias por persona, números y referencias estables, rangos, ventas mixtas y reimpresión sin QR');

 const cancelPublic={publicGroup:{...grupo,entradas:[1,2,3].map(n=>({...entrada,id:uid(8800+n),numero_paquete:n,cliente:'Invitado '+n,responsable:n===1,anulada:n===2,envio:n===2?'confirmado':'pendiente',envio_confirmacion:n===2?'manual_publico':null,utilizada:false}))}};
 const cancelledPackage=setup('#grupo='+G,'admin',null,cancelPublic);await delay();const cpd=cancelledPackage.window.document.querySelector('main.panel');
 assert.match(cpd.querySelector('.mgk-compact-reparto-resumen').textContent,/2 entradas · 0 envíos confirmados/);
 assert.match(cpd.textContent,/1 entrada de invitado/);assert.match(cpd.textContent,/Entrada 002.*Entrada anulada/);assert.match(cpd.textContent,/Entrada 003/);cancelledPackage.window.close();

 const publicFixture={publicGroup:{...grupo,entradas:Array.from({length:5},(_,i)=>({...entrada,id:uid(900+i),invitacion:uid(1000+i),cliente:'Invitado '+(i+1),envio:'pendiente',utilizada:false}))}};
 const shares=setup('#grupo='+G,'admin',null,publicFixture);await delay();const sh=shares.window.document.querySelector('main.panel');
 assert.equal(sh.querySelectorAll('.mgk-compact-entrada').length,3);
 let pageShare='';Object.defineProperty(shares.window.navigator,'clipboard',{value:{writeText:async t=>{pageShare=t;}}});
 await [...sh.querySelectorAll('button')].find(b=>b.textContent==='Preparar envío').onclick();
 await [...sh.querySelectorAll('button')].find(b=>b.textContent==='Instagram').onclick();
 assert.ok(pageShare.includes('#entrada='+uid(1000)));
 assert.equal(publicFixture.publicGroup.entradas[0].envio,'preparado');await sh.querySelector('[data-action=confirmar-envio]').onclick();
 await sh.querySelector('[data-lista="entradas"] [data-direction="next"]').onclick();
 assert.equal(sh.querySelectorAll('.mgk-compact-entrada').length,2);
 await sh.querySelector('[data-lista="entradas"] [data-direction="prev"]').onclick();
 const alreadyShared=sh.querySelector('.mgk-compact-entrada');
 assert.equal(alreadyShared.querySelector('button'),null);
 assert.match(alreadyShared.textContent,/Confirmación manual/);
 assert.equal(publicFixture.publicGroup.entradas[0].envio,'confirmado');
 shares.window.close();
 console.log('OK: rango de impresión conserva cantidades y el reparto único sigue bloqueado al paginar');

 const responsableFixture={publicGroup:{...grupo,entradas:Array.from({length:30},(_,i)=>({...entrada,id:uid(3000+i),invitacion:uid(4000+i),cliente:'Eva '+i,responsable:i===0,envio:'pendiente',utilizada:false}))}};
 const responsablePage=setup('#grupo='+G,'admin',null,responsableFixture);await delay();const rp=responsablePage.window.document.querySelector('main.panel');
 assert.match(rp.textContent,/Tu entrada · RESPONSABLE/);assert.match(rp.textContent,/29 entradas de invitados/);assert.equal(rp.querySelectorAll('.mgk-compact-compartir').length,2);
 assert.ok([...rp.querySelectorAll('button')].some(b=>b.textContent==='Ver mi QR'));
 assert.equal(rp.querySelector('[data-entrada="'+uid(3000)+'"]'),null);
 responsablePage.window.close();
 assert.equal(ultimaReserva.responsable_tipo,'copas');
 console.log('OK: entrada propia separada y 29 invitados repartibles');
 {
  const reserva=setup('','admin',null,{groups:[]});await delay();
  const w=reserva.window,d=w.document,f=d.querySelector('#formGrupo').elements;
  const escribir=(campo,valor)=>{f[campo].value=valor;f[campo].dispatchEvent(new w.Event('input',{bubbles:true}));};
  ultimaReserva=null;
  d.querySelector('#crearReservaCompacta').click();
  escribir('nombre','Grupo de prueba');escribir('fecha','2099-12-12');escribir('personas','19');
  await d.querySelector('#reservaSiguiente').onclick();
  escribir('mixto','0');escribir('num_bebidas','2');
  await d.querySelector('#reservaSiguiente').onclick();
  escribir('pr','27');escribir('anticipo','513.01');
  d.querySelector('#generarReserva').click();await delay();
  assert.equal(ultimaReserva,null);
  assert.match(d.querySelector('#estadoGeneracion').textContent,/superar el total/);
  escribir('anticipo','301.50');
  const resumen=d.querySelector('#totalGrupo').textContent;
  assert.match(resumen,/Total: 513,00.*Recibido: 301,50.*Pendiente: 211,50/s);
  assert.doesNotMatch(resumen,/IVA/);
  d.querySelector('#generarReserva').click();await delay();
  assert.ok(ultimaReserva,'Generar QR sin tocar el selector de IVA');
  assert.equal(Object.hasOwn(ultimaReserva,'iva_tipo'),false);
  assert.equal(ultimaReserva.bebidas,19);assert.equal(ultimaReserva.precio_bebidas,27);
  assert.equal(ultimaReserva.anticipo,301.5);
  assert.match(d.querySelector('#estadoGeneracion').textContent,/19 QR guardados/);
  w.close();
  console.log('OK: IVA opcional, 19 QR con anticipo y saldo sin recargo');
 }
 for(const soloCopas of [false,true]){
  const solo=setup('','admin',null,{groups:[]});await delay();
  const sw=solo.window,sd=sw.document,sf=sd.querySelector('#formGrupo');
  sd.querySelector('#crearReservaCompacta').click();
  sf.elements.nombre.value=soloCopas?'Solo copas':'Solo bebidas';sf.elements.fecha.value='2099-12-12';sf.elements.personas.value='1';
  sf.elements.personas.dispatchEvent(new sw.Event('input',{bubbles:true}));
  await sd.querySelector('#reservaSiguiente').onclick();
  sf.elements.mixto.value=soloCopas?'1':'0';sf.elements.mixto.dispatchEvent(new sw.Event('input',{bubbles:true}));
  const precioActivo=sf.elements[soloCopas?'pc':'pr'],precioInactivo=sf.elements[soloCopas?'pr':'pc'];
  const consumoActivo=sf.elements[soloCopas?'num_copas':'num_bebidas'],consumoInactivo=sf.elements[soloCopas?'num_bebidas':'num_copas'];
  assert.equal(consumoActivo.disabled,false);assert.equal(consumoInactivo.disabled,true);
  assert.equal(consumoInactivo.closest('label').hidden,true);
  consumoActivo.value=soloCopas?'3':'2';
  await sd.querySelector('#reservaSiguiente').onclick();assert.equal(sf.dataset.paso,'3');sf.elements.iva_tipo.value='10';
  assert.equal(precioActivo.disabled,false);assert.equal(precioInactivo.disabled,true);assert.equal(precioInactivo.closest('label').hidden,true);
  precioActivo.value='';precioInactivo.value='';ultimaReserva=null;
  sf.dispatchEvent(new sw.Event('submit',{bubbles:true,cancelable:true}));await delay();
  assert.equal(ultimaReserva,null,'El precio de la categoría seleccionada sigue siendo obligatorio');
  precioActivo.value=soloCopas?'30':'15';precioActivo.dispatchEvent(new sw.Event('input',{bubbles:true}));
  sf.dispatchEvent(new sw.Event('submit',{bubbles:true,cancelable:true}));await delay();
  assert.ok(ultimaReserva,'Una categoría sin personas no impide crear la reserva');
  assert.equal(ultimaReserva.copas,soloCopas?1:0);assert.equal(ultimaReserva.bebidas,soloCopas?0:1);
  assert.equal(ultimaReserva.iva_tipo,10);assert.equal(ultimaReserva.precio_copas,soloCopas?30:0);assert.equal(ultimaReserva.precio_bebidas,soloCopas?0:15);
  assert.equal(ultimaReserva.num_copas,3);assert.equal(ultimaReserva.num_bebidas,2);
  assert.equal(ultimaReserva.responsable_tipo,soloCopas?'copas':'bebidas');
  solo.window.close();
 }
 console.log('OK: crear solo bebidas o solo copas oculta y excluye campos no seleccionados y valida los activos');
 console.log('OK: formulario simple de reserva y QR individuales desde el enlace compartido');
 console.log('OK: instalación, modo personal y flujo ropero (interfaz con API simulada)');
 console.log('OK: interfaz DOM de administración, puerta, reparto y tarjeta QR (API y canvas de prueba)');
})().catch(e=>{console.error(e);process.exit(1)});

