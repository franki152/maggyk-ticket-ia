/* MAGGYK TICKET IA V15. Las decisiones de pago y acceso son del servidor. */
'use strict';
function cantidadMGK(n,singular,plural=singular+'s'){
 return n+' '+(Number(n)===1?singular:plural);
}
function horaConArticuloMGK(hora){
 return /^0?1:/.test(hora)?'la '+hora.replace(/^0/,''):'las '+hora;
}
// La combinación automática de fecha y hora usa «a las» incluso para la una.
function fechaEntradaMGK(valor){
 if(!valor)return '';
 const fecha=new Date(valor),timeZone='Europe/Madrid';
 if(!Number.isFinite(fecha.getTime()))return '';
 const dia=fecha.toLocaleDateString('es-ES',{timeZone,dateStyle:'long'});
 const hora=fecha.toLocaleTimeString('es-ES',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 return dia+' a '+horaConArticuloMGK(hora);
}
// Normaliza números españoles e internacionales sin aceptar letras ni extensiones.
function telefonoWhatsApp(valor){
 const raw=String(valor??'').trim();
 if(!/^\+?[0-9\s().-]+$/.test(raw))throw Error('Introduce un teléfono válido con prefijo internacional.');
 let n=raw.replace(/[^0-9]/g,'');
 if(n.startsWith('00'))n=n.slice(2);
 else if(!raw.startsWith('+')&&n.length===9)n='34'+n;
 if(!/^[1-9][0-9]{7,14}$/.test(n))throw Error('Introduce un teléfono válido con prefijo internacional.');
 return n;
}
const eurosV15 = n => Number(n).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const uuidV15 = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const linkV15 = (tipo,token) => location.origin+location.pathname+'#'+tipo+'='+token;
const esCopaV16=t=>t.tipo_consumo?t.tipo_consumo==='copas':Number(t.consumiciones)===3;
const esBarraMGK=t=>Number.isSafeInteger(t?.barra_libre_minutos)&&t.barra_libre_minutos>0;
const rotuloBarraMGK=t=>'BARRA LIBRE · '+duracionBarraMGK(t.barra_libre_minutos);
const tipoV15=t=>esBarraMGK(t)?rotuloBarraMGK(t):Number(t.consumiciones)+' '+(esCopaV16(t)?(Number(t.consumiciones)===1?'copa':'copas'):(Number(t.consumiciones)===1?'consumición':'consumiciones')+' · cerveza, tinto de verano o refresco');
const adminV15 = (accion,datos) => rpc('mgk_v15_admin',{p_accion:accion,p_datos:datos});
const repartoV15 = (token,accion,datos={}) => rpc('mgk_v15_reparto',{p_token:token,p_accion:accion,p_datos:datos});
function nodoV15(tag,txt,clase){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(clase)n.className=clase;return n;}
function botonV15(txt,fn,clase='secondary'){const b=nodoV15('button',txt,clase);b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn();}catch(e){aviso(e.message||'Error de conexión');}finally{b.disabled=false;}};return b;}
function estadoEnvioV22(t){
 if(t.anulada)return 'anulada';if(t.utilizada)return 'utilizada';if(t.responsable||t.personal)return 'personal';
 return t.envio_estado||({pendiente:'disponible',preparado:'preparada',confirmado:'anterior',anterior:'anterior'}[t.envio])||'anterior';
}
function confirmacionManualEnvioV22(t){return ['manual_jefe','manual_publico'].includes(t.envio_confirmacion)||t.envio_estado==='confirmada';}
function etiquetaEnvioV22(t){return {disponible:'Disponible',preparada:'Preparada sin confirmar',confirmada:'Enviada · Confirmación manual',anterior:'Sin confirmar anterior',utilizada:'Utilizada',personal:'Entrada personal',anulada:'Anulada'}[estadoEnvioV22(t)]||'Estado sin comprobar';}
function whatsappV15(texto,tel=''){const a=nodoV15('a','Abrir WhatsApp','whatsapp');a.href='https://wa.me/'+tel+'?text='+encodeURIComponent(texto);a.target='_blank';a.rel='noopener noreferrer';return a;}
// Instagram no admite seleccionar un destinatario de DM desde esta web.
async function copiarInstagramV16(texto){
 if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(texto);return;}catch{}}
 const campo=document.createElement('textarea');campo.value=texto;campo.readOnly=true;campo.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none';document.body.append(campo);
 try{campo.focus();campo.select();campo.setSelectionRange(0,campo.value.length);if(!document.execCommand?.('copy'))throw Error('No se pudo copiar. Utiliza Compartir o vuelve a intentarlo.');}finally{campo.remove();}
}
function enlaceInstagramV16(estado){
 estado.replaceChildren(nodoV15('p','Enlace copiado. Abre Instagram, elige el chat y pega el mensaje.'));
 const a=nodoV15('a','Abrir mensajes de Instagram','instagram-mgk');a.href='https://www.instagram.com/direct/inbox/';a.target='_blank';a.rel='noopener noreferrer';estado.append(a);
}
function claveAlmacenV19(k){return (window.localActualMGK?.id?'local_'+window.localActualMGK.id+'_':'')+k;}
function claveV15(k){k=claveAlmacenV19(k);try{let x=localStorage.getItem(k);if(!x){x=crypto.randomUUID();localStorage.setItem(k,x);}return x;}catch{return crypto.randomUUID();}}
function borrarClaveV15(k){try{localStorage.removeItem(claveAlmacenV19(k));}catch{}}
// La selección de papel no cambia prestaciones, precios ni QR de la reserva.
function consumosParaImprimirMGK(g){const total=g.entradas.filter(t=>!t.anulada).length,ocultarTotal=g.entradas.some(t=>t.anulada);return ordenarEntradasMGK(g.entradas).map((t,i)=>({t,tipo:tipoV15(t),evento:g.evento,reserva:g.nombre,persona:numeroEntradaMGK(t)||i+1,total,ocultarTotal})).filter(x=>!x.t.anulada&&(esBarraMGK(x.t)||[1,2,3].includes(Number(x.t.consumiciones))));}
function imprimirConsumosV15(g,modo,desde=1,cantidad=null,contenido='completo'){
 if(rolActual!=='admin')throw Error('Solo administración');
 const todas=consumosParaImprimirMGK(g),inicio=g.entradas.every(numeroEntradaMGK)?todas.findIndex(x=>x.persona===desde):desde-1,n=cantidad==null?todas.length-inicio:Number(cantidad);
 if(!Number.isInteger(desde)||!Number.isInteger(n)||desde<1||inicio<0||n<1||inicio+n>todas.length)throw Error('Selecciona un número de entrada disponible y una cantidad válida.');const items=todas.slice(inicio,inicio+n);
 if(!items.length)throw Error('No hay consumiciones para imprimir.');
 const anterior=lote;lote=items;
 try{el('imprimirGrupo').onclick(modo,contenido);}finally{lote=anterior;}
}
const tamPaginaV15=3;
let consultasV15=0,paginaGruposV15=0,gruposGuardadosV15=[],reservaAbiertaV15=null,detalleNumeroV15=0;
const pestanasReservaV15=new Map();
let busquedaReservasV242='',filtroReservasV242='';
const estadoReservasV242={cargando:false,error:false,actualizado:null,local:undefined};
function resumenReservaV242(g){
 const entradas=(Array.isArray(g.entradas)?g.entradas:[]).filter(t=>!t.anulada);
 const tieneRecepcion=Number(g.seguimiento_version)>=240||entradas.some(t=>Object.prototype.hasOwnProperty.call(t,'recepcion_aceptada_en'));
 const aceptada=t=>!!t.recepcion_aceptada_en;
 return {total:entradas.length,repartidas:entradas.filter(t=>confirmacionManualEnvioV22(t)||aceptada(t)).length,aceptadas:tieneRecepcion?entradas.filter(aceptada).length:null,accesos:entradas.filter(t=>t.utilizada).length};
}
function normalizarBusquedaReservaV242(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('es');}
function reservasFiltradasV242(){
 const busqueda=normalizarBusquedaReservaV242(busquedaReservasV242);
 return gruposGuardadosV15.filter(g=>{
  if(busqueda&&!normalizarBusquedaReservaV242(g.nombre).includes(busqueda))return false;
  if(filtroReservasV242==='pago')return Number(g.pendiente)>0;
  if(filtroReservasV242==='aceptacion'){const r=resumenReservaV242(g);return r.aceptadas!==null&&r.aceptadas<r.total;}
  return true;
 });
}
function estadoLecturaReservasV242(actualizado=estadoReservasV242.actualizado){
 const hora=actualizado?.toLocaleTimeString('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 if(estadoReservasV242.cargando)return 'Actualizando…'+(hora?' · última lectura '+hora:'');
 if(estadoReservasV242.error)return 'No se pudo actualizar. '+(hora?'Datos de '+horaConArticuloMGK(hora)+'.':'Pulsa Actualizar para reintentar.');
 return hora?'Actualizado a '+horaConArticuloMGK(hora):'Pulsa Actualizar para consultar las reservas.';
}
function sincronizacionReservasV242(detalle=false){
 const estado=nodoV15('p',estadoLecturaReservasV242(),'mgk-reservas-sincronizacion'+(estadoReservasV242.error?' mgk-compact-error':''));
 estado.dataset.reservasSync='';if(detalle){estado.dataset.reservasDetalle='';estado._mgkLecturaV242=estadoReservasV242.actualizado;}
 estado.setAttribute('role',estadoReservasV242.error?'alert':'status');return estado;
}
function actualizarLecturaReservasV242(){
 for(const estado of document.querySelectorAll('[data-reservas-sync]')){
  estado.textContent=estadoLecturaReservasV242(estado.hasAttribute('data-reservas-detalle')?estado._mgkLecturaV242:estadoReservasV242.actualizado);estado.classList.toggle('mgk-compact-error',estadoReservasV242.error);
  estado.setAttribute('role',estadoReservasV242.error?'alert':'status');
 }
 for(const boton of document.querySelectorAll('[data-action="actualizar-reservas"]'))boton.disabled=estadoReservasV242.cargando;
}
function botonActualizarReservasV242(){
 const b=botonV15('Actualizar',cargarGruposV15,'secondary mgk-reservas-actualizar');b.dataset.action='actualizar-reservas';b.disabled=estadoReservasV242.cargando;return b;
}
function paginacionV15(total,pagina,cambiar,lista,tam=tamPaginaV15){
 const paginas=Math.max(1,Math.ceil(total/tam)),nav=nodoV15('nav',undefined,'mgk-compact-paginacion');
 nav.dataset.lista=lista;nav.setAttribute('aria-label','Páginas de '+lista);nav.hidden=paginas<=1;
 const anterior=botonV15('Anterior',()=>cambiar(pagina-1)),siguiente=botonV15('Siguiente',()=>cambiar(pagina+1));
 anterior.dataset.direction='prev';siguiente.dataset.direction='next';anterior.disabled=pagina<=0;siguiente.disabled=pagina>=paginas-1;
 const estado=nodoV15('span',(pagina+1)+' / '+paginas);estado.setAttribute('aria-live','polite');
 nav.append(anterior,estado,siguiente);return nav;
}
function avisarVistaAdminV15(vista,reserva=null){document.dispatchEvent(new CustomEvent('mgk:admin-vista',{detail:{vista,reserva}}));}
function mostrarListaReservasV15(){
 reservaAbiertaV15=null;const resultado=el('reservaResultado');resultado.replaceChildren();resultado.hidden=true;
 el('v15Reservas').hidden=false;pintarGruposV15();avisarVistaAdminV15('lista');
}
function abrirReservaV15(g){
 reservaAbiertaV15=g.id;const resultado=el('reservaResultado');resultado.replaceChildren();resultado.hidden=true;
 el('v15Reservas').hidden=false;pintarGruposV15();avisarVistaAdminV15('detalle',g.id);
}
function mostrarResultadoReservaV15(g,titulo){
 const i=gruposGuardadosV15.findIndex(x=>x.id===g.id);if(i<0)gruposGuardadosV15.unshift(g);else gruposGuardadosV15[i]=g;
 const resultado=el('reservaResultado'),teniaFoco=resultado.contains(document.activeElement);resultado.replaceChildren(nodoV15('p',titulo,'mgk-compact-confirmacion'),tarjetaAdminV15(g));resultado.hidden=false;
 el('v15Reservas').hidden=true;avisarVistaAdminV15('resultado',g.id);
 if(teniaFoco)resultado.querySelector('[role="tab"][aria-selected="true"]')?.focus();
}
function pintarGruposV15(){
 const panel=el('v15Reservas');panel.classList.add('mgk-compact-reservas');
 if(rolActual!=='admin'){panel.replaceChildren();return;}
 const abierta=gruposGuardadosV15.find(g=>g.id===reservaAbiertaV15);
 if(abierta){const teniaFoco=panel.contains(document.activeElement);panel.replaceChildren(tarjetaAdminV15(abierta));if(teniaFoco)panel.querySelector('[role="tab"][aria-selected="true"]')?.focus();return;}
 reservaAbiertaV15=null;
 const foco=panel.contains(document.activeElement)?document.activeElement:null;
 const seleccion=foco?.id==='buscarReservasMGK'?[foco.selectionStart,foco.selectionEnd]:null;
 const encabezado=nodoV15('div',undefined,'mgk-compact-lista-cabecera');encabezado.append(nodoV15('h3','Reservas guardadas'),botonActualizarReservasV242());
 const filtros=nodoV15('div',undefined,'mgk-reservas-filtros'),lb=nodoV15('label','Buscar evento'),buscar=document.createElement('input');
 buscar.id='buscarReservasMGK';buscar.type='search';buscar.autocomplete='off';buscar.placeholder='Nombre del evento';buscar.value=busquedaReservasV242;lb.append(buscar);
 const lf=nodoV15('label','Ver'),filtrar=document.createElement('select');filtrar.id='filtrarReservasMGK';
 for(const [valor,texto]of [['','Todas'],['pago','Pago pendiente'],['aceptacion','Sin aceptar']])filtrar.append(new Option(texto,valor));
 filtrar.value=filtroReservasV242;lf.append(filtrar);filtros.append(lb,lf);
 const alcance=nodoV15('p',undefined,'mgk-reservas-alcance');alcance.id='alcanceReservasMGK';alcance.setAttribute('role','status');
 const lista=nodoV15('div',undefined,'mgk-compact-reservas-lista'),nav=nodoV15('div',undefined,'mgk-reservas-paginas');
 panel.replaceChildren(encabezado,sincronizacionReservasV242(),filtros,alcance,lista,nav);
 function pintarLista(){
  const filtradas=reservasFiltradasV242(),totalEntradas=filtradas.reduce((n,g)=>n+resumenReservaV242(g).total,0);
  paginaGruposV15=Math.max(0,Math.min(paginaGruposV15,Math.ceil(filtradas.length/tamPaginaV15)-1));lista.replaceChildren();
  alcance.hidden=!estadoReservasV242.actualizado&&!gruposGuardadosV15.length;
  alcance.textContent=filtradas.length+' de '+cantidadMGK(gruposGuardadosV15.length,'reserva')+' · '+cantidadMGK(totalEntradas,'entrada');
  if(!filtradas.length){
   const mensaje=!gruposGuardadosV15.length?(estadoReservasV242.cargando?'Consultando reservas…':estadoReservasV242.error?'Sin listado disponible. Reintenta la consulta.':'Aún no hay reservas activas.'):'No hay reservas con estos filtros.';
   lista.append(nodoV15('p',mensaje,'mgk-reservas-vacio'));
  }
  for(const g of filtradas.slice(paginaGruposV15*tamPaginaV15,(paginaGruposV15+1)*tamPaginaV15)){
   const a=nodoV15('article',undefined,'mgk-compact-reserva-resumen');a.dataset.reserva=g.id;
   const info=nodoV15('div',undefined,'mgk-compact-reserva-info'),r=resumenReservaV242(g);
   const fecha=g.evento?.fecha?new Date(g.evento.fecha).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short'}):'';
   info.append(nodoV15('h3',g.nombre),nodoV15('p',(fecha?fecha+' · ':'')+cantidadMGK(r.total,'entrada')),nodoV15('p',(r.aceptadas===null?'Aceptación sin datos':cantidadMGK(r.aceptadas,'aceptada'))+' · '+cantidadMGK(r.accesos,'acceso'),'mgk-reservas-progreso'));
   if(esBarraMGK(g))info.append(nodoV15('p',rotuloBarraMGK(g),'mgk-pago-completo'));
   const pago=nodoV15('p',Number(g.pendiente)>0?'PENDIENTE '+eurosV15(g.pendiente):'PAGO COMPLETO',Number(g.pendiente)>0?'mgk-compact-saldo-pendiente':'mgk-compact-saldo-completo');info.append(pago);
   const abrir=botonV15('Abrir',()=>abrirReservaV15(g));abrir.dataset.action='abrir-reserva';abrir.setAttribute('aria-label','Abrir reserva '+g.nombre);a.append(info,abrir);lista.append(a);
  }
  nav.replaceChildren(paginacionV15(filtradas.length,paginaGruposV15,p=>{paginaGruposV15=p;pintarLista();},'reservas'));
 }
 buscar.oninput=()=>{busquedaReservasV242=buscar.value;paginaGruposV15=0;pintarLista();};
 filtrar.onchange=()=>{filtroReservasV242=filtrar.value;paginaGruposV15=0;pintarLista();};pintarLista();
 if(foco?.id==='buscarReservasMGK'){buscar.focus({preventScroll:true});if(seleccion)buscar.setSelectionRange(...seleccion);}
 else if(foco?.id==='filtrarReservasMGK')filtrar.focus({preventScroll:true});
}
async function cargarGruposV15(){
 const panel=el('v15Reservas'),seq=++consultasV15,local=window.localActualMGK?.id;
 if(rolActual!=='admin'){panel.replaceChildren();gruposGuardadosV15=[];return null;}
 if(estadoReservasV242.local!==local){
  estadoReservasV242.local=local;estadoReservasV242.actualizado=null;gruposGuardadosV15=[];reservaAbiertaV15=null;busquedaReservasV242='';filtroReservasV242='';paginaGruposV15=0;panel.replaceChildren();
 }
 estadoReservasV242.cargando=true;estadoReservasV242.error=false;
 if(!panel.childNodes.length)pintarGruposV15();else actualizarLecturaReservasV242();
 const vistaInicial=reservaAbiertaV15;
 const firmaCampos=host=>JSON.stringify([...host.querySelectorAll('.mgk-reserva-detalle input,.mgk-reserva-detalle select,.mgk-reserva-detalle textarea')].map(c=>[c.name,c.value,c.checked]));
 const firmaPanel=firmaCampos(panel),firmaResultado=firmaCampos(el('reservaResultado'));
 const vigente=()=>seq===consultasV15&&rolActual==='admin'&&!window.mgkTransicionSesion&&!window.mgkCambiandoLocal&&window.localActualMGK?.id===local;
 const conservaEdicion=(host,firmaInicial)=>!!host.querySelector('.mgk-editor-reserva,.mgk-envios')||!!host.querySelector('.mgk-reserva-detalle input:focus,.mgk-reserva-detalle select:focus,.mgk-reserva-detalle textarea:focus')||firmaCampos(host)!==firmaInicial;
 try{
  const grupos=await adminV15('listar_todas',{});if(!vigente())return null;
  if(!Array.isArray(grupos))throw Error('Listado no disponible');
  gruposGuardadosV15=grupos;estadoReservasV242.actualizado=new Date();estadoReservasV242.cargando=false;
  if(!conservaEdicion(panel,firmaPanel)&&vistaInicial===reservaAbiertaV15)pintarGruposV15();
  const resultado=el('reservaResultado'),resultadoId=resultado.querySelector('.mgk-reserva-detalle')?.dataset.reserva;
  if(!resultado.hidden&&resultadoId&&!conservaEdicion(resultado,firmaResultado)){const actual=grupos.find(g=>g.id===resultadoId);if(actual)mostrarResultadoReservaV15(actual,'Reserva actualizada');}
  return grupos;
 }catch(e){if(vigente()){estadoReservasV242.error=true;estadoReservasV242.cargando=false;if(!conservaEdicion(panel,firmaPanel)&&vistaInicial===reservaAbiertaV15)pintarGruposV15();}return null;}
 finally{if(seq===consultasV15){estadoReservasV242.cargando=false;actualizarLecturaReservasV242();}}
}
function refrescarReservasAlVolverV242(){
 const panel=el('v15Reservas');
 if(rolActual!=='admin'||document.visibilityState==='hidden'||window.mgkTransicionSesion||window.mgkCambiandoLocal||estadoReservasV242.cargando||reservaAbiertaV15||!panel||panel.closest('[hidden]'))return;
 if(!el('reservaResultado').hidden||document.activeElement?.matches('input,select,textarea'))return;
 if(estadoReservasV242.actualizado&&Date.now()-estadoReservasV242.actualizado.getTime()<1500)return;
 cargarGruposV15();
}
window.addEventListener('focus',refrescarReservasAlVolverV242);
document.addEventListener('visibilitychange',refrescarReservasAlVolverV242);
// Lista completa de la reserva. El nombre escrito al aceptar tiene prioridad
// incluso en la entrada 001, cuyo rótulo administrativo es el del grupo.
function registroInvitadosMGK(g){
 const limpiar=s=>typeof s==='string'?s.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim():'';
 const activas=g.entradas.filter(t=>!t.anulada);
 const registro=activas.filter(t=>t.recepcion_aceptada_en).map(t=>({
  numero:numeroEntradaMGK(t),nombre:limpiar(t.invitado)
 }));
 if(!registro.length)throw Error('Todavía no hay entradas aceptadas en esta reserva.');
 const repeticiones=new Map(),clave=f=>f.nombre.toLocaleLowerCase('es');
 for(const f of registro)if(f.nombre)repeticiones.set(clave(f),(repeticiones.get(clave(f))||0)+1);
 for(const f of registro)f.repetido=repeticiones.get(clave(f))>1;
 const comparar=new Intl.Collator('es',{sensitivity:'base'}).compare;
 registro.sort((a,b)=>Number(!a.nombre)-Number(!b.nombre)||comparar(a.nombre,b.nombre)||(a.numero||0)-(b.numero||0));
 const fecha=g.evento?.fecha?new Date(g.evento.fecha):null;
 return {registro,total:activas.length,local:limpiar(g.evento?.local_nombre)||'MAGGYK',reserva:limpiar(g.nombre),
  fecha:fecha&&Number.isFinite(fecha.getTime())?fecha.toLocaleDateString('es-ES',{timeZone:'Europe/Madrid',day:'2-digit',month:'2-digit',year:'numeric'}):''};
}
function bloqueRegistroMGK(id){
 const bloque=nodoV15('div',undefined,'mgk-registro-pdf');
 const estado=nodoV15('p','Nombres y números de todas las entradas aceptadas.','mgk-ayuda');
 estado.setAttribute('role','status');
 const btn=botonV15('Descargar lista de registrados (PDF)',async()=>{
  const local=window.localActualMGK?.id,usuario=usuarioVistaMGK,revision=revisionSesionMGK;
  const vigente=()=>!!local&&!!usuario&&usuarioVistaMGK===usuario&&revisionSesionMGK===revision&&rolActual==='admin'&&!esPersonalMGK()&&
   !window.mgkCambiandoLocal&&!window.mgkTransicionSesion&&window.localActualMGK?.id===local&&!menu.hidden&&!location.hash&&
   bloque.isConnected&&!bloque.closest('[hidden]')&&bloque.closest('[data-reserva]')?.dataset.reserva===id;
  if(!vigente())return;
  estado.textContent='Actualizando el registro…';
  try{
   const actual=await rpc('mgk_reserva_envios',{p_accion:'ver',p_datos:{grupo:id}});
   if(!vigente())return;
   if(actual?.id!==id||actual.evento?.activo===false||!Array.isArray(actual.entradas))throw Error('La reserva ha cambiado. Vuelve a abrirla.');
   const lista=registroInvitadosMGK(actual);
   const archivo=new Blob([pdfRegistroMGK(lista)],{type:'application/pdf'});
   const partes=[lista.local,'Registro',lista.reserva,lista.fecha.replaceAll('/','-')];
   const nombre=partes.filter(Boolean).map(s=>s.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,55)).join('-')+'.pdf';
   if(!vigente())return;
   if(typeof window.MaggykAndroid?.saveFile==='function')await window.MaggykAndroid.saveFile(archivo,nombre);
   else{
    const url=URL.createObjectURL(archivo),a=document.createElement('a');
    a.href=url;a.download=nombre;document.body.append(a);
    try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
   }
   if(vigente())estado.textContent='PDF preparado con '+lista.registro.length+' de '+cantidadMGK(lista.total,'entrada')+'. Ábrelo para imprimir o compartir.'+(lista.registro.some(f=>f.repetido)?' Hay nombres repetidos resaltados.':'');
  }catch(e){if(vigente())estado.textContent=e.name==='AbortError'?'Descarga cancelada.':e.message||'No se pudo preparar el PDF. Vuelve a intentarlo.';}
 },'mgk-registro-descarga');
 btn.dataset.action='registro-pdf';
 bloque.append(btn,estado);
 return bloque;
}
function tarjetaAdminV15(g){
 const a=nodoV15('article',undefined,'v15-card mgk-reserva-detalle');a.dataset.reserva=g.id;
 const volver=botonV15('Volver a reservas',mostrarListaReservasV15,'secondary mgk-compact-volver');volver.dataset.action='volver-reservas';
 const cabecera=nodoV15('div',undefined,'mgk-compact-detalle-cabecera'),r=resumenReservaV242(g);
 const titulo=nodoV15('div',undefined,'mgk-reservas-detalle-titulo');titulo.append(nodoV15('h3',g.nombre),botonActualizarReservasV242());
 const fecha=g.evento?.fecha?new Date(g.evento.fecha).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid',dateStyle:'medium'})+' · ':'';
 cabecera.append(titulo,nodoV15('p',fecha+cantidadMGK(r.total,'entrada')),sincronizacionReservasV242(true));
 const contadores=nodoV15('div',undefined,'mgk-reservas-contadores');contadores.setAttribute('aria-label','Resumen de entradas activas');
 for(const [nombre,valor]of [['Repartidas',r.repartidas],['Aceptadas',r.aceptadas],['Accesos',r.accesos]]){const c=nodoV15('p');c.append(nodoV15('strong',valor===null?'Sin datos':String(valor)),nodoV15('span',nombre));contadores.append(c);}
 cabecera.append(contadores);
 const esBarra=esBarraMGK(g);
 if(esBarra){
  const precios=new Set(g.entradas.filter(t=>!t.anulada).map(t=>Number(t.precio)));
  cabecera.append(nodoV15('p',rotuloBarraMGK(g)+(precios.size===1?' · '+eurosV15([...precios][0])+' por persona'+(g.iva_tipo?' sin IVA':''):''),'mgk-pago-completo'));
 }
 if([10,21].includes(Number(g.iva_tipo))&&g.base_imponible!=null&&g.importe_iva!=null)cabecera.append(nodoV15('p','Base imponible: '+eurosV15(g.base_imponible)+' · IVA '+g.iva_tipo+' %: '+eurosV15(g.importe_iva)+' · Total con IVA: '+eurosV15(g.total),'mgk-reserva-iva'));
 const saldo=nodoV15('p',Number(g.pendiente)>0?'PENDIENTE '+eurosV15(g.pendiente)+' · acceso permitido · NO ENTREGAR VALES':'PAGO COMPLETO · ENTREGAR VALES',Number(g.pendiente)>0?'mgk-pago-pendiente':'mgk-pago-completo');
 if(esBarra)saldo.textContent=Number(g.pendiente)>0?'PENDIENTE '+eurosV15(g.pendiente)+' · Acceso permitido. Entrega los pases al completar el pago.':'PAGO COMPLETO · Entrega los pases de barra libre';
 const accionesCabecera=nodoV15('div',undefined,'mgk-reserva-acciones-cabecera');
 const modificar=botonV15('Modificar',async()=>{
  if(typeof window.abrirEditorReservaMGK!=='function')throw Error('Actualiza la aplicación para modificar reservas.');
  await window.abrirEditorReservaMGK(g,a);
 },'secondary mgk-modificar-reserva');modificar.dataset.action='modificar-reserva';modificar.setAttribute('aria-label','Modificar reserva '+g.nombre);
 const envios=botonV15('Entradas',async()=>{if(typeof window.abrirEstadoEnviosMGK!=='function')throw Error('Actualiza la aplicación para ver el estado de envíos.');await window.abrirEstadoEnviosMGK(g,a);},'secondary mgk-estado-envios');envios.dataset.action='estado-envios';envios.setAttribute('aria-label','Estado de envíos de '+g.nombre);
 accionesCabecera.append(volver,modificar,envios);a.append(accionesCabecera,cabecera,saldo);
 const tabs=nodoV15('div',undefined,'mgk-compact-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Opciones de la reserva');a.append(tabs);
 const paneles={},botones={},identificador='mgk-reserva-tab-'+(++detalleNumeroV15);
 function seleccionar(clave,enfocar=false){
  if(!paneles[clave])clave='enviar';pestanasReservaV15.set(g.id,clave);
  for(const k of Object.keys(paneles)){const activa=k===clave;paneles[k].hidden=!activa;botones[k].setAttribute('aria-selected',String(activa));botones[k].tabIndex=activa?0:-1;}
  if(enfocar)botones[clave].focus();
 }
 for(const [clave,titulo] of [['enviar','Enviar'],['cobrar','Cobrar'],['imprimir','Imprimir'],['mas','Más']]){
  const b=nodoV15('button',titulo);b.type='button';b.dataset.tab=clave;b.id=identificador+'-'+clave;b.setAttribute('role','tab');b.setAttribute('aria-controls',b.id+'-panel');
  const panel=nodoV15('div',undefined,'mgk-compact-tabpanel');panel.id=b.id+'-panel';panel.dataset.panel=clave;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);
  botones[clave]=b;paneles[clave]=panel;tabs.append(b);a.append(panel);b.onclick=()=>seleccionar(clave);
  b.onkeydown=e=>{const claves=Object.keys(botones),i=claves.indexOf(clave);let siguiente;if(e.key==='ArrowRight')siguiente=claves[(i+1)%claves.length];else if(e.key==='ArrowLeft')siguiente=claves[(i+claves.length-1)%claves.length];else if(e.key==='Home')siguiente=claves[0];else if(e.key==='End')siguiente=claves[claves.length-1];if(siguiente){e.preventDefault();seleccionar(siguiente,true);}};
 }
 const {enviar,cobrar,imprimir,mas}=paneles;
 cobrar.append(nodoV15('p',([10,21].includes(Number(g.iva_tipo))?'Total con IVA ':'Total ')+eurosV15(g.total)+' · Recibido '+eurosV15(g.abonado),'mgk-compact-total'));
 // One durable attempt per account/local/reservation. A lost response keeps
 // that exact request, including its amount and financial snapshot, locked.
 const usuarioCobro=typeof usuarioVistaMGK==='undefined'?'':usuarioVistaMGK,localCobro=window.localActualMGK?.id;
 const revisionCobro=typeof revisionSesionMGK==='undefined'?0:revisionSesionMGK;
 const claveCobro=claveAlmacenV19('mgk_cobro_v243_'+usuarioCobro+'_'+g.id);
 const cobrosPendientes=window.mgkCobrosPendientesV243||(window.mgkCobrosPendientesV243=new Map());
 if(!cobrosPendientes.has(claveCobro))cobrosPendientes.set(claveCobro,{intento:null,enCurso:false,ultimo:''});
 const cobro=cobrosPendientes.get(claveCobro);
 const contextoCobro=()=>rolActual==='admin'&&!window.mgkTransicionSesion&&!window.mgkCambiandoLocal&&window.localActualMGK?.id===localCobro&&
  (typeof usuarioVistaMGK==='undefined'?'':usuarioVistaMGK)===usuarioCobro&&(typeof revisionSesionMGK==='undefined'?0:revisionSesionMGK)===revisionCobro;
 if(!cobro.intento){
  try{
   const guardado=JSON.parse(localStorage.getItem(claveCobro)||'null');
   if(guardado?.datos?.grupo===g.id&&uuidV15(guardado.datos.solicitud))cobro.intento=guardado;
   // Preserve interrupted payments from the previous app as well. A server
   // acknowledgment is required before removing any of these legacy UUIDs.
   if(!cobro.intento){
    const prefijo=claveAlmacenV19('mgk_v15_pago_'+g.id+'_');
    for(let i=0;i<localStorage.length;i++){
     const key=localStorage.key(i);if(!key?.startsWith(prefijo))continue;
     const partes=/^([0-9]+(?:\.[0-9]+)?)_(efectivo|tarjeta|transferencia|otro)$/.exec(key.slice(prefijo.length)),solicitud=localStorage.getItem(key);
     if(partes&&uuidV15(solicitud)){cobro.intento={datos:{grupo:g.id,solicitud,importe:Number(partes[1]),metodo:partes[2],total_esperado:Number(g.total),abonado_esperado:Number(g.abonado)},claveAnterior:key};break;}
    }
   }
  }catch{}
 }
 const estadoCobro=nodoV15('p',cobro.ultimo);estadoCobro.dataset.cobroEstado='';estadoCobro.setAttribute('role','status');estadoCobro.setAttribute('aria-live','polite');
 a._mgkCobroClave=claveCobro;
 const cobroVisible=()=>[...document.querySelectorAll('.mgk-reserva-detalle')].some(t=>t._mgkCobroClave===claveCobro&&t.querySelector('[data-panel="cobrar"]')&&!t.querySelector('[data-panel="cobrar"]').closest('[hidden]'));
 if(Number(g.pendiente)>0||cobro.intento){
  const label=nodoV15('label','Importe recibido (€)'),importe=document.createElement('input');
  importe.type='number';importe.min='0.01';importe.max=String(g.pendiente);importe.step='0.01';importe.value=String(g.pendiente);label.append(importe);
  const metodo=document.createElement('select');for(const x of ['efectivo','tarjeta','transferencia','otro'])metodo.append(new Option(x,x));
  const metodoLabel=nodoV15('label','Método de pago');metodoLabel.append(metodo);
  const resumenIntento=nodoV15('p');resumenIntento.dataset.cobroIntento='';
  const confirmar=nodoV15('button','Confirmar pago recibido','secondary'),comprobar=nodoV15('button','Comprobar este cobro','secondary');confirmar.type=comprobar.type='button';
  confirmar.dataset.action='confirmar-cobro';comprobar.dataset.action='comprobar-cobro';
  const informarCobro=(texto,error=false)=>{estadoCobro.textContent=texto;estadoCobro.setAttribute('role',error?'alert':'status');};
  function controlesCobro(){
   if(cobro.intento){importe.value=String(cobro.intento.datos.importe);metodo.value=cobro.intento.datos.metodo;}
   label.hidden=metodoLabel.hidden=!!cobro.intento;resumenIntento.hidden=!cobro.intento;
   resumenIntento.textContent=cobro.intento?eurosV15(cobro.intento.datos.importe)+' · '+cobro.intento.datos.metodo:'';
   importe.disabled=metodo.disabled=!!cobro.intento||cobro.enCurso;
   confirmar.disabled=cobro.enCurso||(!cobro.intento&&Number(g.pendiente)<=0);comprobar.disabled=cobro.enCurso;comprobar.hidden=!cobro.intento;
   confirmar.textContent=cobro.enCurso?'Comprobando cobro…':cobro.intento?'Reintentar este mismo cobro':'Confirmar pago recibido';
   if(cobro.intento&&cobro.ultimo)informarCobro(cobro.ultimo);
   else if(cobro.intento&&!estadoCobro.textContent)informarCobro('Cobro sin confirmar. Comprueba su estado.');
  }
  a._mgkCobroActualizar=controlesCobro;
  function avisarControlesCobro(){for(const tarjeta of document.querySelectorAll('.mgk-reserva-detalle'))if(tarjeta._mgkCobroClave===claveCobro)tarjeta._mgkCobroActualizar?.();}
  async function resolverCobro(accion){
   if(cobro.enCurso||!a.isConnected)return;
   try{
    if(!contextoCobro())throw Error('La sesión cambió. Abre de nuevo la reserva.');
    if(!cobro.intento){
     if(accion!=='registrar')return;
     const n=Number(importe.value);if(!Number.isFinite(n)||n<=0||n>Number(g.pendiente)||Math.abs(n*100-Math.round(n*100))>1e-6)throw Error('Importe inválido');
     if(!confirm('¿Confirmas que '+nombreNegocioMGK(g.evento)+' ha recibido '+eurosV15(n)+' de '+g.nombre+'? No realiza ningún cargo bancario.'))return;
     const intento={datos:{grupo:g.id,solicitud:crypto.randomUUID(),importe:n,metodo:metodo.value,total_esperado:Number(g.total),abonado_esperado:Number(g.abonado)}};
     try{localStorage.setItem(claveCobro,JSON.stringify(intento));}catch{throw Error('No se pudo guardar el intento en este móvil. Habilita el almacenamiento y vuelve a intentarlo.');}
     cobro.intento=intento;cobro.ultimo='';
    }
    const intento=cobro.intento,d=intento.datos;
    // Imported legacy attempts also need their exact financial snapshot saved
    // before contacting the server; reconstructing it after a lost response
    // would change the payload of the same request UUID on app restart.
    try{localStorage.setItem(claveCobro,JSON.stringify(intento));}catch{throw Error('No se pudo conservar el intento. Habilita el almacenamiento y vuelve a comprobarlo.');}
    cobro.enCurso=true;cobro.ultimo='';aviso('');avisarControlesCobro();informarCobro(accion==='consultar'?'Comprobando cobro…':'Registrando pago…');
    let espera,respuesta;
    try{respuesta=await Promise.race([rpc('mgk_reserva_cobrar',{p_accion:accion,p_datos:{...d}}),new Promise((_,rechazar)=>{espera=setTimeout(()=>rechazar(Error('La comprobación está tardando demasiado.')),20000);})]);}
    finally{clearTimeout(espera);}
    if(!contextoCobro())return;
    if(!respuesta||respuesta.solicitud!==d.solicitud||respuesta.grupo!==g.id||Number(respuesta.importe)!==Number(d.importe)||respuesta.metodo!==d.metodo||!['registrado','revisar','sin_confirmar'].includes(respuesta.estado))throw Error('No se recibió una confirmación válida del cobro.');
    if(respuesta.estado==='sin_confirmar'){cobro.ultimo='Aún no consta. Reintenta este mismo cobro.';informarCobro(cobro.ultimo);return;}
    const actual=respuesta.reserva;
    if(!actual||!uuidV15(actual.id)||(respuesta.disponible!==false&&actual.id!==g.id)||!Array.isArray(actual.entradas)||!Number.isFinite(Number(actual.total))||!Number.isFinite(Number(actual.abonado)))throw Error('No se pudo comprobar el saldo actualizado.');
    cobro.intento=null;cobro.ultimo=respuesta.estado==='registrado'?'Registrado: '+eurosV15(d.importe)+' · '+d.metodo+'.':respuesta.disponible===false?'Reserva no disponible. Este intento no ha añadido ningún pago.':'Saldo cambiado: no se añadió ningún pago. Revisa lo recibido.';
    try{localStorage.removeItem(claveCobro);if(intento.claveAnterior)localStorage.removeItem(intento.claveAnterior);}catch{}
    if(respuesta.disponible===false)gruposGuardadosV15=gruposGuardadosV15.filter(x=>x.id!==g.id);
    else {const i=gruposGuardadosV15.findIndex(x=>x.id===g.id);if(i>=0)gruposGuardadosV15[i]=actual;}
    // Replace the stale payment form immediately, before any auxiliary list or
    // door refresh. A failed refresh must never turn a confirmed receipt into
    // an apparent failure that invites a second payment.
    for(const tarjeta of [...document.querySelectorAll('.mgk-reserva-detalle')]){
     if(tarjeta._mgkCobroClave!==claveCobro||tarjeta.matches('.mgk-editor-reserva,.mgk-envios'))continue;
     if(respuesta.disponible===false){tarjeta.querySelector('[data-panel="cobrar"]').replaceChildren(nodoV15('p',cobro.ultimo),nodoV15('p','Vuelve a la lista para consultar la reserva actual.'));}
     else tarjeta.replaceWith(tarjetaAdminV15(actual));
    }
    aviso(cobroVisible()?'':cobro.ultimo);
    // These reads report their own connection state; the receipt above is final.
    if(respuesta.disponible!==false)Promise.resolve(cargarGruposV15()).catch(()=>{});
    if(typeof cargarAforoV15==='function')Promise.resolve(cargarAforoV15()).catch(()=>{});
   }catch(e){if(contextoCobro()){const mensaje=cobro.intento?(/incompatible|permiso|autorizada|Solo el jefe|inválidos|almacenamiento/.test(e.message||'')?e.message:'Sin confirmación. Comprueba el cobro o reintenta el mismo importe.'):(e.message||'Conexión interrumpida');cobro.ultimo=mensaje;informarCobro(mensaje,true);if(!cobroVisible())aviso(mensaje);}}
   finally{cobro.enCurso=false;if(contextoCobro())avisarControlesCobro();}
  }
  confirmar.onclick=()=>resolverCobro('registrar');comprobar.onclick=()=>resolverCobro('consultar');
  cobrar.append(label,metodoLabel,resumenIntento,confirmar,comprobar,estadoCobro);controlesCobro();
 }else cobrar.append(nodoV15('p',esBarra?'Pago completo. Puedes entregar los pases de barra libre.':'Pago completo: puedes entregar los vales.'),estadoCobro);
 const u=linkV15('grupo',g.token);
 const responsable=g.entradas.find(t=>t.responsable&&!t.anulada);
 if(responsable){enviar.append(nodoV15('p',(Number(g.seguimiento_version)>=240?'Entrada 001 · Responsable incluido · ':'Responsable incluido · ')+tipoV15(responsable),'mgk-pago-completo'));}
 else {const posibles=g.entradas.filter(t=>!t.anulada&&!t.utilizada&&t.envio==='pendiente');if(posibles.length){const l=nodoV15('label','Identificar responsable (reserva existente)'),sel=document.createElement('select');for(const t of posibles)sel.append(new Option(tituloEntradaMGK(t,g)+' · '+tipoV15(t),t.id));l.append(sel);mas.append(l,botonV15('Asignar entrada al responsable',async()=>{if(!confirm('¿Reservar esta entrada para '+g.nombre+'? No cambia el total ni el precio.'))return;const x=await adminV15('asignar_responsable',{grupo:g.id,entrada:sel.value});mostrarResultadoReservaV15(x,'Responsable identificado');await cargarGruposV15();}));}}

 enviar.append(nodoV15('p','Envía este enlace únicamente al responsable de la reserva. Contiene todas las entradas individuales.'));
 const individual=Number(r.total)===1,paquete=individual?'la entrada':'las '+r.total+' entradas';
 const instruccionesPaquete=individual?'Abre el enlace para ver tu entrada.\n':Number(g.seguimiento_version)>=240?'Tu entrada 001, de responsable, está incluida en el total. Quédate con ella y reparte un enlace distinto a cada invitado. Cada persona debe abrir su enlace y pulsar «Aceptar mi entrada».\n':'Reparte las entradas individualmente desde tu enlace privado:\n';
 const aWA=whatsappV15(nombreNegocioMGK(g.evento)+' · '+g.nombre+'\n'+instruccionesPaquete+u);aWA.textContent='Enviar '+paquete+' por WhatsApp';enviar.append(aWA);
 const igEstado=nodoV15('div');igEstado.setAttribute('role','status');
 enviar.append(botonV15('Enviar '+paquete+' por Instagram',async()=>{try{await copiarInstagramV16(nombreNegocioMGK(g.evento)+' · '+g.nombre+'\n'+(individual?'Tu entrada. ':'Tus '+r.total+' entradas. ')+instruccionesPaquete+u);enlaceInstagramV16(igEstado);}catch(e){igEstado.textContent=e.message;}},'instagram-mgk'),igEstado);
 const ver=nodoV15('a','Ver '+paquete+' QR','mgk-compact-enlace');ver.href=u;ver.target='_blank';ver.rel='noopener noreferrer';enviar.append(ver);
 const recuperables=g.entradas.filter(t=>!t.responsable&&t.envio==='confirmado'&&!t.anulada&&!t.utilizada&&uuidV15(t.invitacion));
 if(recuperables.length&&Number(g.seguimiento_version||0)<240){
  const recuperar=nodoV15('details'),titulo=nodoV15('summary','Recuperar enlace de una entrada (solo jefe)');recuperar.append(titulo,nodoV15('p','Úsalo solo si un envío quedó interrumpido. El código QR no cambia y sigue permitiendo un solo acceso.'));
  const sel=document.createElement('select');sel.setAttribute('aria-label','Entrada que recuperar');for(const t of recuperables){const o=document.createElement('option');o.value=t.invitacion;o.textContent=tituloEntradaMGK(t,g);sel.append(o);}
  recuperar.append(sel,botonV15('Recuperar enlace seleccionado',async()=>{if(rolActual!=='admin')throw Error('Solo administración');const t=recuperables.find(x=>x.invitacion===sel.value);if(!t)return;if(!confirm('¿Recuperar '+tituloEntradaMGK(t,g)+'? No se creará otro QR.'))return;location.href=linkV15('entrada',t.invitacion);}));
  mas.append(recuperar);
 }
 const validas=g.entradas.filter(t=>!t.anulada);
 const copas=validas.filter(esCopaV16).reduce((n,t)=>n+Number(t.consumiciones),0),bebidas=validas.filter(t=>!esCopaV16(t)).reduce((n,t)=>n+Number(t.consumiciones),0);
 if(esBarra)imprimir.append(nodoV15('p',rotuloBarraMGK(g)+' · '+validas.length+(validas.length===1?' pase':' pases')),
  nodoV15('p',Number(g.pendiente)>0?'Puedes imprimir los pases. Entrégalos cuando se complete el pago.':'Un pase por persona, sin vales individuales.'));
 else imprimir.append(nodoV15('p',Number(g.pendiente)>0?'Puedes imprimir y preparar los vales, pero NO entregarlos hasta cobrar todo.':'Pago completo: puedes entregar los vales.'),nodoV15('p',cantidadMGK(copas,'vale')+' de copa · '+cantidadMGK(bebidas,'vale')+' de cerveza, tinto de verano o refresco · Total '+cantidadMGK(copas+bebidas,'vale')));
 const paraImprimir=consumosParaImprimirMGK(g),imprimibles=paraImprimir.length,numeros=g.entradas.every(numeroEntradaMGK)?paraImprimir.map(x=>x.persona):paraImprimir.map((_,i)=>i+1);
 const desde=document.createElement('input'),cantidad=document.createElement('input');desde.type=cantidad.type='number';desde.min=String(numeros[0]||1);cantidad.min='1';desde.max=String(numeros.at(-1)||1);cantidad.max=String(imprimibles);desde.step=cantidad.step='1';desde.value=String(numeros[0]||1);cantidad.value=String(imprimibles);
 const ld=nodoV15('label','Desde el ticket número');ld.append(desde);const lc=nodoV15('label','Cuántos tickets de persona imprimir');lc.append(cantidad);
 desde.oninput=()=>{const inicio=numeros.indexOf(Number(desde.value)),max=inicio<0?0:imprimibles-inicio;cantidad.max=String(max);if(Number(cantidad.value)>max)cantidad.value=String(max);else if(max>0&&Number(cantidad.value)<1)cantidad.value='1';};
 const rango=nodoV15('div',undefined,'mgk-compact-rango');rango.append(ld,lc);
 const formato=nodoV15('label','Qué imprimir'),contenido=nodoV15('select');
 contenido.name='contenidoImpresion';
 contenido.append(new Option(esBarra?'Barra libre + ropero':'Consumiciones + ropero','completo'),new Option(esBarra?'Solo barra libre':'Solo consumiciones','consumos'),new Option('Solo ropero','ropero'));
 formato.append(contenido);
 const detalleImpresion=nodoV15('p','','mgk-ayuda');
 detalleImpresion.setAttribute('aria-live','polite');
 const actualizarImpresion=()=>{
  const n=Number(cantidad.value),inicio=numeros.indexOf(Number(desde.value));
  const valido=inicio>=0&&Number.isInteger(n)&&n>0&&n<=imprimibles-inicio;
  detalleImpresion.textContent=!valido?'Revisa el número de entrada y la cantidad.':contenido.value==='consumos'?(esBarra?'Solo pases de barra libre, sin resguardos de ropero.':'Solo vales de bebida, sin resguardos de ropero.'):
    'Ropero · '+n+' para clientes + '+n+' para el personal. Cada pareja lleva el mismo número y referencia.';
 };
 for(const control of [desde,cantidad])control.addEventListener('input',actualizarImpresion);
 contenido.onchange=actualizarImpresion;actualizarImpresion();
 const preparar=modo=>imprimirConsumosV15(g,modo,Number(desde.value),Number(cantidad.value),contenido.value);
 imprimir.append(rango,formato,detalleImpresion,botonV15('Imprimir tickets (sin QR)',()=>preparar('imprimir')),
 botonV15('Guardar tickets en PDF',()=>preparar('pdf')));
 imprimir.append(bloqueRegistroMGK(g.id));
 const eliminar=botonV15('Eliminar reserva',async()=>{
  if(rolActual!=='admin')throw Error('Solo administración');
  if(!confirm('¿Eliminar la reserva '+g.nombre+'? Sus entradas quedarán anuladas y no podrán utilizarse. Los pagos y accesos se conservan; no se realiza ningún reembolso automático.'))return;
  await adminV15('cancelar',{grupo:g.id,confirmar:'ELIMINAR'});
  gruposGuardadosV15=gruposGuardadosV15.filter(x=>x.id!==g.id);pestanasReservaV15.delete(g.id);mostrarListaReservasV15();
  await cargarEventos();aviso('Reserva eliminada de la lista. Entradas anuladas e historial conservado.');
 },'secondary mgk-compact-eliminar');
 mas.append(eliminar);seleccionar(pestanasReservaV15.get(g.id)||'enviar');
 return a;
}
fg.addEventListener('submit',async e=>{
 e.preventDefault();const boton=el('generarReserva'),estado=el('estadoGeneracion'),resultado=el('reservaResultado');
 if(boton.disabled)return;
 const informar=(msg,error=false)=>{estado.textContent=msg;estado.style.color=error?'#ffb4b4':'#c6f4ce';estado.setAttribute('role',error?'alert':'status');if(error)estado.focus();};
 try{
  if(rolActual!=='admin')throw Error('Entra como jefe para crear reservas.');
  resumenGrupo();
  const f=new FormData(fg),personas=Number(f.get('personas')),barra=f.has('barra_libre');
  const datos={fecha:String(f.get('fecha')),inicio:String(f.get('inicio')),fin:String(f.get('fin')),nombre:String(f.get('nombre')).trim()};
  if(!datos.nombre||datos.nombre.length>120)throw Error('Escribe el nombre de la reserva.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha))throw Error('Selecciona la fecha de la reserva.');
  if(!Number.isInteger(personas)||personas<1||personas>100)throw Error('Introduce entre 1 y 100 personas.');
  const horario=minutosEventoMGK(datos.inicio,datos.fin,datos.fecha);
  if(!Number.isFinite(horario))throw Error('Revisa el horario del evento. La hora debe existir en Madrid para esa fecha.');
  const importe=campo=>{
   const valor=f.get(campo),n=Number(valor);
   if(valor==null||!String(valor).trim()||!Number.isFinite(n)||n<0||Math.abs(n*100-Math.round(n*100))>1e-6)throw Error('Revisa los importes de la reserva.');
   return n;
  };
  if(barra){
   const minutos=Number(f.get('barra_libre_minutos'));
   if(!Number.isInteger(minutos)||minutos<1||minutos>horario)throw Error('La duración de la barra libre debe estar dentro del horario del evento.');
   Object.assign(datos,{personas,barra_libre_minutos:minutos,precio_barra_libre:importe('precio_barra_libre'),anticipo:importe('anticipo')});
   if(datos.precio_barra_libre>10000)throw Error('Revisa el precio de la barra libre.');
  }else{
   const copas=Number(f.get('mixto')),bebidas=personas-copas;
   const responsable=['copas','bebidas'].includes(f.get('responsable_tipo'))?f.get('responsable_tipo'):(copas>0?'copas':'bebidas');
   if((responsable==='copas'&&copas===0)||(responsable==='bebidas'&&bebidas===0))throw Error('Selecciona una oferta disponible para el responsable.');
   if(!Number.isInteger(copas)||copas<0||copas>personas)throw Error('Revisa el reparto de entradas.');
   Object.assign(datos,{copas,bebidas,responsable_tipo:responsable,num_copas:copas>0?Number(f.get('num_copas')):3,num_bebidas:bebidas>0?Number(f.get('num_bebidas')):2,
    precio_copas:copas>0?importe('pc'):0,precio_bebidas:bebidas>0?importe('pr'):0,anticipo:importe('anticipo'),ropero:false});
   if(![1,2,3].includes(datos.num_copas)||![1,2,3].includes(datos.num_bebidas))throw Error('Selecciona de 1 a 3 consumiciones por persona.');
  }
  // El servidor aplica IVA solo si se envía el campo con un porcentaje válido.
  const iva=f.get('iva_tipo');
  if(iva!==null&&iva!==''){
   if(!['10','21'].includes(iva))throw Error('Tipo de IVA no válido.');
   datos.iva_tipo=Number(iva);
  }
  const baseCentimos=baseReservaCentimosMGK(fg.elements);
  const total=totalReservaIvaMGK(baseCentimos,datos.iva_tipo)/100;
  if(datos.anticipo>total+1e-6)throw Error('El importe recibido no puede superar el total.');
  boton.disabled=true;boton.textContent='GENERANDO…';informar('Guardando '+cantidadMGK(personas,'entrada')+' y preparando consumiciones…');
  const k='mgk_v15_grupo_'+JSON.stringify(datos);
  const g=await adminV15(barra?'crear_barra':'crear_fecha',{...datos,solicitud:claveV15(k)});
  if(!g||!uuidV15(g.token)||!Array.isArray(g.entradas)||g.entradas.length!==personas||(barra&&g.barra_libre_minutos!==datos.barra_libre_minutos))throw Error('No se pudo confirmar la creación. Revisa Reservas guardadas antes de repetir.');
  mostrarResultadoReservaV15(g,'Reserva creada correctamente');
  borrarClaveV15(k);fg.reset();resumenGrupo();
  informar(cantidadMGK(personas,'QR guardado','QR guardados')+'. Ya puedes '+(personas===1?'enviarlo':'enviarlos')+' e imprimir las consumiciones y los resguardos de ropero.');
  aviso('Reserva creada · '+cantidadMGK(g.entradas.length,'QR guardado','QR guardados')+'.');
  try{await cargarEventos();if(g.evento?.id){el('eventos').value=g.evento.id;await cargarAforoV15();}}catch{}
  resultado.scrollIntoView?.({behavior:'smooth',block:'start'});
 }catch(err){informar(err?.message||'No se pudo crear la reserva. Comprueba la conexión e inténtalo de nuevo.',true);}
 finally{boton.disabled=false;boton.textContent='GENERAR ENTRADAS QR';}
});
const cargarEventosAnteriorV15=cargarEventos;
cargarEventos=async()=>{await cargarEventosAnteriorV15();await Promise.all([cargarGruposV15(),cargarAforoV15()]);};
el('recargar').onclick=cargarEventos;
el('eventos').addEventListener('change',()=>{el('v15Puerta').replaceChildren();aviso('');cargarGruposV15();cargarAforoV15();});
const abrirGrupoAnteriorV15=el('abrirGrupo').onclick;
el('abrirGrupo').onclick=()=>{abrirGrupoAnteriorV15();if(!el('grupo').hidden){lote=[];el('enlacesGrupo').replaceChildren();el('listaGrupo').replaceChildren();el('imprimirGrupo').hidden=true;fg.hidden=false;el('v15Reservas').hidden=false;cargarGruposV15();}};
const rosaAnteriorV15=el('recuperarRosa').onclick;
el('recuperarRosa').onclick=async()=>{await rosaAnteriorV15();fg.hidden=true;el('v15Reservas').hidden=true;};
// Puerta: detección automática y resumen por reserva.
let ultimoAccesoMGK=null,seqPuertaMGK=0,paginaPuertaV15=0,resumenPuertaV15=[];
let turnoCamaraPuertaMGK=0,abriendoCamaraPuertaMGK=false,parandoCamaraPuertaMGK=null;
function contextoPuertaMGK(){
 const revision=revisionSesionMGK,usuario=usuarioVistaMGK,local=window.localActualMGK?.id,rol=rolActual;
 return ()=>!window.mgkTransicionSesion&&!window.mgkCambiandoLocal&&!menu.hidden&&revision===revisionSesionMGK&&usuario===usuarioVistaMGK&&local===window.localActualMGK?.id&&rol===rolActual&&['admin','portero'].includes(rolActual);
}
function controlesPuertaMGK(){
 const bloqueado=ocupado||!!lector||abriendoCamaraPuertaMGK||!!parandoCamaraPuertaMGK||!!window.mgkTransicionSesion||!!window.mgkCambiandoLocal;
 el('camara').disabled=bloqueado;
 for(const control of el('validar').querySelectorAll('input,button'))control.disabled=bloqueado;
}
const detenerPuertaAnteriorMGK=detener;
detener=async function(){
 ++turnoCamaraPuertaMGK;
 if(parandoCamaraPuertaMGK)return parandoCamaraPuertaMGK;
 const parada=detenerPuertaAnteriorMGK();parandoCamaraPuertaMGK=parada;controlesPuertaMGK();
 try{await parada;}finally{if(parandoCamaraPuertaMGK===parada)parandoCamaraPuertaMGK=null;controlesPuertaMGK();}
};
el('parar').onclick=detener;
el('camara').onclick=async()=>{
 if(ocupado||lector||abriendoCamaraPuertaMGK||parandoCamaraPuertaMGK||el('puerta').hidden)return;
 const vigente=contextoPuertaMGK();if(!vigente())return;
 const turno=++turnoCamaraPuertaMGK;let camara=null,lecturaTomada=false;
 abriendoCamaraPuertaMGK=true;controlesPuertaMGK();
 el('v15Puerta').replaceChildren();el('v15Puerta').dataset.state='esperando';aviso('');
 try{
  camara=new Html5Qrcode('lector');lector=camara;
  await camara.start({facingMode:'environment'},{fps:8,qrbox:220},async codigo=>{
   // Reclama la primera lectura antes de esperar a la cámara o a la red.
   if(lecturaTomada||turno!==turnoCamaraPuertaMGK||!vigente()||el('puerta').hidden||ocupado)return;
   lecturaTomada=true;el('codigo').value=codigo;
   const validacion=validar(codigo);
   await detener();await validacion;
  },()=>{});
  if(turno!==turnoCamaraPuertaMGK||!vigente()||el('puerta').hidden){
   try{await camara.stop();camara.clear();}catch{}
   if(lector===camara)lector=null;
  }else el('parar').hidden=false;
 }catch(e){
  if(lector===camara)lector=null;
  if(vigente()&&turno===turnoCamaraPuertaMGK){el('parar').hidden=true;aviso('No se pudo abrir la cámara. Introduce el código manualmente.');}
 }finally{abriendoCamaraPuertaMGK=false;controlesPuertaMGK();}
};
const claveOcultasMGK='mgk_puerta_completadas_v1';
let ocultasMGK={};try{ocultasMGK=JSON.parse(localStorage.getItem(claveOcultasMGK)||'{}')||{};}catch{}
function guardarOcultasMGK(){try{localStorage.setItem(claveOcultasMGK,JSON.stringify(ocultasMGK));}catch{}}
function pintarAforoV15(){
 const lista=el('puertaReservasMGK');if(!lista)return;
 lista.classList.add('mgk-compact-puerta-lista');
 const tam=rolActual==='admin'?2:tamPaginaV15;
 const visibles=resumenPuertaV15.filter(r=>!(ocultasMGK[r.id]&&Number(r.accesos)>=Number(r.total)&&Number(r.total)>0));
 const ocultas=resumenPuertaV15.length-visibles.length;
 paginaPuertaV15=Math.max(0,Math.min(paginaPuertaV15,Math.ceil(visibles.length/tam)-1));
 const cabecera=nodoV15('div',undefined,'mgk-compact-lista-cabecera');
 const actualizar=botonV15('Actualizar',async()=>cargarAforoV15());actualizar.id='actualizarPuertaCompacta';
 cabecera.append(nodoV15('h3','Reservas de puerta'),nodoV15('span',String(visibles.length)),actualizar);lista.replaceChildren(cabecera);
 for(const r of visibles.slice(paginaPuertaV15*tam,(paginaPuertaV15+1)*tam)){
  const completo=Number(r.accesos)>=Number(r.total)&&Number(r.total)>0;
  const a=nodoV15('article',undefined,'mgk-reserva-puerta mgk-compact-puerta-reserva');a.dataset.completa=String(completo);a.dataset.reserva=r.id;
  const fila=nodoV15('div',undefined,'mgk-compact-puerta-fila');fila.append(nodoV15('h3',r.reserva),nodoV15('strong',r.accesos+' / '+cantidadMGK(r.total,'persona')));
  const estadoFila=nodoV15('div',undefined,'mgk-compact-puerta-estado-fila'),estadoInfo=nodoV15('div',undefined,'mgk-compact-puerta-estado-info');
  estadoInfo.append(nodoV15('p',completo?'COMPLETA':r.total-r.accesos===1?'PENDIENTE: 1':'PENDIENTES: '+Math.max(0,r.total-r.accesos),'mgk-compact-puerta-pendientes'));
  const pago=nodoV15('p',r.pendiente==null?'Pago sin confirmar · NO ENTREGAR VALES NI PASES':Number(r.pendiente)>0?'Pendiente '+eurosV15(r.pendiente)+' · NO ENTREGAR VALES NI PASES':'PAGO COMPLETO · Consulta la oferta al escanear el QR');pago.className=Number(r.pendiente)>0||r.pendiente==null?'mgk-pago-pendiente':'mgk-pago-completo';estadoInfo.append(pago);estadoFila.append(estadoInfo);
  if(completo){const btn=botonV15('Retirar',async()=>{if(!confirm('¿Retirar esta reserva completa de la lista de este móvil? No se borrarán los accesos ni los pagos.'))return;ocultasMGK[r.id]=true;guardarOcultasMGK();pintarAforoV15();await cargarAforoV15();},'secondary mgk-compact-retirar');btn.setAttribute('aria-label','Retirar de puerta la reserva '+r.reserva);estadoFila.append(btn);}
  a.append(fila,estadoFila);
  lista.append(a);
 }
 if(!visibles.length)lista.append(nodoV15('p',ocultas?'Todas las reservas completas están retiradas de este móvil.':'No hay reservas activas.'));
 lista.append(paginacionV15(visibles.length,paginaPuertaV15,p=>{paginaPuertaV15=p;pintarAforoV15();},'puerta',tam));
 if(ocultas)lista.append(botonV15('Mostrar reservas retiradas ('+ocultas+')',async()=>{ocultasMGK={};guardarOcultasMGK();pintarAforoV15();await cargarAforoV15();},'secondary mgk-compact-restaurar'));
}
async function cargarAforoV15(){
 const v=el('v15Aforo'),lista=el('puertaReservasMGK');if(!v||!lista||!['admin','portero'].includes(rolActual)||el('puerta').hidden)return;
 const seq=++seqPuertaMGK,vigente=contextoPuertaMGK();
 try{
  const datos=await rpc('mgk_puerta_reservas');if(seq!==seqPuertaMGK||!vigente()||el('puerta').hidden)return;
  if(!Array.isArray(datos))throw Error('Resumen no disponible');
  v.textContent='Cada QR cuenta una entrada. El pago se revisa aparte.';
  resumenPuertaV15=datos;pintarAforoV15();
 }catch(e){if(seq===seqPuertaMGK&&vigente()&&!el('puerta').hidden)v.textContent='No se pudo actualizar el resumen. Escanea con conexión.';}
}
// Solo se muestra la oferta devuelta al registrar este acceso. Leer la
// entrada no canjea consumiciones ni requiere una segunda consulta.
function valesPuertaMGK(r){
 const saldo=typeof r.pendiente==='number'||(typeof r.pendiente==='string'&&r.pendiente.trim()!=='')?Number(r.pendiente):NaN;
 const pagado=saldo===0&&(r.pago_confirmado===true||r.pago_confirmado===undefined);
 const n=r.restantes,confirmado=Number.isSafeInteger(n)&&n>=0;
 const tipo=r.tipo_consumo==='copas'?'copas':r.tipo_consumo==='bebidas'?'bebidas':'general';
 const unidad=tipo==='copas'?(n===1?'COPA':'COPAS'):tipo==='bebidas'?(n===1?'BEBIDA':'BEBIDAS'):(n===1?'CONSUMICIÓN':'CONSUMICIONES');
 const panel=nodoV15('div',undefined,'mgk-vales-puerta');
 if(esBarraMGK(r)){
  const vencida=r.barra_estado==='finalizada';
  panel.dataset.estado=pagado&&!vencida?'entregar':'retener';
  panel.dataset.tipo='barra_libre';
  panel.append(nodoV15('strong',rotuloBarraMGK(r),'mgk-vales-aviso'));
  if(r.barra_horario)panel.append(nodoV15('span',r.barra_horario+' · Hora de Madrid','mgk-vales-opciones'));
  const aviso=!pagado?'NO ENTREGAR PASE · '+(saldo>0?'Pendiente '+eurosV15(saldo):'Pago sin confirmar'):
   vencida?'BARRA LIBRE FINALIZADA':'PAGO COMPLETO · ENTREGAR PASE';
  panel.append(nodoV15('strong',aviso,!pagado||vencida?'mgk-pago-pendiente':'mgk-vales-accion'));
 }else if(!pagado||!confirmado){
  panel.dataset.estado='retener';
  const motivo=!pagado?(Number.isFinite(saldo)&&saldo>0?'Pendiente '+eurosV15(saldo):'Pago sin confirmar'):'Cantidad sin confirmar';
  panel.append(nodoV15('strong','NO ENTREGAR VALES','mgk-vales-aviso'),
   nodoV15('span',motivo+(confirmado&&n>0?' · '+n+' '+unidad:''),'mgk-pago-pendiente'));
 }else if(n===0){
  panel.dataset.estado='sin-vales';
  panel.append(nodoV15('strong','SIN CONSUMICIONES','mgk-vales-aviso'));
 }else{
  panel.dataset.estado='entregar';panel.dataset.tipo=tipo;
  const oferta=nodoV15('strong',undefined,'mgk-vales-oferta');
  oferta.append(nodoV15('span',String(n),'mgk-vales-cantidad'),' ',nodoV15('span',unidad,'mgk-vales-tipo'));
  panel.append(nodoV15('span','PAGO COMPLETO · ENTREGAR VALES','mgk-vales-accion'),oferta);
  if(tipo==='bebidas')panel.append(nodoV15('span','Cerveza · Tinto de verano · Refresco','mgk-vales-opciones'));
 }
 return panel;
}
function mostrarLecturaPuertaMGK(box){
 if(document.activeElement===el('codigo'))el('codigo').blur();
 const lectura=box.firstElementChild;
 window.requestAnimationFrame?.(()=>{
  if(!lectura||box.firstElementChild!==lectura||el('puerta').hidden||menu.hidden)return;
  const inicio=el('puertaCamaraCompacta')||box;
  if(inicio.getBoundingClientRect().top<0||box.getBoundingClientRect().bottom>window.innerHeight)inicio.scrollIntoView?.({block:'start'});
 });
}
validar=async function(c){
 if(ocupado)return;const box=el('v15Puerta');box.classList.add('mgk-compact-puerta-resultado');box.replaceChildren();box.dataset.state='error';
 c=String(c||'').trim();if(!uuidV15(c)){box.append(nodoV15('h2','QR NO VÁLIDO'));mostrarLecturaPuertaMGK(box);return;}
 const vigente=contextoPuertaMGK();if(!vigente())throw Error('Sesión no autorizada');
 const visible=()=>vigente()&&!el('puerta').hidden&&document.body.dataset.mgkView!=='config';
 ocupado=true;++seqPuertaMGK;controlesPuertaMGK();box.dataset.state='validando';box.setAttribute('aria-busy','true');box.append(nodoV15('h2','VALIDANDO QR…','mgk-compact-acceso-estado'));aviso('');
 let actualizar=false;
 try{
  const r=await rpc('mgk_validar_auto',{p_codigo:c,p_accion:'entrada'});
  if(!visible())return;
  if(!r||!r.estado)throw Error('No se pudo confirmar el acceso.');
  box.replaceChildren();
  box.dataset.state=r.estado==='VALIDA'?'VALIDA':r.estado==='PENDIENTE_PAGO'?'PENDIENTE_PAGO':'error';
  const mensajes={VALIDA:'ACCESO AUTORIZADO · DEJAR PASAR',PENDIENTE_PAGO:'NO DEJAR PASAR · PAGO PENDIENTE',DUPLICADA:'NO DEJAR PASAR · QR YA UTILIZADO',CUPO_COMPLETO:'NO DEJAR PASAR · CUPO DE LA RESERVA COMPLETO',EVENTO_INACTIVO:'NO DEJAR PASAR · EVENTO DESACTIVADO',FUERA_HORARIO:'NO DEJAR PASAR · FUERA DE HORARIO',NO_EXISTE:'QR NO VÁLIDO',ANULADA:'ENTRADA ANULADA'};
  if(r.evento){
   const reserva=String(r.reserva||'').trim(),evento=String(r.evento).trim(),titulo=/^evento\s/i.test(reserva)?reserva:'Evento '+reserva;
   const mismo=!!reserva&&(evento.toLocaleLowerCase('es-ES')===reserva.toLocaleLowerCase('es-ES')||evento.toLocaleLowerCase('es-ES')===titulo.toLocaleLowerCase('es-ES'));
   box.append(nodoV15('h2',mismo?titulo:reserva||evento,'mgk-compact-evento'));
   if(reserva&&!mismo)box.append(nodoV15('p',evento,'mgk-compact-evento-secundario'));
  }
  box.append(nodoV15('h2',mensajes[r.estado]||'Operación rechazada','mgk-compact-acceso-estado'));
  if(r.estado==='VALIDA'){
   box.append(valesPuertaMGK(r));
   const venta=Number.isSafeInteger(r.numero_venta_v251)&&r.numero_venta_v251>0;
   const persona=numeroEntradaMGK(r)?tituloEntradaMGK(r,{nombre:r.reserva}):venta?
    'Entrada '+String(r.numero_venta_v251).padStart(3,'0')+' · '+(r.cliente||'Venta directa'):
    r.responsable?'RESPONSABLE DEL EVENTO · '+(r.reserva||r.cliente):r.cliente||'';
   if(persona)box.append(nodoV15('p',persona,'mgk-compact-acceso-cliente'));
  }
  if(r.total_reserva!=null){
   const completo=Number(r.total_reserva)>0&&Number(r.accesos_reserva)>=Number(r.total_reserva);
   const contador=nodoV15('div',undefined,'mgk-contador-puerta mgk-compact-contador');contador.dataset.completa=String(completo);
   contador.append(nodoV15('strong',r.accesos_reserva+' / '+r.total_reserva),nodoV15('p',completo?(Number(r.total_reserva)===1?'RESERVA COMPLETA':'RESERVA COMPLETA · Todos han entrado'):Number(r.faltan_reserva)===1?'Falta 1 persona':'Faltan '+r.faltan_reserva+' personas'));box.append(contador);
  }
  if(r.estado==='PENDIENTE_PAGO')box.append(nodoV15('h3','Pendiente de pago: '+eurosV15(r.pendiente)));
  el('codigo').value='';aviso('');actualizar=true;
 }catch(e){if(visible()){box.dataset.state='error';box.replaceChildren(nodoV15('h2','ACCESO SIN CONFIRMAR'),nodoV15('p','Comprueba la conexión y revisa la entrada antes de dejar pasar.'));aviso(e.message||'Error de conexión');}}
 finally{ocupado=false;box.removeAttribute('aria-busy');controlesPuertaMGK();if(visible())mostrarLecturaPuertaMGK(box);}
 // El resumen no bloquea la siguiente entrada: el resultado anterior ya está confirmado.
 if(actualizar&&vigente())void cargarAforoV15();
};
function publicPanelV15(titulo){
 login.hidden=true;menu.hidden=true;const panel=nodoV15('main',undefined,'panel');panel.append(nodoV15('h2',titulo));document.body.insertBefore(panel,document.querySelector('footer'));return panel;
}
// Reparto sin registro ni datos del invitado: cada enlace abre una sola entrada.
function compartirEntradaV15(url,nombre,estado){
 const texto=nombreNegocioMGK()+' · '+nombre+'\nTu entrada individual. Presenta el QR en puerta.';
 const wa=whatsappV15(texto+'\n'+url);wa.textContent='Enviar por WhatsApp';
 const compartir=botonV15('Compartir',async()=>{
  try{
   if(navigator.share){await navigator.share({title:nombreNegocioMGK()+' · Entrada digital',text:texto,url});estado.textContent='Entrada compartida. No envíes este mismo QR a otra persona.';}
   else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);estado.textContent='Enlace copiado. Pégalo en el chat de tu amigo.';}
   else{estado.textContent='Copia este enlace: '+url;}
  }catch(e){if(e.name!=='AbortError')estado.textContent='Utiliza Enviar por WhatsApp o copia el enlace.';}
 });
 const instagram=botonV15('Enviar por Instagram',async()=>{try{await copiarInstagramV16(texto+'\n'+url);enlaceInstagramV16(estado);}catch(e){estado.textContent=e.message;}},'instagram-mgk');
 return [wa,instagram,compartir];
}
async function abrirPublicoV15(tipo,token,opciones={}){
 const panel=publicPanelV15(tipo==='grupo'?'Tus entradas':'Tu entrada');
 const status=nodoV15('p','Comprobando enlace…');status.setAttribute('role','status');panel.append(status);
 if(!uuidV15(token)){status.textContent='Enlace inválido';return;}
 cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const contenido=nodoV15('div');panel.append(contenido);
 let paginaPublicaV15=0,consultaPublicaV15=0;
 async function cargar(){
  const consulta=++consultaPublicaV15;
  try{
   const datos=tipo==='grupo'?await repartoV15(token,'ver'):await rpc('mgk_v15_ticket',{p_token:token});
   if(consulta!==consultaPublicaV15)return;
   if(!datos)throw Error('Entrada no disponible');
   marcaPublicaNegocioMGK(datos.evento);
   contenido._mgkRecepcionLimpiar?.();
   status.textContent='';contenido.replaceChildren();
   if(Number(datos.seguimiento_version)>=240&&typeof window.mgkRecepcionPublicaV24==='function'){
    await window.mgkRecepcionPublicaV24({tipo,token,datos,opciones,panel,contenido,status,recargar:cargar});return;
   }
   if(tipo==='entrada'){
    panel.classList.add('mgk-entrada-individual');
    contenido.append(nodoV15('h3',tituloEntradaMGK(datos,datos.evento)),nodoV15('p',(datos.evento.local_nombre?datos.evento.local_nombre+' · ':'')+tipoV15(datos)),nodoV15('h3',datos.utilizada?'QR YA UTILIZADO':'ACCESO PERMITIDO'));
    if(datos.utilizada){contenido.append(nodoV15('p','Esta entrada ya se ha utilizado y no permite otro acceso.'));return;}
    dibujarEntrada(datos,datos.evento,tipoV15(datos));
    const img=document.createElement('img');img.src=el('qr').toDataURL();img.style.width='100%';img.alt='Entrada digital de '+nombreNegocioMGK(datos.evento)+' con código QR';contenido.append(img);
    const descargar=nodoV15('a','↓ Guardar entrada QR','mgk-guardar-entrada');descargar.href=img.src;descargar.download=archivoNegocioMGK(datos.evento)+'-'+datos.codigo+'.png';descargar.addEventListener('click',()=>{rpc('mgk_ticket_guardado',{p_token:token}).catch(()=>{});});contenido.append(descargar,nodoV15('p','Presenta este QR en puerta. Solo permite un acceso válido.'));
    return;
   }
   panel.classList.add('mgk-compact-publico-grupo');
   const resumen=nodoV15('p','','mgk-compact-reparto-resumen');
   const responsable=uuidV15(datos.entrada_propia)?datos.entradas.find(t=>t.id===datos.entrada_propia&&!t.anulada):datos.entradas.find(t=>t.responsable&&!t.anulada),invitados=datos.entradas.filter(t=>t.id!==responsable?.id),tamPublico=responsable?2:tamPaginaV15;
   const contar=()=>{resumen.textContent=[
    cantidadMGK(datos.entradas.filter(t=>!t.anulada).length,'entrada'),
    cantidadMGK(invitados.filter(t=>!t.anulada&&confirmacionManualEnvioV22(t)).length,'envío confirmado','envíos confirmados'),
    cantidadMGK(datos.entradas.filter(t=>!t.anulada&&t.utilizada).length,'utilizada')
   ].join(' · ');};
   contenido.append(nodoV15('h3',datos.nombre),resumen,nodoV15('p','Prepara una entrada para cada persona. Marca «Ya la he enviado» después de enviarla.','mgk-reparto-instruccion'));contar();
   if(responsable){const propia=nodoV15('article',undefined,'v15-card mgk-compact-entrada');propia.append(nodoV15('h3','Tu entrada'+(responsable.responsable?' · RESPONSABLE':'')),nodoV15('p',tipoV15(responsable)+' · Incluida en la reserva'));if(responsable.utilizada)propia.append(nodoV15('p','QR YA UTILIZADO'));else propia.append(botonV15('Ver mi QR',async()=>{const r=await repartoV15(token,'mi_entrada');if(!uuidV15(r?.invitacion))throw Error('Entrada no disponible');location.href=linkV15('entrada',r.invitacion);location.reload();}));contenido.append(propia,nodoV15('p',cantidadMGK(invitados.filter(t=>!t.anulada).length,'entrada de invitado','entradas de invitados')));}
   const tarjetas=[],listaEntradas=nodoV15('div',undefined,'mgk-compact-entradas'),paginas=nodoV15('div',undefined,'mgk-compact-entradas-paginas');contenido.append(listaEntradas,paginas);
   function pintarEntradas(){
    paginaPublicaV15=Math.max(0,Math.min(paginaPublicaV15,Math.ceil(tarjetas.length/tamPublico)-1));
    listaEntradas.replaceChildren(...tarjetas.slice(paginaPublicaV15*tamPublico,(paginaPublicaV15+1)*tamPublico));
    paginas.replaceChildren(paginacionV15(tarjetas.length,paginaPublicaV15,p=>{paginaPublicaV15=p;pintarEntradas();},'entradas',tamPublico));
   }
   for(const [i,t] of invitados.entries()){
    const a=nodoV15('article',undefined,'v15-card mgk-compact-entrada');a.dataset.entrada=t.id;tarjetas.push(a);
    a.append(nodoV15('h3','Entrada '+String(numeroEntradaMGK(t)||t.numero_publico||i+1).padStart(3,'0')),nodoV15('p',titularEntradaMGK(t,datos),'mgk-envio-cliente'),nodoV15('p',tipoV15(t)));
    if(t.anulada||t.utilizada){a.append(nodoV15('p',t.anulada?'Entrada anulada':'QR YA UTILIZADO'));continue;}
    if(t.personal){a.append(nodoV15('p','Entrada personal ya vinculada'));continue;}
    prepararTarjetaEnvioV22({t,token,a,datos,contar,contenido,tarjetas});
   }
   pintarEntradas();
  }catch(e){if(consulta!==consultaPublicaV15)return;status.textContent=e.message||'No se pudo consultar el enlace';contenido.replaceChildren();}
 }
 panel.append(botonV15('Actualizar estado',cargar));
 await cargar();
}
function prepararTarjetaEnvioV22({t,token,a,datos,contar,contenido,tarjetas}){
 const acciones=nodoV15('div',undefined,'mgk-compact-compartir'),estado=nodoV15('div',undefined,'mgk-envio-estado'),confirmacion=nodoV15('div',undefined,'mgk-envio-confirmacion');estado.setAttribute('role','status');a.append(acciones,estado,confirmacion);
 let enCurso=false,preparacion=null,confirmarSolicitud=null,prepararSolicitud=null;
 async function canal(fn){if(enCurso)return;enCurso=true;const botones=[...a.querySelectorAll('button')].map(b=>[b,b.disabled]);for(const [b]of botones)b.disabled=true;try{await fn();}finally{enCurso=false;for(const [b,disabled]of botones)if(b.isConnected)b.disabled=disabled;}}
 function revision(){if(!uuidV15(t.envio_revision))throw Error('Actualiza el estado para comprobar esta entrada.');return t.envio_revision;}
 function colapsar(){delete a.dataset.gestionAbierta;contenido.classList.remove('mgk-reparto-en-opciones');pintar();}
 function pintar(){
  acciones.replaceChildren();confirmacion.replaceChildren();const s=estadoEnvioV22(t);estado.textContent=etiquetaEnvioV22(t);
  if(['confirmada','anterior','utilizada','personal','anulada'].includes(s)){
   if(s==='confirmada')estado.textContent='Enviada · Confirmación manual. Consulta al jefe si necesitas reactivarla.';
   if(s==='anterior')estado.textContent='Sin confirmar anterior. El jefe puede revisarla y reactivarla.';
   return;
  }
  acciones.append(botonV15(s==='preparada'?'Continuar envío':'Preparar envío',preparar));
 }
 async function preparar(){
  if(enCurso)return;enCurso=true;
  try{
   const rev=revision();if(!prepararSolicitud||prepararSolicitud.revision!==rev)prepararSolicitud={revision:rev,solicitud:crypto.randomUUID()};
   const r=await repartoV15(token,'preparar_envio',{entrada:t.id,revision:rev,solicitud:prepararSolicitud.solicitud});
   if(r.estado!=='preparada'||!uuidV15(r.invitacion)||!uuidV15(r.revision)||!uuidV15(r.preparacion))throw Error('No se pudo preparar. Actualiza el estado.');
   Object.assign(t,{envio:'preparado',envio_estado:'preparada',envio_revision:r.revision});preparacion=r;confirmarSolicitud=crypto.randomUUID();prepararSolicitud=null;contar();opciones();
  }catch(e){estado.textContent=e.message||'No se pudo preparar. Actualiza el estado.';}finally{enCurso=false;}
 }
 function opciones(){
  for(const card of tarjetas){delete card.dataset.gestionAbierta;}
  a.dataset.gestionAbierta='true';contenido.classList.add('mgk-reparto-en-opciones');acciones.replaceChildren();confirmacion.replaceChildren();
  const url=linkV15('entrada',preparacion.invitacion),mensaje=nombreNegocioMGK(datos.evento)+' · '+tituloEntradaMGK({...t,...preparacion},datos)+'\nTu entrada individual. Presenta el QR en puerta.',texto=mensaje+'\n'+url;
  estado.textContent='Preparada sin confirmar.';
  const wa=nodoV15('a','WhatsApp','whatsapp');wa.href='https://wa.me/?text='+encodeURIComponent(texto);wa.target='_blank';wa.rel='noopener noreferrer';
  const ig=botonV15('Instagram',()=>canal(async()=>{try{await copiarInstagramV16(texto);estado.replaceChildren(nodoV15('span','Mensaje copiado. Pégalo en el chat.'));const abrir=nodoV15('a','Abrir Instagram');abrir.href='https://www.instagram.com/direct/inbox/';abrir.target='_blank';abrir.rel='noopener noreferrer';estado.append(abrir);}catch(e){estado.textContent=e.message;}}),'instagram-mgk');
  const share=botonV15('Compartir',()=>canal(async()=>{try{if(navigator.share){await navigator.share({title:nombreNegocioMGK(datos.evento)+' · Entrada',text:mensaje,url});estado.textContent='La aplicación no puede comprobar si se envió. Confírmalo tú al terminar.';}else{await copiarInstagramV16(texto);estado.textContent='Enlace copiado. Sigue pendiente de tu confirmación.';}}catch(e){estado.textContent=e.name==='AbortError'?'Compartir cancelado. La entrada sigue preparada.':'No se completó el envío. Puedes intentarlo otra vez.';}}));
  const copy=botonV15('Copiar enlace',()=>canal(async()=>{try{await copiarInstagramV16(url);estado.textContent='Enlace copiado. Sigue pendiente de tu confirmación.';}catch(e){estado.textContent=e.message;}}));
  acciones.append(wa,ig,share,copy);
  const qr=nodoV15('a','Ver QR');qr.href=url;qr.target='_blank';qr.rel='noopener noreferrer';acciones.append(qr);
  const cerrar=botonV15('Cerrar opciones',colapsar);cerrar.dataset.action='cerrar-envio';acciones.append(cerrar);
  confirmacion.append(nodoV15('p','El móvil no verifica la entrega. Confirma tú después de enviarla.'));
  const confirmar=botonV15('Ya la he enviado',async()=>{
   if(enCurso)return;enCurso=true;
   try{const r=await repartoV15(token,'confirmar_envio',{entrada:t.id,revision:revision(),preparacion:preparacion.preparacion,solicitud:confirmarSolicitud});if(r.estado!=='confirmada'||!uuidV15(r.revision))throw Error('No se pudo confirmar. Actualiza el estado.');Object.assign(t,{envio:'confirmado',envio_estado:'confirmada',envio_confirmacion:'manual_publico',envio_revision:r.revision});contar();colapsar();}
   catch(e){estado.textContent=e.message||'No se pudo confirmar. Puedes volver a pulsar.';}finally{enCurso=false;}
  },'');confirmar.dataset.action='confirmar-envio';confirmacion.append(confirmar);
 }
 pintar();
}
const hashV15=location.hash.match(/^#(grupo|entrada)=([^&]+)(?:&(.*))?$/);
if(hashV15){const opciones=new URLSearchParams(hashV15[3]||'');abrirPublicoV15(hashV15[1],hashV15[2],{entrega:opciones.get('entrega'),vista:opciones.get('vista')}).catch(e=>{const p=document.querySelector('main.panel');if(p)p.append(nodoV15('p','Conexión no disponible. Recarga la página.'));});}
else if(!location.hash.startsWith("#grupo-link=")&&!location.hash.startsWith("#nombre=")&&!location.hash.startsWith("#resguardo=")&&!abrirAvisoSalida()&&!abrirRoperoPublico()&&!abrirEntradasPublicas())iniciar();
window.addEventListener('hashchange',e=>{
 if(location.hash.startsWith('#nombre=')||e.oldURL?.includes('#nombre='))location.reload();
});

