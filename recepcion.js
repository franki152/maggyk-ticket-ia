/* Recepción de entradas: solo una aceptación expresa acredita la recogida.
 * Un enlace abierto o un canal de mensajería nunca acredita su entrega. */
'use strict';
(() => {
 const node=(tag,text,clase)=>nodoV15(tag,text,clase);
 const numero=numeroEntradaMGK;
 const num=n=>String(n).padStart(3,'0');
 const aceptada=t=>!!t.recepcion_aceptada_en;
 const repartida=t=>aceptada(t)||confirmacionManualEnvioV22(t);
 const estado=t=>t.anulada?'anulada':t.utilizada?'utilizada':aceptada(t)?'recibida':confirmacionManualEnvioV22(t)?'confirmada':t.envio==='anterior'||t.envio_estado==='anterior'?'anterior':t.envio==='preparado'||t.envio_estado==='preparada'?'preparada':'disponible';
 const etiqueta=t=>({anulada:'Anulada',utilizada:'QR utilizado',recibida:'Aceptada',confirmada:'Enviada · Falta aceptación',anterior:'Envío anterior sin confirmar',preparada:'Preparada · Falta confirmar',disponible:'Disponible'})[estado(t)];
 const urlEntrada=(invitacion,entrega,previa=false)=>linkV15('entrada',invitacion)+(uuidV15(entrega)?'&entrega='+entrega:'')+(previa?'&vista=previa':'');
 function button(text,action,fn,clase='secondary'){
  const b=botonV15(text,fn,clase);if(action)b.dataset.action=action;return b;
 }
 function ficha(t){return numero(t)?'Entrada '+num(numero(t)):'Entrada';}
 function errorEn(host,error){host.textContent=error?.message||'No se pudo completar. Comprueba la conexión e inténtalo otra vez.';host.setAttribute('role','alert');}

 // Only the original invitation or the existing group link is used. No public
 // directory of eligible tickets, names, prices, or access codes.
 window.mgkCambiarNombre260=async function({host,modo,token,clave,consultar,alGuardar,alternativa}){
  if(!uuidV15(token)||!uuidV15(clave))return;
  const pedir=(accion,extra={})=>consultar({p_modo:modo,p_token:token,p_clave:clave,p_accion:accion,...extra});
  const vivo=()=>host.isConnected;
  const aviso=node('p',undefined,'mgk-grupo250-status');aviso.setAttribute('role','status');
  let ocupado=false;
  function buscar(){
   const form=node('form'),label=node('label','Número de entrada'),campo=node('input');
   campo.required=true;campo.type='text';campo.inputMode='numeric';campo.autocomplete='off';campo.maxLength=5;campo.placeholder='Número que te han indicado';label.append(campo);
   const claveLabel=node('label','PIN de 4 cifras'),pin=node('input');
   pin.required=true;pin.type='password';pin.inputMode='numeric';pin.autocomplete='off';pin.maxLength=4;pin.placeholder='PIN';claveLabel.append(pin);
   const submit=node('button','Buscar mi entrada');submit.type='submit';form.append(label,claveLabel,submit);
   aviso.textContent='';
   host.replaceChildren(node('h3','Entrada reactivada'),node('p','Escribe el número y el PIN que te han dado por privado.','mgk-grupo250-note'),form,aviso);
   form.onsubmit=async e=>{
    e.preventDefault();if(ocupado)return;
    const raw=campo.value.trim();
    if(!/^\d{1,5}$/.test(raw)||Number(raw)<1){aviso.textContent='Introduce el número de tu entrada.';return;}
    const codigo=pin.value;
    if(!/^\d{4}$/.test(codigo)){aviso.textContent='Escribe las cuatro cifras de tu PIN.';return;}
    ocupado=true;submit.disabled=true;aviso.textContent='Comprobando…';
    try{
     const r=await pedir('ver',{p_numero:Number(raw),p_pin:codigo});if(!vivo())return;
     pin.value='';
     if(r?.estado==='pendiente'&&Number(r.numero)===Number(raw)&&uuidV15(r.turno))editar(r,codigo);
     else aviso.textContent='No se pudo abrir la entrada. Revisa el número y el PIN. Tras cinco intentos fallidos, espera 10 minutos.';
    }catch{aviso.textContent='No se pudo comprobar. Inténtalo otra vez.';}
    finally{ocupado=false;submit.disabled=false;}
   };
  }
  function editar(r,pin=null){
   const form=node('form'),label=node('label','Tu nombre y apellidos'),input=node('input'),solicitud=crypto.randomUUID();
   input.required=true;input.maxLength=120;input.autocomplete='name';input.placeholder='Nombre y apellidos';label.append(input);
   const submit=node('button','Guardar nombre y ver mi QR');submit.type='submit';form.append(label,submit);
   aviso.textContent='';
   host.replaceChildren(node('h3','Entrada '+num(r.numero)+' · Cambiar nombre'),
    node('p',r.nueva?'Al guardar, recibirás tu QR y el anterior dejará de funcionar.':'Puedes corregir tu nombre una vez. Mantendrás tu mismo QR.','mgk-grupo250-note'),form,aviso);
   if(r.nueva)host.append(button('Cambiar número','otro-numero',()=>{if(!ocupado)buscar();}));
   form.onsubmit=async e=>{
    e.preventDefault();if(ocupado)return;
    const nombre=input.value.trim().replace(/\s+/gu,' ');
    if(!nombre){aviso.textContent='Escribe tu nombre y apellidos.';input.focus();return;}
    if(!confirm('¿Guardar «'+nombre+'» en la entrada '+num(r.numero)+'?'))return;
    ocupado=true;submit.disabled=true;input.disabled=true;aviso.textContent='Guardando…';
    try{
     const res=await pedir('guardar',{p_numero:r.numero,p_turno:r.turno,p_nombre:nombre,p_solicitud:solicitud,p_pin:pin});
     if(!vivo())return;
     if(res?.estado!=='guardado'||Number(res.numero)!==Number(r.numero)){
      host.replaceChildren(node('p','El cambio ya no está disponible. Actualiza la página para ver el estado de tu entrada.'));return;
     }
     host.replaceChildren(node('p','Nombre guardado. Actualizando la entrada…'));
     await alGuardar(res);
    }catch(e){aviso.textContent=e.code==='P0001'?e.message:'No se pudo comprobar el cambio. Vuelve a abrir este mismo enlace.';}
    finally{ocupado=false;submit.disabled=false;input.disabled=false;}
   };
  }
  try{
   const r=await pedir('ver');
   if(!vivo())return;
   if(r?.estado==='buscar'&&modo==='grupo')buscar();
   else if(r?.estado==='pendiente'&&r.numero&&uuidV15(r.turno))editar(r);
   else return;
   if(alternativa)alternativa.hidden=true;
   host.hidden=false;
  }catch{ /* The ordinary ticket and the original registration form stay usable. */ }
 };

 async function individual({token,datos,opciones,panel,contenido,status,recargar}){
  panel.classList.add('mgk-entrada-individual','mgk-recepcion-individual');
  const titulo=node('h3',tituloEntradaMGK(datos,datos.evento));
  contenido.append(titulo,node('p',tipoV15(datos),'mgk-recepcion-oferta'));
  if(datos.utilizada){contenido.append(node('h3','QR YA UTILIZADO'),node('p','Esta entrada ya se ha utilizado y no permite otro acceso.'));return;}
  const previa=opciones.vista==='previa';
  const aviso=node('p','Comprobando recepción…','mgk-recepcion-aviso');aviso.setAttribute('role','status');contenido.append(aviso);
  const controles=node('div',undefined,'mgk-recepcion-acciones'),qr=node('div',undefined,'mgk-recepcion-qr');contenido.append(controles,qr);
  let info,solicitud=crypto.randomUUID();
  function mostrarQR(){
   qr.replaceChildren();dibujarEntrada({...datos,numero_paquete:info?.numero_paquete||datos.numero_paquete},datos.evento,tipoV15(datos));
   const img=document.createElement('img');img.src=el('qr').toDataURL();img.alt='Entrada digital de '+nombreNegocioMGK(datos.evento)+' con código QR';qr.append(img);
   const guardar=node('a','↓ Guardar entrada QR','mgk-guardar-entrada');guardar.href=img.src;guardar.download=archivoNegocioMGK(datos.evento)+'-'+datos.codigo+'.png';
   if(!previa)guardar.addEventListener('click',()=>{rpc('mgk_ticket_guardado',{p_token:token}).catch(()=>{});});
   qr.append(guardar,node('p','Presenta este QR en puerta. Solo permite un acceso válido.','mgk-recepcion-ayuda'));
  }
  function opcionesReenvio(){
   const bloque=node('div',undefined,'mgk-recepcion-reenvio');
   bloque.append(node('p','¿Esta entrada es para otra persona? Reenvíasela sin pulsar «Aceptar mi entrada». La aceptación la hará el invitado en su móvil.','mgk-recepcion-ayuda'));
   const url=urlEntrada(token,info?.entrega||opciones.entrega);
   const texto=nombreNegocioMGK(datos.evento)+' · '+tituloEntradaMGK(datos,datos.evento)+'\nEsta entrada es para ti. Abre el enlace y pulsa «Aceptar mi entrada» para guardar tu QR.\n'+url;
   const estadoReenvio=node('p','','mgk-recepcion-ayuda');estadoReenvio.setAttribute('role','status');
   const wa=node('a','Reenviar por WhatsApp','whatsapp');wa.href='https://wa.me/?text='+encodeURIComponent(texto);wa.target='_blank';wa.rel='noopener noreferrer';
   const ig=button('Reenviar por Instagram','reenviar-instagram',async()=>{try{await copiarInstagramV16(texto);estadoReenvio.textContent='Mensaje copiado. Abre Instagram y pégalo en el chat del invitado.';const link=node('a','Abrir Instagram');link.href='https://www.instagram.com/direct/inbox/';link.target='_blank';link.rel='noopener noreferrer';estadoReenvio.replaceChildren(node('span',estadoReenvio.textContent),link);}catch(e){errorEn(estadoReenvio,e);}},'instagram-mgk');
   const compartir=button('Compartir enlace','reenviar-compartir',async()=>{try{if(navigator.share){await navigator.share({title:nombreNegocioMGK(datos.evento)+' · Entrada',text:texto});estadoReenvio.textContent='Compartir solicitado. La recepción se confirmará cuando el invitado acepte.';}else{await copiarInstagramV16(texto);estadoReenvio.textContent='Mensaje copiado. Envíalo al invitado.';}}catch(e){if(e.name!=='AbortError')errorEn(estadoReenvio,e);}},'secondary');
   bloque.append(wa,ig,compartir,estadoReenvio);return bloque;
  }
  function pintar(){
   controles.replaceChildren();aviso.setAttribute('role','status');
   if(previa){aviso.textContent='Vista previa · No confirma la recepción';aviso.dataset.estado='previa';mostrarQR();return;}
   if(info.estado==='aceptada'){
    aviso.textContent='✓ Entrada aceptada';aviso.dataset.estado='recibida';mostrarQR();
    const cambio=node('section');cambio.hidden=true;controles.append(cambio);
    window.mgkCambiarNombre260({host:cambio,modo:'entrada',token,clave:info.entrega,
     consultar:p=>rpc('mgk_nombre_original_v260',p),alGuardar:recargar});
    return;
   }
   if(info.estado==='enlace_anterior'||!info.puede_aceptar||!uuidV15(info.entrega)){
    aviso.textContent='Este enlace es de un envío anterior. Pide a la persona responsable el enlace habilitado para confirmar la recepción.';aviso.dataset.estado='anterior';mostrarQR();return;
   }
   aviso.textContent='Confirma que esta entrada es para ti. La persona responsable y el local podrán ver tu aceptación.';aviso.dataset.estado='disponible';
   controles.append(button('Aceptar mi entrada','aceptar-entrada',async()=>{
    try{
     const r=await rpc('mgk_ticket_recepcion',{p_token:token,p_accion:'aceptar',p_datos:{entrega:info.entrega,solicitud}});
     if(r?.estado!=='aceptada'||!r.aceptada_en)throw Error('No se pudo confirmar. Pulsa de nuevo o actualiza el estado.');
     info=r;pintar();
    }catch(e){errorEn(aviso,e);}
   },''));
   controles.append(node('p','Si eres el destinatario, acepta. Si organizas el evento y esta entrada es para un amigo, reenvíala sin aceptarla.','mgk-recepcion-ayuda'),opcionesReenvio());
  }
  try{
   if(opciones.entrega&&!uuidV15(opciones.entrega))throw Error('El enlace de recepción no es válido. Pide que te lo envíen de nuevo.');
   info=await rpc('mgk_ticket_recepcion',{p_token:token,p_accion:'ver',p_datos:opciones.entrega?{entrega:opciones.entrega}:{}});
   if(!info||!['pendiente','aceptada','enlace_anterior'].includes(info.estado))throw Error('No se pudo consultar la recepción. Actualiza el estado.');
   if(numero(info)){datos.numero_paquete=numero(info);titulo.textContent=tituloEntradaMGK(datos,datos.evento);}
   pintar();
  }catch(e){errorEn(aviso,e);controles.append(button('Reintentar','reintentar-recepcion',recargar));}
 }

 function grupo({token,datos,panel,contenido,status,recargar}){
  panel.classList.add('mgk-compact-publico-grupo','mgk-recepcion-grupo');
  let ocupado=false;
  const ui=panel._mgkRepartoUI||(panel._mgkRepartoUI={pagina:0,filtro:'',busqueda:''});
  const todas=ordenarEntradasMGK(datos.entradas);
  const propias=uuidV15(datos.entrada_propia)?datos.entrada_propia:todas.find(t=>t.responsable&&!t.anulada)?.id;
  const titulo=node('h3',datos.nombre),resumen=node('p','','mgk-recepcion-resumen');resumen.setAttribute('aria-live','polite');
  const contar=()=>{const activas=todas.filter(t=>!t.anulada);resumen.textContent=cantidadMGK(activas.length,'entrada')+' · '+cantidadMGK(activas.filter(repartida).length,'repartida')+' · '+cantidadMGK(activas.filter(aceptada).length,'aceptada');};
  contar();contenido.append(titulo,resumen);
  const filtros=node('div',undefined,'mgk-recepcion-filtros'),label=node('label','Ver'),sel=document.createElement('select');sel.dataset.action='filtrar-entradas';
  for(const [v,t]of [['','Todas'],['disponible','Por repartir'],['confirmada','Enviadas sin aceptar'],['recibida','Aceptadas'],['anterior','Anteriores sin confirmar']])sel.append(new Option(t,v));sel.value=ui.filtro;label.append(sel);
  const buscarLabel=node('label','Número'),buscar=document.createElement('input');buscar.type='search';buscar.inputMode='text';buscar.placeholder='Ej. 021';buscar.value=ui.busqueda;buscar.dataset.action='buscar-entrada';buscarLabel.append(buscar);filtros.append(label,buscarLabel);contenido.append(filtros);
  const lista=node('div',undefined,'mgk-compact-entradas'),nav=node('div',undefined,'mgk-compact-entradas-paginas');contenido.append(lista,nav);
  const ayuda=node('p','Reparte un enlace distinto a cada invitado. La entrada 001 es de la persona responsable.','mgk-reparto-instruccion mgk-recepcion-ayuda');contenido.append(ayuda);
  let tarjetas=[];
  function coincide(t){
   const filtro=ui.filtro;if(filtro==='disponible'&&!['disponible','preparada'].includes(estado(t)))return false;
   if(filtro==='recibida'){if(t.anulada||!aceptada(t))return false;}
   else if(filtro&&filtro!=='disponible'&&estado(t)!==filtro)return false;
   const q=ui.busqueda.trim().toLocaleLowerCase('es');if(!q)return true;
   if(/^\d+$/.test(q))return numero(t)===Number(q);
   return [nombreEntradaMGK(t,datos),t.responsable?'responsable':'',ficha(t)].some(x=>String(x).toLocaleLowerCase('es').includes(q));
  }
  function pintarLista(){
   const filtradas=todas.filter(coincide);ui.pagina=Math.max(0,Math.min(ui.pagina,Math.ceil(filtradas.length/3)-1));lista.replaceChildren();tarjetas=[];
   for(const t of filtradas.slice(ui.pagina*3,ui.pagina*3+3)){
    const a=node('article',undefined,'v15-card mgk-compact-entrada mgk-recepcion-tarjeta');a.dataset.entrada=t.id;a.dataset.estado=estado(t);tarjetas.push(a);
    const nombre=node('h3',ficha(t));a.append(nombre,node('p',titularEntradaMGK(t,datos),'mgk-envio-cliente'));
    const estadoNodo=node('p',etiqueta(t),'mgk-recepcion-etiqueta');estadoNodo.setAttribute('role','status');a.append(estadoNodo);
    if(t.utilizada||t.anulada){lista.append(a);continue;}
    if(t.id===propias){
     a.append(button(aceptada(t)?'Ver mi entrada':'Abrir mi entrada','abrir-personal',async()=>{
      ocupado=true;try{const r=await repartoV15(token,'mi_entrada');if(!uuidV15(r?.invitacion)||!uuidV15(r.entrega))throw Error('Actualiza para recuperar tu entrada.');location.href=urlEntrada(r.invitacion,r.entrega);location.reload();}catch(e){errorEn(estadoNodo,e);}finally{ocupado=false;}
     }));
    }else if(t.personal){a.append(node('p','Entrada personal vinculada. El jefe puede recuperarla.','mgk-recepcion-ayuda'));}
    else prepararTarjeta(t,a,estadoNodo);
    lista.append(a);
   }
   if(!filtradas.length)lista.append(node('p','No hay entradas con ese filtro.'));
   nav.replaceChildren(paginacionV15(filtradas.length,ui.pagina,p=>{ui.pagina=p;pintarLista();},'entradas',3));
  }
  sel.onchange=()=>{ui.filtro=sel.value;ui.pagina=0;pintarLista();};buscar.oninput=()=>{ui.busqueda=buscar.value;ui.pagina=0;pintarLista();};
  function prepararTarjeta(t,a,estadoNodo){
   const acciones=node('div',undefined,'mgk-compact-compartir'),confirmacion=node('div',undefined,'mgk-envio-confirmacion');a.append(acciones,confirmacion);
   let preparacion=null,prepararSolicitud=null,confirmarSolicitud=null,historicaSolicitud=crypto.randomUUID();
   function revisar(){if(!uuidV15(t.envio_revision))throw Error('Actualiza el estado antes de continuar.');return t.envio_revision;}
   function pintar(){
    acciones.replaceChildren();confirmacion.replaceChildren();a.dataset.estado=estado(t);estadoNodo.textContent=etiqueta(t);estadoNodo.setAttribute('role','status');
    if(['recibida','confirmada'].includes(estado(t))){confirmacion.append(node('p','El jefe puede habilitar un nuevo envío.','mgk-recepcion-ayuda'));return;}
    if(estado(t)==='anterior'){
     confirmacion.append(button('Confirmar envío anterior','confirmar-anterior',()=>{
      confirmacion.replaceChildren(node('p','Confirma solo si ya enviaste esta entrada. Esto no confirma que la hayan aceptado.'));
      confirmacion.append(button('Sí, ya la envié','guardar-envio-anterior',async()=>{
       ocupado=true;try{const r=await repartoV15(token,'confirmar_anterior',{entrada:t.id,revision:revisar(),solicitud:historicaSolicitud});if(!uuidV15(r?.revision)||r.estado!=='confirmada')throw Error('Actualiza para comprobar el estado.');Object.assign(t,{envio:'confirmado',envio_estado:'confirmada',envio_confirmacion:'manual_publico',envio_revision:r.revision});contar();pintar();}catch(e){errorEn(estadoNodo,e);}finally{ocupado=false;}
      },''),button('Cancelar','cancelar-envio-anterior',pintar));
     }));return;
    }
    acciones.append(button(estado(t)==='preparada'?'Continuar envío':'Preparar envío','preparar-envio',preparar));
   }
   async function preparar(){
    if(ocupado)return;ocupado=true;
    try{
     const revision=revisar();if(!prepararSolicitud||prepararSolicitud.revision!==revision)prepararSolicitud={revision,solicitud:crypto.randomUUID()};
     const r=await repartoV15(token,'preparar_envio',{entrada:t.id,...prepararSolicitud});
     if(r?.estado!=='preparada'||![r.invitacion,r.entrega,r.revision,r.preparacion].every(uuidV15))throw Error('No se pudo preparar. Actualiza el estado.');
     Object.assign(t,{envio:'preparado',envio_estado:'preparada',envio_revision:r.revision});preparacion=r;confirmarSolicitud=crypto.randomUUID();prepararSolicitud=null;contar();opciones();
    }catch(e){errorEn(estadoNodo,e);}finally{ocupado=false;}
   }
   function opciones(){
    for(const card of tarjetas)delete card.dataset.gestionAbierta;a.dataset.gestionAbierta='true';contenido.classList.add('mgk-reparto-en-opciones');filtros.hidden=true;
    acciones.replaceChildren();confirmacion.replaceChildren();estadoNodo.textContent='Envía este enlace a una sola persona.';
    const url=urlEntrada(preparacion.invitacion,preparacion.entrega),mensaje=nombreNegocioMGK(datos.evento)+' · '+datos.nombre+'\n'+ficha(t)+'\nAbre el enlace y pulsa «Aceptar mi entrada». Después podrás guardar tu QR.',texto=mensaje+'\n'+url;
    const wa=node('a','WhatsApp','whatsapp');wa.href='https://wa.me/?text='+encodeURIComponent(texto);wa.target='_blank';wa.rel='noopener noreferrer';acciones.append(wa);
    acciones.append(button('Instagram','instagram',async()=>{try{await copiarInstagramV16(texto);estadoNodo.textContent='Mensaje copiado. Pégalo en el chat de Instagram.';const abrir=node('a','Abrir Instagram');abrir.href='https://www.instagram.com/direct/inbox/';abrir.target='_blank';abrir.rel='noopener noreferrer';estadoNodo.append(abrir);}catch(e){errorEn(estadoNodo,e);}},'instagram-mgk'));
    acciones.append(button('Compartir','compartir-entrada',async()=>{try{if(navigator.share){await navigator.share({title:nombreNegocioMGK(datos.evento)+' · Entrada',text:mensaje,url});estadoNodo.textContent='Vuelve aquí y confirma el envío cuando lo hayas completado.';}else{await copiarInstagramV16(texto);estadoNodo.textContent='Enlace copiado. Pégalo en el chat.';}}catch(e){estadoNodo.textContent=e.name==='AbortError'?'Compartir cancelado. Puedes intentarlo de nuevo.':'No se completó el envío. Puedes intentarlo de nuevo.';}}));
    acciones.append(button('Copiar enlace','copiar-entrada',async()=>{try{await copiarInstagramV16(url);estadoNodo.textContent='Enlace copiado. Pégalo en el chat.';}catch(e){errorEn(estadoNodo,e);}}));
    const ver=node('a','Ver QR · Vista previa');ver.href=urlEntrada(preparacion.invitacion,preparacion.entrega,true);ver.target='_blank';ver.rel='noopener noreferrer';ver.dataset.action='vista-previa';acciones.append(ver);
    acciones.append(button('Cerrar opciones','cerrar-envio',()=>{delete a.dataset.gestionAbierta;contenido.classList.remove('mgk-reparto-en-opciones');filtros.hidden=false;pintar();}));
    confirmacion.append(node('p','Después de enviarla, confírmalo aquí. Se marcará «Aceptada» cuando el invitado la acepte.'));
    confirmacion.append(button('Ya la he enviado','confirmar-envio',async()=>{
     if(ocupado)return;ocupado=true;
     try{
      const r=await repartoV15(token,'confirmar_envio',{entrada:t.id,revision:revisar(),preparacion:preparacion.preparacion,solicitud:confirmarSolicitud});
      if(!['confirmada','recibida'].includes(r?.estado)||!uuidV15(r.revision))throw Error('Actualiza para comprobar el estado.');
      Object.assign(t,{envio:'confirmado',envio_estado:r.estado,envio_confirmacion:'manual_publico',envio_revision:r.revision});
      delete a.dataset.gestionAbierta;contenido.classList.remove('mgk-reparto-en-opciones');filtros.hidden=false;await recargar();
     }catch(e){errorEn(estadoNodo,e);}finally{ocupado=false;}
    },''));
   }
   pintar();
  }
  pintarLista();
  const refrescar=()=>{if(!panel.isConnected){limpiar();return;}if(document.hidden||ocupado||contenido.classList.contains('mgk-reparto-en-opciones')||['INPUT','SELECT'].includes(document.activeElement?.tagName))return;recargar();};
  const timer=setInterval(refrescar,15000);window.addEventListener('focus',refrescar);document.addEventListener('visibilitychange',refrescar);
  function limpiar(){clearInterval(timer);window.removeEventListener('focus',refrescar);document.removeEventListener('visibilitychange',refrescar);}
  contenido._mgkRecepcionLimpiar=limpiar;
 }
 window.mgkRecepcionPublicaV24=async ctx=>{ctx.opciones=ctx.opciones||{};if(ctx.tipo==='entrada')await individual(ctx);else grupo(ctx);};
})();
