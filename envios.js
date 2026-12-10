/* Envío declarado y aceptación desde el enlace son comprobaciones distintas. */
'use strict';
(() => {
 const n=(tag,text,clase)=>nodoV15(tag,text,clase);
 const labels={disponible:'Disponibles',preparada:'Preparadas',confirmada:'Enviadas · sin aceptar',recibida:'Aceptadas',anterior:'Anteriores sin confirmar',guardada:'Guardado solicitado',utilizada:'Utilizadas',personal:'Responsable / personales',anulada:'Anuladas'};
 window.abrirEstadoEnviosMGK=async function(grupo,host){
  const local=window.localActualMGK?.id;
  let datos,pagina=0,filtro='',busqueda='',ocupado=false,version=0,vista='lista',consultando=false;
  let contenido,estado;
  function permiso(){
   if(rolActual!=='admin'||menu.hidden||location.hash||typeof esPersonalMGK==='function'&&esPersonalMGK())throw Error('Solo el jefe puede gestionar los envíos.');
   if(window.mgkCambiandoLocal||window.localActualMGK?.id!==local)throw Error('El local ha cambiado. Abre otra vez la reserva.');
  }
  async function pedir(accion,extra={}){
   permiso();window.mgkPeticionesLocal=(window.mgkPeticionesLocal||0)+1;
   try{const r=await rpc('mgk_reserva_envios',{p_accion:accion,p_datos:{grupo:grupo.id,...extra}});permiso();return r;}
   finally{window.mgkPeticionesLocal--;}
  }
  function boton(text,fn,id,clase='secondary'){
   const b=n('button',text,clase);b.type='button';if(id)b.id=id;
   b.onclick=async()=>{if(ocupado)return;try{permiso();await fn();}catch(e){error(e.message||'No se pudo comprobar el estado. Actualiza.');}};
   return b;
  }
  async function volverReserva(){
   if(ocupado)return;ocupado=true;version++;
   const controles=[...host.querySelectorAll('button,input,select')].map(c=>[c,c.disabled]);for(const [c]of controles)c.disabled=true;
   host.setAttribute('aria-busy','true');estado.textContent='Actualizando reserva…';
   try{await window.volverReservaActualMGK(host,grupo.id,async()=>{
    permiso();window.mgkPeticionesLocal=(window.mgkPeticionesLocal||0)+1;
    try{const actual=await rpc('mgk_reserva_editar',{p_accion:'ver',p_datos:{grupo:grupo.id}});permiso();return actual;}
    finally{window.mgkPeticionesLocal--;}
   });}
   catch(e){error('No se pudo actualizar la reserva. Vuelve a pulsar Volver para reintentar.');}
   finally{ocupado=false;host.removeAttribute('aria-busy');for(const [c,disabled]of controles)if(c.isConnected)c.disabled=disabled;}
  }
  function base(titulo,volver=volverReserva){
   version++;host.replaceChildren();host.id='estadoEnviosMGK';host.classList.add('mgk-envios');
   const top=n('div',undefined,'mgk-envios-top');top.append(boton('‹ Volver',volver,'enviosVolver'),n('strong',grupo.nombre));
   const head=n('div',undefined,'mgk-envios-head');head.append(n('h3',titulo));
   contenido=n('div',undefined,'mgk-envios-contenido');estado=n('p',undefined,'mgk-envios-error');estado.id='enviosEstado';estado.tabIndex=-1;estado.setAttribute('role','status');host.append(top,head,estado,contenido);return head;
  }
  function error(text){if(!host.isConnected)return;estado.textContent=text;estado.setAttribute('role','alert');estado.focus();}
  function moderno(){return Number(datos?.seguimiento_version)>=240;}
  function esPersonal(t){return !!(t.personal||t.responsable);}
  function aceptada(t){return !!t.recepcion_aceptada_en;}
  function enviada(t){return confirmacionManualEnvioV22(t)||aceptada(t);}
  function estadoEntrada(t){
   if(!moderno())return estadoEnvioV22(t);
   if(t.anulada)return 'anulada';if(t.utilizada)return 'utilizada';if(aceptada(t))return 'recibida';
   if(confirmacionManualEnvioV22(t))return 'confirmada';
   if(t.envio==='preparado'||t.envio_estado==='preparada')return 'preparada';
   if(!esPersonal(t)&&(t.envio==='anterior'||t.envio_estado==='anterior'||t.envio==='confirmado'))return 'anterior';
   return 'disponible';
  }
  function etiqueta(t){
   if(!moderno())return etiquetaEnvioV22(t);
   return {disponible:esPersonal(t)?'Disponible · sin aceptar':'Disponible para enviar',preparada:'Preparada · envío sin confirmar',confirmada:'Enviada · pendiente de aceptar',recibida:t.responsable?'Aceptada por responsable':'Aceptada desde el enlace',anterior:'Envío anterior sin confirmar',utilizada:'QR utilizado',anulada:'Anulada'}[estadoEntrada(t)]||'Estado sin comprobar';
  }
  function filas(){
   const propia=datos.entrada_propia||datos.entradas.find(t=>t.responsable)?.id;let numero=0;
   const todas=datos.entradas.map(t=>({...t,numero_publico:t.numero_publico??(t.id===propia?null:++numero)}));
   return moderno()?todas.sort((a,b)=>Number(a.numero_paquete)-Number(b.numero_paquete)||String(a.id).localeCompare(String(b.id))):todas;
  }
  function numero(t){return moderno()?t.numero_paquete:t.numero_publico;}
  function nombre(t){return numero(t)?'Entrada '+String(numero(t)).padStart(3,'0'):'Entrada propia';}
  function fecha(value){return new Date(value).toLocaleString('es-ES',{timeZone:'Europe/Madrid',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
  function aceptar(r){if(!r||!Array.isArray(r.entradas)||(r.id||r.grupo)!==grupo.id)throw Error('No se pudo comprobar el listado. Actualiza.');datos=r;Object.assign(grupo,r);}
  async function cargar(silenciosa=false){
   if(consultando)return;consultando=true;const v=version;
   try{const r=await pedir('ver');if(!host.isConnected||v!==version)return;aceptar(r);lista();}
   catch(e){if(!silenciosa)throw e;}
   finally{consultando=false;}
  }
  function coincide(t,k){return k==='recibida'?!t.anulada&&aceptada(t):k==='guardada'?!!t.qr_guardado_en:k==='personal'?esPersonal(t):estadoEntrada(t)===k;}
  function lista(){
   vista='lista';const head=base('Estado de entradas');head.append(boton('Actualizar',()=>cargar(),'enviosActualizar'));
   const todas=filas(),personales=todas.filter(esPersonal).length,validas=todas.filter(t=>!t.anulada);
   const resumenPersonal=moderno()?(personales===1&&todas.some(t=>t.responsable)?'Responsable incluida':personales+' personales incluidas'):personales+' personales';
   contenido.append(n('p',todas.length+' entradas · '+resumenPersonal,'mgk-envios-resumen'));
   if(moderno()){
    const resumen=n('div',undefined,'mgk-envios-contadores');resumen.setAttribute('aria-label','Seguimiento del paquete');
    const repartidas=n('p'),recibidas=n('p');repartidas.append(n('strong',validas.filter(enviada).length+'/'+validas.length),n('span','Repartidas'));recibidas.append(n('strong',validas.filter(aceptada).length+'/'+validas.length),n('span','Aceptadas'));resumen.append(repartidas,recibidas);contenido.append(resumen);
   }
   const filtros=n('div',undefined,'mgk-envios-filtros'),lf=n('label','Estado'),sel=document.createElement('select');sel.id='enviosFiltro';sel.append(new Option('Todas',''));
   for(const [k,l]of Object.entries(labels)){if(k==='recibida'&&!moderno())continue;const count=todas.filter(t=>coincide(t,k)).length;sel.append(new Option(l+' ('+count+')',k));}sel.value=filtro;lf.append(sel);
   const lb=n('label','Número o nombre'),search=document.createElement('input');search.id='enviosNumero';search.type='search';search.placeholder='Ej. 001';search.value=busqueda;lb.append(search);filtros.append(lf,lb);contenido.append(filtros);
   const rows=n('div',undefined,'mgk-envios-lista'),nav=n('div');contenido.append(rows,nav);
   function buscar(t,term){
    if(!term)return true;
    if(moderno()&&/^\d+$/.test(term))return Number(numero(t))===Number(term);
    return [nombre(t),nombreEntradaMGK(t,grupo),t.responsable?'responsable '+grupo.nombre:''].some(x=>String(x).toLocaleLowerCase('es').includes(term));
   }
   function pintar(){
    const term=busqueda.trim().toLocaleLowerCase('es'),seleccion=todas.filter(t=>(!filtro||coincide(t,filtro))&&buscar(t,term));pagina=Math.max(0,Math.min(pagina,Math.ceil(seleccion.length/3)-1));rows.replaceChildren();
    for(const t of seleccion.slice(pagina*3,pagina*3+3)){
     const row=n('article',undefined,'mgk-envio-fila');row.dataset.envioId=t.id;row.dataset.estado=estadoEntrada(t);const info=n('div');
     info.append(n('strong',nombre(t)),n('p',titularEntradaMGK(t,grupo)));
     info.append(n('p',etiqueta(t),'mgk-envio-etiqueta'));row.append(info,boton('Revisar',()=>detalle(t),null));rows.append(row);
    }
    if(!seleccion.length)rows.append(n('p','No hay entradas con ese filtro.'));nav.replaceChildren(paginacionV15(seleccion.length,pagina,p=>{pagina=p;pintar();},'envios',3));
   }
   sel.onchange=()=>{filtro=sel.value;pagina=0;pintar();};search.oninput=()=>{busqueda=search.value;pagina=0;pintar();};pintar();
   contenido.append(n('p',moderno()?'Repartidas: envío confirmado o entrada aceptada. Aceptadas: alguien pulsó «Aceptar mi entrada».':'«Enviada» es una confirmación manual. «Guardado solicitado» indica que se pulsó guardar el QR; no verifica quién lo recibió.','mgk-envios-ayuda'));
  }
  async function actualizarDetalle(id){const r=await pedir('ver');aceptar(r);const actual=filas().find(x=>x.id===id);actual?detalle(actual):lista();}
  function detalle(t){
   vista='detalle';base(nombre(t),lista);contenido.append(n('h4',titularEntradaMGK(t,grupo)),n('p',etiqueta(t),'mgk-envio-etiqueta'));
   const s=estadoEntrada(t),segura=!t.utilizada&&!t.anulada;contenido.dataset.estado=s;
   const mensajes={disponible:'Está disponible en el paquete para completar su entrega.',preparada:'Se abrieron las opciones. Todavía no hay confirmación de envío ni aceptación.',confirmada:'Quien repartió la entrada confirmó su envío. Aún no se ha registrado una aceptación.',recibida:'Se pulsó «Aceptar mi entrada» desde el enlace. La aplicación no comprueba la identidad de quien lo hizo.',anterior:'El sistema anterior no registró si llegó a enviarse. Puedes habilitar un nuevo envío si hace falta.',utilizada:'Ya registró un acceso. No se puede reactivar.',personal:'Puedes recuperar la entrada del responsable. Conserva su QR y solo admite un acceso.',anulada:'Esta entrada está anulada.'};
   contenido.append(n('p',mensajes[s]||'Actualiza para consultar el estado.','mgk-envios-ayuda'));
   if(t.envio_confirmado_en)contenido.append(n('p','Envío confirmado: '+fecha(t.envio_confirmado_en),'mgk-envios-fecha'));
   if(t.recepcion_aceptada_en)contenido.append(n('p','Aceptada: '+fecha(t.recepcion_aceptada_en),'mgk-envios-fecha'));
   if(t.qr_guardado_en)contenido.append(n('p','Guardar QR pulsado: '+fecha(t.qr_guardado_en)+'. No confirma la descarga.','mgk-envios-fecha'));
   if(segura&&esPersonal(t)&&uuidV15(t.invitacion))contenido.append(boton('Recuperar entrada personal',()=>recuperarPersonal(t),'enviosRecuperarPersonal',''));
   if(segura&&t.puede_reactivar&&(moderno()||!esPersonal(t)))contenido.append(boton('Reactivar envío',()=>revisar(t,'reactivar'),'enviosReactivar',''));
   if(segura&&t.puede_confirmar&&(moderno()||!esPersonal(t)))contenido.append(boton('Marcar como enviada',()=>revisar(t,'confirmar'),'enviosConfirmar'));
   contenido.append(boton('Actualizar estado',()=>actualizarDetalle(t.id),'enviosActualizarEntrada'));
  }
  async function recuperarPersonal(t){
   const r=await pedir('ver');aceptar(r);const actual=filas().find(x=>x.id===t.id);
   if(!actual||actual.utilizada||actual.anulada||!esPersonal(actual)||!uuidV15(actual.invitacion))throw Error('Entrada no disponible. Actualiza el estado.');
   if(moderno()&&!uuidV15(actual.recepcion_entrega))throw Error('No se pudo preparar el enlace. Actualiza la reserva.');
   const enlace=linkV15('entrada',actual.invitacion)+(moderno()?'&entrega='+actual.recepcion_entrega:'');
   const titular=titularEntradaMGK(actual,grupo);
   const texto=nombreNegocioMGK(grupo.evento)+' · '+nombre(actual)+' · '+titular+'\nAcepta tu entrada y guarda tu QR.\n'+enlace;
   vista='recuperar';base('Recuperar entrada personal',()=>detalle(actual));contenido.append(n('p','Envía este enlace a '+(actual.responsable?'la persona responsable':'su titular')+'. Es su misma entrada, incluida en el paquete.','mgk-envios-ayuda'));
   const wa=whatsappV15(texto);wa.textContent='Enviar por WhatsApp';
   contenido.append(wa,boton('Copiar enlace',async()=>{await copiarInstagramV16(enlace);estado.textContent='Enlace copiado. La aceptación aparecerá cuando la confirme el responsable.';}),boton('Enviar por Instagram',async()=>{await copiarInstagramV16(texto);enlaceInstagramV16(estado);}));
  }
  function revisar(t,accion){
   vista='revision';base(accion==='reactivar'?'Reactivar '+nombre(t):'Confirmar envío',()=>detalle(t));contenido.append(n('h4',titularEntradaMGK(t,grupo)));
   const aviso=accion==='reactivar'?'Se habilitará de nuevo en el paquete con el mismo QR. Se pedirá una nueva aceptación. Las copias anteriores del QR siguen dando derecho a ese único acceso.'+(t.responsable?' Seguirá siendo la entrada del responsable.':''):'Confirma solo si sabes que esta entrada se ha enviado. Esta marca no confirma que la persona la haya recibido.';
   contenido.append(n('p',aviso,'mgk-envios-aviso'));
   const motivoLabel=n('label','Motivo'),motivo=document.createElement('input');motivo.id='enviosMotivo';motivo.maxLength=300;motivo.value=accion==='reactivar'?'Reactivar para completar el envío':'Envío confirmado por el jefe';motivoLabel.append(motivo);contenido.append(motivoLabel);
   const solicitud=crypto.randomUUID();
   contenido.append(boton(accion==='reactivar'?'Sí, reactivar envío':'Sí, marcar como enviada',async()=>{
    const revision=t.envio_revision;if(!uuidV15(revision))throw Error('No se pudo comprobar la versión. Actualiza la lista.');if(motivo.value.trim().length<3)throw Error('Indica el motivo.');ocupado=true;const controles=[...host.querySelectorAll('button')].map(b=>[b,b.disabled]);for(const [b]of controles)b.disabled=true;
    try{const r=await pedir(accion,{entrada:t.id,revision,solicitud,motivo:motivo.value.trim()});aceptar(r);lista();estado.textContent=accion==='reactivar'?'Entrada reactivada en el mismo paquete. El QR no ha cambiado.':'Envío confirmado manualmente.';}
    catch(e){error(e.message||'No se pudo confirmar. Reintenta o actualiza.');}
    finally{ocupado=false;for(const [b,disabled]of controles)if(b.isConnected)b.disabled=disabled;}
   },'enviosGuardar',''),boton('Cancelar',()=>detalle(t),'enviosCancelar'));
  }
  permiso();base('Estado de entradas');contenido.append(n('p','Consultando entradas…'));await cargar();
  const reloj=setInterval(()=>{
   if(!host.isConnected||window.localActualMGK?.id!==local||menu.hidden){clearInterval(reloj);return;}
   const editando=host.contains(document.activeElement)&&document.activeElement.matches('input,select,textarea');
   if(moderno()&&vista==='lista'&&!ocupado&&!consultando&&!editando&&document.visibilityState!=='hidden')cargar(true);
  },15000);
 };
})();
