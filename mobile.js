/* MAGGYK · instalación móvil y ropero compartido. */
'use strict';
const empresaMGK='34627136132';
const parametrosMGK=new URLSearchParams(location.search);
const claveEquipoMGK='maggyk_perfil_equipo_v1';
const configurarMGK=!location.hash&&parametrosMGK.get('configurar');
const configurarValidoMGK=configurarMGK==='jefe'||configurarMGK==='personal';
let perfilEquipoMGK=null;
try{
 if(configurarValidoMGK)localStorage.setItem(claveEquipoMGK,configurarMGK);
 perfilEquipoMGK=localStorage.getItem(claveEquipoMGK);
}catch{}
const modoPersonal=(configurarValidoMGK?configurarMGK:perfilEquipoMGK)==='personal'||
 (!configurarValidoMGK&&perfilEquipoMGK!=='jefe'&&parametrosMGK.get('personal')==='1');
const clavePuestoMGK='maggyk_puesto_equipo_v1';
let puestoGuardadoMGK=null;
try{
 if(configurarMGK==='jefe')localStorage.removeItem(clavePuestoMGK);
 if(modoPersonal&&['puerta','ropero'].includes(parametrosMGK.get('puesto')))localStorage.setItem(clavePuestoMGK,parametrosMGK.get('puesto'));
 puestoGuardadoMGK=localStorage.getItem(clavePuestoMGK);
}catch{}
const puestoElegidoMGK=parametrosMGK.get('puesto')||puestoGuardadoMGK;
const puestoMGK=modoPersonal&&!location.hash&&['puerta','ropero'].includes(puestoElegidoMGK)?puestoElegidoMGK:null;
if(puestoMGK){
 const nombre=puestoMGK==='ropero'?'ROPERO':'PUERTA';
 document.getElementById('tituloAcceso').textContent='Configuración privada · '+nombre;
 document.getElementById('versionMGK').textContent=nombre+' · V20.0';
 document.getElementById('salir').textContent='Configuración del responsable';
}
const instaladaMGK=(typeof window.matchMedia==='function'&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
const esResguardo=location.hash.startsWith('#resguardo=');
const urlApp=location.origin+location.pathname;
const ropRPC=(accion,datos={})=>rpc('mgk_ropero_operar',{p_accion:accion,p_datos:datos});
const ropEstado=t=>{el('ropEstado').textContent=t;};
function codigoRopero(raw){
 const s=String(raw).trim();
 if(uuidV15(s))return s.toLowerCase();
 try{const u=new URL(s);if(u.origin===location.origin&&u.pathname===location.pathname&&u.hash.startsWith('#resguardo=')){const t=u.hash.slice(11);if(uuidV15(t))return t.toLowerCase();}}catch{}
 throw Error('Este QR no es un resguardo MAGGYK válido.');
}
function urlResguardo(c){return urlApp+'#resguardo='+c;}
function pintarRopero(c,token){
 const q=qrcode(0,'M');q.addData(urlResguardo(token));q.make();
 const n=q.getModuleCount(),z=8,w=(n+8)*z; c.width=c.height=w;
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,w);g.fillStyle='#111';
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))g.fillRect((j+4)*z,(i+4)*z,z,z);
}
let realRopero=null,camReal=null,camRealVersion=0,ropSeq=0,ropVistaVersionMGK=0,guardandoRoperoMGK=false,liberandoRoperoMGK=false;
// Una respuesta solo puede actualizar el puesto y el local donde se pidió.
function contextoRoperoMGK(){
 const version=ropVistaVersionMGK,local=window.localActualMGK?.id,sesion=revisionSesionMGK,usuario=usuarioVistaMGK;
 return ()=>version===ropVistaVersionMGK&&sesion===revisionSesionMGK&&usuario===usuarioVistaMGK&&local===window.localActualMGK?.id&&!menu.hidden&&!el('roperoReal').hidden&&!window.mgkTransicionSesion&&!window.mgkCambiandoLocal;
}
function bloquearGuardadoRoperoMGK(bloquear){
 guardandoRoperoMGK=bloquear;
 for(const control of [el('ropScanPercha'),el('ropGuardar').querySelector('button'),el('ropGuardar').elements.tipo,...el('ropTabsCompacto').querySelectorAll('button')])control.disabled=bloquear;
}
async function pararRopero(){
 camRealVersion++;const l=camReal;camReal=null;el('ropStop').hidden=true;el('ropStopPercha').hidden=true;el('ropStopRecogida').hidden=true;
 if(l){try{await l.stop();}catch{}try{l.clear();}catch{}}
}
async function camaraRopero(id,fn){
 const vigente=contextoRoperoMGK(),parada=pararRopero();
 await parada;const version=camRealVersion;await detener();if(version!==camRealVersion||!vigente())return;
 try{
  const l=new Html5Qrcode(id);camReal=l;el(id==='ropCamPercha'?'ropStopPercha':'ropStopRecogida').hidden=false;
  await l.start({facingMode:'environment'},{fps:8,qrbox:220},async c=>{
   if(version!==camRealVersion||!vigente())return;
   const parada=pararRopero(),lectura=camRealVersion;await parada;
   if(lectura!==camRealVersion||!vigente())return;
   try{await fn(c);}catch(e){if(lectura===camRealVersion&&vigente())ropEstado(e.message);}
  },()=>{});
  if(version===camRealVersion&&vigente())el(id==='ropCamPercha'?'ropStopPercha':'ropStopRecogida').hidden=false;
  else{try{await l.stop();}catch{}if(!camReal||camReal===l){try{l.clear();}catch{}}}
 }catch(e){if(version===camRealVersion&&vigente()){await pararRopero();ropEstado('No se pudo abrir la cámara. Inténtalo de nuevo.');}}
}
const seleccionRopero=new Map();
const fechaRopero=t=>t?new Date(t).toLocaleString('es-ES',{timeZone:'Europe/Madrid'}):'';
const perchasPorPaginaMGK=20;
let paginaRoperoMGK=0,datosRoperoMGK=[],vistaRoperoMGK='guardar';
function pintarListaRoperoMGK(){
 const a=datosRoperoMGK,d=el('ropOcupadas'),resumen=a.length+' ocupadas · '+Math.max(0,200-a.length)+' libres de 200';
 if(el('ropResumenCompacto'))el('ropResumenCompacto').textContent=resumen;
 d.replaceChildren();
 const porNumero=new Map(a.map(t=>[Number(t.percha),t]));
 const grid=nodoV15('div',undefined,'mgk-perchas-grid');grid.setAttribute('aria-label','Perchas de la página actual');
 const liberar=nodoV15('button','Liberar seleccionadas'+(seleccionRopero.size?' ('+seleccionRopero.size+')':''),'secondary');
 liberar.id='ropLiberarSeleccionadas';liberar.type='button';liberar.disabled=liberandoRoperoMGK||!seleccionRopero.size;
 const desde=paginaRoperoMGK*perchasPorPaginaMGK+1,hasta=Math.min(200,desde+perchasPorPaginaMGK-1);
 for(let i=desde;i<=hasta;i++){
  const t=porNumero.get(i),b=nodoV15('button',String(i).padStart(3,'0'),'mgk-percha');
  b.type='button';b.dataset.percha=String(i);b.dataset.ocupada=String(!!t);b.disabled=!t;
  b.setAttribute('aria-label','Percha '+i+(t?' ocupada':' libre'));
  if(t){
   const k=t.percha+'|'+t.creada;b.title=t.tipo+' · '+fechaRopero(t.creada);
   const pintar=()=>b.setAttribute('aria-pressed',String(seleccionRopero.has(k)));pintar();
   b.onclick=()=>{
    if(seleccionRopero.has(k))seleccionRopero.delete(k);else seleccionRopero.set(k,t);
    pintar();liberar.disabled=liberandoRoperoMGK||!seleccionRopero.size;
    liberar.textContent='Liberar seleccionadas'+(seleccionRopero.size?' ('+seleccionRopero.size+')':'');
   };
  }
  grid.append(b);
 }
 const paginacion=nodoV15('nav',undefined,'mgk-paginacion');paginacion.setAttribute('aria-label','Páginas de perchas');
 const anterior=botonV15('Anterior',()=>{paginaRoperoMGK--;pintarListaRoperoMGK();}),siguiente=botonV15('Siguiente',()=>{paginaRoperoMGK++;pintarListaRoperoMGK();});
 anterior.id='ropPaginaAnterior';siguiente.id='ropPaginaSiguiente';anterior.disabled=paginaRoperoMGK===0;siguiente.disabled=hasta===200;
 const indicador=nodoV15('span',String(desde).padStart(3,'0')+'–'+String(hasta).padStart(3,'0')+' de 200');indicador.id='ropPaginaActual';indicador.setAttribute('aria-live','polite');
 paginacion.append(anterior,indicador,siguiente);
 liberar.onclick=async()=>{
  const perchas=[...seleccionRopero.values()].map(({percha,creada})=>({percha,creada}));
  if(liberar.disabled||liberandoRoperoMGK||!perchas.length||!confirm('¿Liberar perchas '+perchas.map(t=>t.percha).join(', ')+'? Sus resguardos dejarán de ser válidos en este local.'))return;
  const vigente=contextoRoperoMGK();if(!vigente())return;
  liberandoRoperoMGK=true;liberar.disabled=true;
  try{
   await ropRPC('liberar',{perchas});if(!vigente())return;
   for(const t of perchas)seleccionRopero.delete(t.percha+'|'+t.creada);
   const liberada=t=>t&&perchas.some(p=>p.percha===t.percha&&p.creada===t.creada);
   if(liberada(recogidaActual)){limpiarRecogida();if(vistaRoperoMGK==='recoger')ropEstado('Esta prenda ya figura entregada. Escanea el siguiente resguardo.');}
   if(liberada(realRopero)){realRopero=null;mostrarResguardoCompacto(false);}
   if(vistaRoperoMGK==='perchas')ropEstado('Perchas liberadas.');
  }catch(e){if(vigente()&&vistaRoperoMGK==='perchas')ropEstado(e.message);}
  finally{liberandoRoperoMGK=false;if(vigente())await listaRoperoReal();}
 };
 const leyenda=nodoV15('p',undefined,'mgk-perchas-leyenda');leyenda.append(nodoV15('span','● Libre','mgk-percha-libre'),nodoV15('span','● Ocupada','mgk-percha-ocupada'));
 d.append(grid,leyenda,paginacion,liberar);
}
async function listaRoperoReal(){
 const n=++ropSeq,vigente=contextoRoperoMGK();
 try{
  const a=await ropRPC('listar');if(n!==ropSeq||!vigente())return;if(!Array.isArray(a))throw Error('Resumen no disponible');
  datosRoperoMGK=a;
  const activos=new Set(a.map(t=>t.percha+'|'+t.creada));
  for(const k of seleccionRopero.keys())if(!activos.has(k))seleccionRopero.delete(k);
  pintarListaRoperoMGK();
 }catch(e){if(n===ropSeq&&vigente()){el('ropOcupadas').textContent='No se pudo consultar el ropero. Actualiza con conexión.';if(el('ropResumenCompacto'))el('ropResumenCompacto').textContent='Sin conexión · Estado sin confirmar';}}
}
function cerrarVistaRopero(){ropVistaVersionMGK++;ropSeq++;seleccionRopero.clear();limpiarRecogida();el('roperoReal').hidden=true;pararRopero();realRopero=null;mostrarResguardoCompacto(false);}
const modoAntesRopero=modo;
const esPersonalMGK=()=>modoPersonal||rolActual==='portero';
const compartirEquipoMGK=el('compartirEquipoMGK');
const enlaceEquipoMGK=el('enlaceEquipoMGK');
const prepararEquipoMGK=el('prepararEquipoMGK');
const urlEquipoMGK=new URL('?configurar=personal',location.origin+location.pathname).href;
const estadoCompartirEquipoMGK=nodoV15('p','','mgk-ayuda');estadoCompartirEquipoMGK.id='estadoCompartirEquipoMGK';estadoCompartirEquipoMGK.setAttribute('role','status');
enlaceEquipoMGK.after(estadoCompartirEquipoMGK);
enlaceEquipoMGK.value=urlEquipoMGK;
compartirEquipoMGK.onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden||window.mgkTransicionSesion||compartirEquipoMGK.disabled)return;
 const nativo=typeof window.MaggykAndroid?.shareApp==='function';
 compartirEquipoMGK.disabled=true;enlaceEquipoMGK.hidden=true;
 estadoCompartirEquipoMGK.textContent=nativo?'Preparando APK…':'Preparando enlace…';
 try{
  if(nativo){
   await window.MaggykAndroid.shareApp({puesto:el('activarPuesto').value});
   estadoCompartirEquipoMGK.textContent='APK preparada para compartir. Después de instalarla, activa el otro móvil con un código de 6 números.';
  }else if(typeof navigator.share==='function'){
   await navigator.share({title:nombreNegocioMGK()+' · Instalar para empleados',url:urlEquipoMGK});
   estadoCompartirEquipoMGK.textContent='Enlace de instalación preparado para compartir.';
  }else{
   enlaceEquipoMGK.hidden=false;enlaceEquipoMGK.focus();enlaceEquipoMGK.select();
   estadoCompartirEquipoMGK.textContent='Copia este enlace y envíalo al móvil del empleado.';
  }
 }catch(e){
  if(e.name==='AbortError')estadoCompartirEquipoMGK.textContent='Envío cancelado.';
  else{
   enlaceEquipoMGK.hidden=false;
   estadoCompartirEquipoMGK.textContent=nativo?'No se pudo compartir la APK. Vuelve a intentarlo o copia el enlace de instalación.':'No se pudo abrir Compartir. Copia el enlace de instalación.';
  }
 }finally{compartirEquipoMGK.disabled=false;}
};
modo=function(p){
 cerrarVistaRopero();const personal=esPersonalMGK();
 modoAntesRopero(personal?true:p);
 if(puestoMGK==='ropero'){el('modoRopero').onclick();el('modoPuerta').hidden=true;}
 if(puestoMGK==='puerta')el('modoRopero').hidden=true;
 prepararEquipoMGK.hidden=rolActual!=='admin'||personal;
 if(puestoMGK==='ropero')el('modoPuerta').onclick=()=>{};
 if(personal){el('modoEmitir').hidden=true;el('demoAcceso').hidden=true;el('estado').textContent=nombreNegocioMGK()+' · '+(puestoMGK||'puerta y ropero');}
};
const demoRoperoAntes=el('modoRopero').onclick;
el('roperoIA').onclick=()=>{cerrarVistaRopero();demoRoperoAntes();};
el('modoRopero').onclick=()=>{
 if(puestoMGK==='puerta')return;
 modoAntesRopero(true);detener();el('puerta').hidden=true;el('roperoDemo').hidden=true;el('roperoReal').hidden=false;el('emision').hidden=true;el('admin').hidden=true;
 el('modoPuerta').setAttribute('aria-pressed','false');el('modoEmitir').setAttribute('aria-pressed','false');el('modoRopero').setAttribute('aria-pressed','true');
 if(esPersonalMGK())el('modoEmitir').hidden=true;
 el('ropVaciarAdmin').hidden=rolActual!=='admin'||esPersonalMGK();
 mostrarVistaRoperoMGK(vistaRoperoMGK);
 listaRoperoReal();
};
el('ropGuardar').addEventListener('submit',async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');if(b.disabled||guardandoRoperoMGK)return;
 const vigente=contextoRoperoMGK();if(!vigente())return;
 bloquearGuardadoRoperoMGK(true);ropEstado('Guardando prenda…');
 try{
  const percha=Number(f.elements.percha.value),tipo=f.elements.tipo.value;if(!Number.isInteger(percha)||percha<1||percha>200)throw Error('Número de percha inválido');
  const k='mgk_rop_'+percha+'_'+tipo;
  const t=await ropRPC('guardar',{percha,tipo,solicitud:claveV15(k)});
  // Si se salió del puesto, conserva la solicitud para recuperar el mismo
  // resguardo al volver a escanear esa percha; no crea una segunda prenda.
  if(!vigente())return;borrarClaveV15(k);
  if(t.entregada)throw Error('La prenda ya se entregó.');
  realRopero=t;pintarRopero(el('ropQR'),t.codigo);el('ropDetalle').textContent='PERCHA '+String(t.percha).padStart(3,'0')+' · '+fechaRopero(t.creada);el('ropEnlace').href=urlResguardo(t.codigo);mostrarResguardoCompacto(true);
  f.reset();ropEstado('Prenda registrada. Pide al cliente que escanee el QR con su cámara.');await listaRoperoReal();
 }catch(e){if(vigente())ropEstado(e.message||'No se confirmó el guardado. Comprueba conexión y vuelve a intentarlo.');}finally{bloquearGuardadoRoperoMGK(false);}
});
const recogidaForm=el('ropRecoger'), recogidaBoton=recogidaForm.querySelector('button');
const recogidaVista=nodoV15('p','Escanea el resguardo del cliente','mgk-recogida-resultado');
recogidaForm.prepend(recogidaVista);
recogidaForm.elements.codigo.type='hidden';
recogidaForm.elements.codigo.closest('label').hidden=true;
let recogidaActual=null, recogidaVersion=0;
function limpiarRecogida(){recogidaVersion++;recogidaActual=null;recogidaForm.reset();recogidaVista.textContent='Escanea el resguardo del cliente';recogidaBoton.disabled=true;}
limpiarRecogida();recogidaBoton.textContent='Entregar prenda';
async function consultarRecogida(raw){
 limpiarRecogida();const v=recogidaVersion,vigente=contextoRoperoMGK();
 try{
  const codigo=codigoRopero(raw);ropEstado('Consultando resguardo…');
  const t=await ropRPC('consultar',{codigo});if(v!==recogidaVersion||!vigente())return;
  if(t.entregada)throw Error('Esta prenda ya fue entregada.');
  recogidaActual={codigo,percha:t.percha,creada:t.creada};recogidaVista.textContent='PERCHA '+String(t.percha).padStart(3,'0')+' · '+t.tipo;
  recogidaBoton.disabled=false;ropEstado('Resguardo válido. Pulsa Entregar prenda.');
 }catch(e){if(v===recogidaVersion&&vigente())ropEstado(e.message||'No se pudo consultar el resguardo.');}
}
recogidaForm.addEventListener('submit',async e=>{
 e.preventDefault();if(!recogidaActual||recogidaBoton.disabled)return;
 const t=recogidaActual,v=recogidaVersion,vigente=contextoRoperoMGK();if(!vigente())return;recogidaBoton.disabled=true;
 try{
  await ropRPC('entregar',{codigo:t.codigo});if(!vigente())return;
  if(v===recogidaVersion){limpiarRecogida();ropEstado('ENTREGADA · Percha '+t.percha+' libre.');}
  if(realRopero?.codigo===t.codigo){realRopero=null;mostrarResguardoCompacto(false);}
  await listaRoperoReal();
 }catch(e){if(v===recogidaVersion&&vigente()){limpiarRecogida();ropEstado(e.message||'No se confirmó la entrega. Escanea de nuevo.');}}
});
el('ropScanPercha').onclick=()=>{if(guardandoRoperoMGK)return;return camaraRopero('ropCamPercha',c=>{
 const m=/^MAGGYK-PERCHA-(\d{3})$/.exec(c);if(!m||Number(m[1])<1||Number(m[1])>200)throw Error('Etiqueta de percha inválida');
 el('ropGuardar').elements.percha.value=Number(m[1]);ropEstado('Percha '+m[1]+' seleccionada.');
});};
el('ropScan').onclick=()=>{limpiarRecogida();return camaraRopero('ropCam',consultarRecogida);};
el('ropVaciarBoton').onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden||el('roperoReal').hidden)return;
 const b=el('ropVaciarBoton'),st=el('ropVaciarEstado');if(b.disabled)return;b.disabled=true;
 try{
  const a=await rpc('mgk_ropero_vaciar',{p_prev:null,p_confirmacion:null});
  if(!a.total){st.textContent='El ropero ya está vacío.';return;}
  if(prompt('Vas a vaciar '+a.total+' registros de ropero; '+a.ocupadas+' prendas figuran como pendientes. Sus resguardos dejarán de funcionar en los móviles de este local. Solo continúa si son pruebas. Escribe VACIAR.')!=='VACIAR'){st.textContent='Cancelado. No se ha tocado el ropero.';return;}
  const t=await rpc('mgk_ropero_vaciar',{p_prev:a.prev,p_confirmacion:'VACIAR'});
  realRopero=null;mostrarResguardoCompacto(false);limpiarRecogida();el('ropGuardar').reset();await listaRoperoReal();
  st.textContent='Ropero vaciado: '+t.archivadas+' registros archivados.';
 }catch(e){st.textContent=e.message||'No se pudo vaciar. Actualiza la lista y vuelve a comprobarla.';}finally{b.disabled=false;}
};
el('ropStop').onclick=pararRopero;
el('ropStopPercha').onclick=pararRopero;
el('ropStopRecogida').onclick=pararRopero;
el('ropOcultar').onclick=()=>{mostrarResguardoCompacto(false);ropEstado('Resguardo oculto. La prenda sigue registrada.');};
el('ropActualizar').onclick=listaRoperoReal;
// Transferencia directa por QR, sin teléfono ni WhatsApp.
el('ropTel')?.closest('label')?.remove();
el('ropWA')?.remove();
el('ropResguardo').querySelector('h3').textContent='Resguardo del cliente';
el('ropResguardo').classList.add('mgk-resguardo-compacto');
el('ropQR').style.cssText='';
el('ropOcultar').textContent='Ocultar y guardar otra prenda';
el('ropGuardar').querySelector('button').textContent='Guardar prenda';
el('ropGuardar').elements.percha.readOnly=true;
el('ropGuardar').elements.percha.removeAttribute('required');
el('ropEnlace').textContent='Ver resguardo (solo comprobación)';
el('salir').addEventListener('click',cerrarVistaRopero);

// Cada tarea ocupa una vista corta; el QR del cliente nunca se muestra al recoger.
function mostrarResguardoCompacto(mostrar){
 el('ropResguardo').hidden=!mostrar;
 const controles=el('ropGuardarControles');if(controles)controles.hidden=mostrar;
 if(mostrar)mostrarVistaRoperoMGK('guardar',false);
 document.dispatchEvent(new CustomEvent('mgk:rop-view',{detail:{vista:vistaRoperoMGK,resguardo:mostrar}}));
}
function mostrarVistaRoperoMGK(vista,detenerCamara=true){
 if(!['guardar','recoger','perchas'].includes(vista)||!el('ropTabsCompacto'))return;
 if(guardandoRoperoMGK&&vista!==vistaRoperoMGK)return;
 if(detenerCamara)pararRopero();
 if(vista!==vistaRoperoMGK){
  limpiarRecogida();ropEstado('');
  if(vista!=='guardar')mostrarResguardoCompacto(false);
 }
 vistaRoperoMGK=vista;
 for(const [clave,parte] of [['guardar','Guardar'],['recoger','Recoger'],['perchas','Perchas']]){
  const activo=clave===vista,tab=el('ropTab'+parte),panel=el('ropPanel'+parte);
  tab.setAttribute('aria-selected',String(activo));tab.setAttribute('aria-pressed',String(activo));tab.tabIndex=activo?0:-1;panel.hidden=!activo;
 }
 el('roperoReal').dataset.vista=vista;
 document.dispatchEvent(new CustomEvent('mgk:rop-view',{detail:{vista,resguardo:!el('ropResguardo').hidden}}));
}
function organizarRoperoCompactoMGK(){
 const ropero=el('roperoReal'),tabs=nodoV15('nav',undefined,'mgk-tabs');tabs.id='ropTabsCompacto';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Tarea de ropero');
 const resumen=nodoV15('p','Consultando perchas…','mgk-ropero-resumen');resumen.id='ropResumenCompacto';resumen.setAttribute('aria-live','polite');
 const paneles={};
 for(const [clave,nombre] of [['guardar','Guardar'],['recoger','Recoger'],['perchas','Perchas']]){
  const b=botonV15(nombre,()=>mostrarVistaRoperoMGK(clave));b.id='ropTab'+nombre;b.setAttribute('role','tab');b.setAttribute('aria-controls','ropPanel'+nombre);
  b.addEventListener('keydown',e=>{
   const nombres=['guardar','recoger','perchas'];let posicion=nombres.indexOf(clave);
   if(e.key==='ArrowRight')posicion=(posicion+1)%3;else if(e.key==='ArrowLeft')posicion=(posicion+2)%3;else if(e.key==='Home')posicion=0;else if(e.key==='End')posicion=2;else return;
   e.preventDefault();mostrarVistaRoperoMGK(nombres[posicion]);tabs.children[posicion].focus();
  });
  const panel=nodoV15('div',undefined,'mgk-ropero-panel');panel.id='ropPanel'+nombre;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);paneles[clave]=panel;tabs.append(b);
 }
 const controles=nodoV15('div',undefined,'mgk-ropero-controles');controles.id='ropGuardarControles';
 el('ropScanPercha').textContent='Escanear percha';el('ropScanPercha').className='';el('ropGuardar').classList.add('mgk-ropero-guardar');
 controles.append(el('ropScanPercha'),el('ropCamPercha'),el('ropStopPercha'),el('ropGuardar'));
 const consejo=[...el('ropResguardo').children].find(n=>n.tagName==='P'&&!n.id);
 if(consejo)consejo.textContent='Pide al cliente que escanee este QR y guarde su resguardo.';
 paneles.guardar.append(controles,el('ropResguardo'));
 const manual=nodoV15('form',undefined,'mgk-manual');manual.id='ropConsultaManual';
 const campo=document.createElement('input');campo.id='ropCodigoManual';campo.type='text';campo.placeholder='Código del resguardo';campo.autocomplete='off';campo.setAttribute('aria-label','Código o enlace del resguardo');
 const buscar=nodoV15('button','Buscar','secondary');buscar.id='ropBuscarManual';buscar.type='submit';manual.append(campo,buscar);
 manual.addEventListener('submit',async e=>{
  e.preventDefault();if(buscar.disabled)return;buscar.disabled=true;
  try{await pararRopero();await consultarRecogida(campo.value);campo.value='';}
  catch(e){ropEstado(e.message||'No se pudo consultar el resguardo.');}
  finally{buscar.disabled=false;}
 });
 el('ropScan').className='';paneles.recoger.append(el('ropScan'),el('ropCam'),el('ropStopRecogida'),manual,recogidaForm);
 const titulo=nodoV15('div',undefined,'mgk-section-heading');el('ropActualizar').textContent='Actualizar';titulo.append(nodoV15('h3','Perchas'),el('ropActualizar'));
 paneles.perchas.append(titulo,el('ropOcupadas'),el('ropVaciarAdmin'));
 ropero.replaceChildren(tabs,resumen,el('ropEstado'),paneles.guardar,paneles.recoger,paneles.perchas,el('ropStop'));
 mostrarVistaRoperoMGK('guardar',false);
}
organizarRoperoCompactoMGK();

async function verResguardoReal(){
 const panel=publicPanelV15('Resguardo digital'),s=nodoV15('p','Consultando resguardo…');panel.append(s);
 try{
  const token=codigoRopero(location.href);
  cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const t=await rpc('mgk_ropero_resguardo',{p_codigo:token});if(!t)throw Error('Resguardo no disponible.');
  marcaPublicaNegocioMGK(t);
  s.remove();
  const tarjeta=nodoV15('section','','ropTarjetaCliente'),marca=nodoV15('h3',t.local_nombre||'MAGGYK'),
   subtitulo=nodoV15('p','ROPERO DIGITAL','ropTarjetaSubtitulo'),
   percha=nodoV15('p',String(t.percha).padStart(3,'0'),'ropTarjetaNumero'),
   estado=nodoV15('p',t.entregada?'PRENDA YA ENTREGADA':'PRENDA GUARDADA','ropTarjetaEstado');
  percha.setAttribute('aria-label','Percha '+percha.textContent);
  tarjeta.append(marca,subtitulo,percha,estado,nodoV15('p',fechaRopero(t.creada)));
  if(!t.entregada){
   const c=document.createElement('canvas');c.setAttribute('role','img');c.setAttribute('aria-label','QR del resguardo de ropero');pintarRopero(c,token);
   const codigo=nodoV15('details','');codigo.append(nodoV15('summary','Ver código para recogida'),nodoV15('code',token));
   tarjeta.append(c,nodoV15('p',t.tipo+' · Presenta al recoger'),codigo);
   const guardar=nodoV15('button','Guardar ticket como imagen');
   guardar.type='button';
   guardar.onclick=()=>{
    const img=document.createElement('canvas');img.width=720;img.height=920;
    const g=img.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,720,920);
    g.fillStyle='#211331';g.textAlign='center';g.font='bold 54px Arial';g.fillText(t.local_nombre||'MAGGYK',360,85,640);
    g.font='28px Arial';g.fillText('ROPERO DIGITAL',360,135);
    g.font='bold 64px Arial';g.fillText(String(t.percha).padStart(3,'0'),360,220);
    g.imageSmoothingEnabled=false;g.drawImage(c,80,250,560,560);
    g.font='24px Arial';g.fillText(fechaRopero(t.creada),360,835);g.fillText('Presenta este QR al recoger',360,875);
    const a=document.createElement('a');a.href=img.toDataURL('image/png');a.download=archivoNegocioMGK(t)+'-ropero-'+String(t.percha).padStart(3,'0')+'.png';a.click();
   };
   tarjeta.append(guardar,nodoV15('p','También puedes hacer una captura de pantalla. No compartas tu ticket con otras personas.'));
  }else tarjeta.append(nodoV15('p',t.tipo));
  panel.append(tarjeta);
  
 }catch(e){if(!s.isConnected)panel.append(s);s.textContent=e.message||'No se pudo conectar. Inténtalo de nuevo.';}
}
if(esResguardo)verResguardoReal();
if(modoPersonal&&!location.hash){
 el('modoEmitir').hidden=true;el('demoAcceso').hidden=true;el('instalacionMovil').hidden=instaladaMGK||!!puestoMGK;
 el('ayudaInstalar').textContent='Selecciona tu puesto y activa el móvil con el código de seis números. Después puedes instalar la aplicación desde Chrome. Solo necesitas conexión a internet.';
 window.addEventListener('appinstalled',()=>{el('instalacionMovil').hidden=true;});
 let promptInstalar=null;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstalar=e;});
 el('instalarMovil').onclick=async()=>{if(promptInstalar){await promptInstalar.prompt();promptInstalar=null;}else el('ayudaInstalar').textContent='Abre esta página en Chrome (Android) o Safari (iPhone). Menú ⋮ → Instalar aplicación, o Compartir → Añadir a pantalla de inicio.';};
}
if('serviceWorker' in navigator&&!location.hash)navigator.serviceWorker.register('sw.js').catch(()=>{});


// Refresh shared read-only counters, never repeat a write after a network failure.
let refrescoMGK=false;
async function actualizarCompartidoMGK(){
 if(refrescoMGK||document.hidden||menu.hidden||!['admin','portero'].includes(rolActual))return;
 refrescoMGK=true;
 try{
  if(!el('roperoReal').hidden)await listaRoperoReal();
  else if(!el('puerta').hidden)await cargarAforoV15();
 }finally{refrescoMGK=false;}
}
setInterval(actualizarCompartidoMGK,7000);
window.addEventListener('online',actualizarCompartidoMGK);
document.addEventListener('visibilitychange',actualizarCompartidoMGK);

// A staff session persists on this device; only the responsible person knows its password.
el('cancelarSalida').onclick=()=>{el('claveSalida').value='';el('estadoSalida').textContent='';el('controlSalida').hidden=true;};
el('formSalida').addEventListener('submit',async e=>{
 e.preventDefault();if(!puestoMGK||menu.hidden)return;
 const campo=el('claveSalida'),estado=el('estadoSalida'),boton=e.currentTarget.querySelector('button');
 if(boton.disabled)return;boton.disabled=true;
 const password=campo.value;campo.value='';
 try{
  const permiso=await rpc('mgk_clave_puesto',{p_accion:'comprobar',p_puesto:puestoMGK,p_clave:password});
  if(!permiso?.valida){
   if(permiso?.configurada!==false)throw Error(permiso?.mensaje||'Clave incorrecta. La sesión continúa abierta.');
   // Compatibilidad con cuentas de puesto antiguas: nunca sustituir la sesión del móvil.
   const {data,error}=await cliente.auth.getUser();
   if(error||!data?.user?.email)throw Error(permiso.mensaje);
   const temporal=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const respuesta=await temporal.auth.signInWithPassword({email:data.user.email,password});
   if(respuesta.error)throw Error(permiso.mensaje);
   await temporal.auth.signOut({scope:'local'});
  }
  el('controlSalida').hidden=true;estado.textContent='';await cerrarSesionMGK();
 }catch(e){estado.textContent=e.message||'No se pudo verificar la clave. La sesión sigue abierta.';}
 finally{boton.disabled=false;}
});

function emailPuestoMGK(email){
 const e=email.trim().toLowerCase(),at=e.lastIndexOf('@');
 if(!puestoMGK||at<1||e.slice(at+1)!=='gmail.com'||e.includes('+maggyk-'))return e;
 return e.slice(0,at)+'+maggyk-'+puestoMGK+e.slice(at);
}
el('formAltaPuesto').addEventListener('submit',async e=>{
 e.preventDefault();if(rolActual!=='admin'||esPersonalMGK()||menu.hidden)return;
 const b=e.currentTarget.querySelector('button'),p=el('altaClave'),estado=el('altaEstado');
 if(b.disabled)return;b.disabled=true;
 const password=p.value;p.value='';
 try{
  const {data,error}=await cliente.functions.invoke('mgk-configurar-personal',{body:{puesto:el('altaPuesto').value,password}});
  if(error)throw Error('No se pudo crear el acceso. Comprueba si ya existe.');
  estado.textContent=data.message;
 }catch(e){estado.textContent=e.message;}finally{b.disabled=false;}
});

if(modoPersonal&&!puestoMGK&&!location.hash){
 const selector=document.createElement('section');
 selector.id='selectorPuestoMGK';
 selector.append(nodoV15('h3','Activar móvil de empleado'));
 for(const p of ['puerta','ropero']){
 const b=nodoV15('button',p==='puerta'?'Activar PUERTA con código':'Activar ROPERO con código');
 b.type='button';b.onclick=()=>location.assign(urlApp+'?configurar=personal&puesto='+p);selector.append(b);
 }
 el('formLogin').before(selector);
 el('formLogin').hidden=true;
 el('recuperarClave').hidden=true;
 el('tituloAcceso').textContent='Elige el puesto de este móvil';
}
if(!modoPersonal&&!location.hash&&parametrosMGK.get('recuperar')!=='1'){
 const elegir=nodoV15('button','Activar móvil de empleado','secondary');elegir.type='button';elegir.id='elegirEmpleadoMGK';
 elegir.onclick=()=>location.assign(urlApp+'?configurar=personal');
 el('recuperarClave').after(elegir);
}
if(puestoMGK){
 el('activarEquipo').hidden=false;
 el('formLogin').hidden=true;
 el('recuperarClave').hidden=true;
 el('tituloAcceso').textContent='Activar '+puestoMGK+' · solo una vez';
}
// La activación ocurre antes de iniciar sesión: el cliente principal puede no existir.
function clienteActivacionMGK(){
 if(!window.supabase?.createClient)throw Error('No se pudo cargar la conexión. Comprueba Internet y vuelve a abrir la aplicación.');
 if(!window.mgkClienteActivacion)window.mgkClienteActivacion=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 return window.mgkClienteActivacion;
}
const activarRPC=async body=>{
 const api=body.accion==='directo'?clienteActivacionMGK():cliente;
 if(!api?.functions)throw Error('Sesión de jefe no disponible. Cierra y vuelve a abrir la aplicación.');
 const {data,error}=await api.functions.invoke('mgk-activar-equipo',{body});
 if(error){let detalle;try{detalle=await error.context?.json?.();}catch{}throw Error(detalle?.message||'No se pudo completar. Comprueba la conexión.');}
 return data;
};
el('activarEquipo').addEventListener('submit',async e=>{
 e.preventDefault();if(!puestoMGK)return;
 const b=e.currentTarget.querySelector('button');if(b.disabled)return;b.disabled=true;
 const campo=el('codigoEquipo'),codigo=campo.value.trim().toLowerCase();campo.value='';
 try{mensaje.textContent='Activando móvil…';
 const d=await activarRPC({accion:'directo',puesto:puestoMGK,codigo});
 if(!cliente)cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{global:{fetch:window.fetchLocalMGK}});
  const {error}=await cliente.auth.signInWithPassword({email:d.email,password:d.password});
 if(error)throw Error('Activación fallida. Pide otro código.');
 await verificarAdministrador();
 }catch(e){mensaje.textContent=e.message;}finally{b.disabled=false;}
});
el('generarEquipo').onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden)return;
 const b=el('generarEquipo');if(b.disabled)return;b.disabled=true;
 try{const d=await activarRPC({accion:'generar',puesto:el('activarPuesto').value});el('codigoGenerado').value=d.codigo;el('codigoGenerado').hidden=false;el('codigoGenerado').select();el('estadoEquipo').textContent='Introduce el número en el móvil. Caduca en 2 minutos. Se activa directamente.';}
 catch(e){el('estadoEquipo').textContent=e.message;}finally{b.disabled=false;}
};
el('revocarEquipo').onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden||!confirm('¿Desactivar los móviles de este puesto en '+(window.localActualMGK?.nombre||'este local')+'?'))return;
 try{const d=await activarRPC({accion:'revocar',puesto:el('activarPuesto').value});el('codigoGenerado').hidden=true;el('codigoGenerado').value='';el('estadoEquipo').textContent=d.message;}catch(e){el('estadoEquipo').textContent=e.message;}
};

// La sesión puede haberse recuperado antes de que este script instale el modo de puesto.
// Reaplicamos únicamente una sesión ya verificada; los enlaces públicos y el login no cambian.
async function completarInicioMovilMGK(){
 if(location.hash||menu.hidden||!['admin','portero'].includes(rolActual))return;
 if(modoPersonal&&rolActual==='admin'){
  mostrarLogin('Comprobando permisos del móvil…');
  try{await verificarAdministrador();}
  catch(e){mostrarLogin('No se pudieron comprobar los permisos. Vuelve a intentarlo.');}
  return;
 }
 modo(rolActual!=='admin');
}
completarInicioMovilMGK();
if(typeof actualizarAccesoNegocioMGK==='function')actualizarAccesoNegocioMGK();

