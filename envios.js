/* Estado de envíos: un canal externo no acredita la entrega de una entrada. */
'use strict';
(() => {
 const n=(tag,text,clase)=>nodoV15(tag,text,clase),labels={disponible:'Disponibles',preparada:'Preparadas sin confirmar',confirmada:'Enviadas (manual)',anterior:'Sin confirmar anterior',utilizada:'Utilizadas',personal:'Personales',anulada:'Anuladas'};
 window.abrirEstadoEnviosMGK=async function(grupo,host){
  const local=window.localActualMGK?.id;let datos,pagina=0,filtro='',busqueda='',ocupado=false,version=0;
  function permiso(){if(rolActual!=='admin'||menu.hidden||location.hash||typeof esPersonalMGK==='function'&&esPersonalMGK())throw Error('Solo el jefe puede gestionar los envíos.');if(window.mgkCambiandoLocal||window.localActualMGK?.id!==local)throw Error('El local ha cambiado. Abre otra vez la reserva.');}
  async function pedir(accion,extra={}){permiso();window.mgkPeticionesLocal=(window.mgkPeticionesLocal||0)+1;try{const r=await rpc('mgk_reserva_envios',{p_accion:accion,p_datos:{grupo:grupo.id,...extra}});permiso();return r;}finally{window.mgkPeticionesLocal--;}}
  function boton(text,fn,id,clase='secondary'){const b=n('button',text,clase);b.type='button';if(id)b.id=id;b.onclick=async()=>{if(ocupado)return;try{permiso();await fn();}catch(e){error(e.message||'No se pudo comprobar el estado. Actualiza.');}};return b;}
  let contenido,estado;
  function base(titulo,volver=()=>{host.replaceWith(tarjetaAdminV15(grupo));}){
   version++;host.replaceChildren();host.id='estadoEnviosMGK';host.classList.add('mgk-envios');
   const top=n('div',undefined,'mgk-envios-top');top.append(boton('‹ Volver',volver,'enviosVolver'),n('strong',grupo.nombre));
   const head=n('div',undefined,'mgk-envios-head');head.append(n('h3',titulo));
   contenido=n('div',undefined,'mgk-envios-contenido');estado=n('p',undefined,'mgk-envios-error');estado.id='enviosEstado';estado.tabIndex=-1;estado.setAttribute('role','status');host.append(top,head,estado,contenido);return head;
  }
  function error(text){if(!host.isConnected)return;estado.textContent=text;estado.setAttribute('role','alert');estado.focus();}
  function filas(){const propia=datos.entrada_propia||datos.entradas.find(t=>t.responsable)?.id;let numero=0;return datos.entradas.map(t=>({...t,numero_publico:t.numero_publico??(t.id===propia?null:++numero)}));}
  function nombre(t){return t.numero_publico?'Entrada '+String(t.numero_publico).padStart(3,'0'):'Entrada propia';}
  function aceptar(r){if(!r||!Array.isArray(r.entradas)||(r.id||r.grupo)!==grupo.id)throw Error('No se pudo comprobar el listado. Actualiza.');datos=r;Object.assign(grupo,r);}
  async function cargar(){const v=version;const r=await pedir('ver');if(!host.isConnected||v!==version)return;aceptar(r);lista();}
  function lista(){
   const head=base('Estado de envíos');head.append(boton('Actualizar',cargar,'enviosActualizar'));
   const todas=filas(),personales=todas.filter(t=>t.personal||t.responsable).length;
   contenido.append(n('p',todas.length+' entradas · '+personales+' personales','mgk-envios-resumen'));
   const filtros=n('div',undefined,'mgk-envios-filtros'),lf=n('label','Estado'),sel=document.createElement('select');sel.id='enviosFiltro';sel.append(new Option('Todas',''));for(const [k,l]of Object.entries(labels)){const count=todas.filter(t=>estadoEnvioV22(t)===k).length;sel.append(new Option(l+' ('+count+')',k));}sel.value=filtro;lf.append(sel);
   const lb=n('label','Número o nombre'),search=document.createElement('input');search.id='enviosNumero';search.type='search';search.placeholder='Ej. 001';search.value=busqueda;lb.append(search);filtros.append(lf,lb);contenido.append(filtros);
   const rows=n('div',undefined,'mgk-envios-lista'),nav=n('div');contenido.append(rows,nav);
   function pintar(){
    const term=busqueda.trim().toLocaleLowerCase('es'),seleccion=todas.filter(t=>(!filtro||estadoEnvioV22(t)===filtro)&&(!term||[nombre(t),t.cliente].some(x=>String(x).toLocaleLowerCase('es').includes(term))));pagina=Math.max(0,Math.min(pagina,Math.ceil(seleccion.length/3)-1));rows.replaceChildren();
    for(const t of seleccion.slice(pagina*3,pagina*3+3)){const row=n('article',undefined,'mgk-envio-fila');row.dataset.envioId=t.id;row.dataset.estado=estadoEnvioV22(t);const info=n('div');info.append(n('strong',nombre(t)),n('p',t.cliente),n('p',etiquetaEnvioV22(t),'mgk-envio-etiqueta'));if(t.qr_guardado_en)info.append(n('p','Guardado solicitado','mgk-envio-etiqueta'));row.append(info,boton('Revisar',()=>detalle(t),null));rows.append(row);}
    if(!seleccion.length)rows.append(n('p','No hay entradas con ese filtro.'));nav.replaceChildren(paginacionV15(seleccion.length,pagina,p=>{pagina=p;pintar();},'envios',3));
   }
   sel.onchange=()=>{filtro=sel.value;pagina=0;pintar();};search.oninput=()=>{busqueda=search.value;pagina=0;pintar();};pintar();
   contenido.append(n('p','«Enviada» es una confirmación manual. «Guardado solicitado» indica que se pulsó guardar el QR; no verifica quién lo recibió.','mgk-envios-ayuda'));
  }
  function detalle(t){
   base(nombre(t),lista);contenido.append(n('h4',t.cliente),n('p',etiquetaEnvioV22(t),'mgk-envio-etiqueta'));
   if(t.qr_guardado_en)contenido.append(n('p','QR · guardado solicitado el '+new Date(t.qr_guardado_en).toLocaleString('es-ES',{timeZone:'Europe/Madrid'})+'. No acredita la recepción por un invitado.','mgk-envios-ayuda')); const s=estadoEnvioV22(t),segura=!t.utilizada&&!t.anulada&&!t.responsable&&!t.personal;
   const mensajes={disponible:'Se puede preparar desde el enlace de la reserva.',preparada:'Se abrieron las opciones, pero nadie ha confirmado el envío. Puedes continuar desde el enlace de la reserva.',confirmada:'Una persona marcó manualmente que la había enviado. La aplicación no verifica la entrega externa.',anterior:'El sistema anterior la bloqueó al abrir las opciones. No permite saber si llegó a enviarse.',utilizada:'Ya registró un acceso. No se puede reactivar.',personal:'Puedes recuperar y volver a enviar esta entrada personal al responsable. Conserva su QR y solo admite un acceso.',anulada:'Esta entrada está anulada.'};contenido.append(n('p',mensajes[s]||'Actualiza para consultar el estado.','mgk-envios-ayuda'));
   if(s==='personal'&&!t.utilizada&&!t.anulada&&uuidV15(t.invitacion)){
    const u=linkV15('entrada',t.invitacion),mensaje=nombreNegocioMGK(grupo.evento)+' · Tu entrada personal de '+grupo.nombre+'\n'+u;
    contenido.append(boton('Recuperar entrada personal',async()=>{
     const r=await pedir('ver');aceptar(r);const actual=filas().find(x=>x.id===t.id);
     if(!actual||actual.utilizada||actual.anulada||estadoEnvioV22(actual)!=='personal'||!uuidV15(actual.invitacion))throw Error('Entrada no disponible. Actualiza el estado.');
     const enlace=linkV15('entrada',actual.invitacion),texto=nombreNegocioMGK(grupo.evento)+' · Tu entrada personal de '+grupo.nombre+'\n'+enlace;
     base('Recuperar entrada personal',()=>detalle(actual));contenido.append(n('p','Envía solo a la persona titular. Es el mismo QR, no se crea otra entrada.','mgk-envios-ayuda'));
     const wa=whatsappV15(texto);wa.textContent='Enviar por WhatsApp';contenido.append(wa,boton('Copiar enlace',async()=>{await copiarInstagramV16(enlace);estado.textContent='Enlace copiado.';}),boton('Enviar por Instagram',async()=>{await copiarInstagramV16(texto);enlaceInstagramV16(estado);}));
    },'enviosRecuperarPersonal',''));
   }
   if(segura&&t.puede_reactivar)contenido.append(boton('Reactivar envío',()=>revisar(t,'reactivar'),'enviosReactivar',''));
   if(segura&&t.puede_confirmar)contenido.append(boton('Marcar como enviada',()=>revisar(t,'confirmar'),'enviosConfirmar'));
   contenido.append(boton('Actualizar estado',async()=>{const r=await pedir('ver');aceptar(r);const actual=filas().find(x=>x.id===t.id);actual?detalle(actual):lista();},'enviosActualizarEntrada'));
  }
  function revisar(t,accion){
   base(accion==='reactivar'?'Reactivar envío '+nombre(t):'Confirmar envío',()=>detalle(t));contenido.append(n('h4',t.cliente));
   contenido.append(n('p',accion==='reactivar'?'Volverá a estar disponible con el mismo código QR y el mismo enlace. Cualquier copia anterior seguirá siendo válida para ese único acceso.':'Marca esta entrada solo si sabes que ya la has enviado. Es una confirmación manual.','mgk-envios-aviso'));
   const motivoLabel=n('label','Motivo'),motivo=document.createElement('input');motivo.id='enviosMotivo';motivo.maxLength=300;motivo.value=accion==='reactivar'?'Reactivar para completar el envío':'Envío confirmado por el jefe';motivoLabel.append(motivo);contenido.append(motivoLabel);
   const solicitud=crypto.randomUUID();
   contenido.append(boton(accion==='reactivar'?'Sí, reactivar envío':'Sí, marcar como enviada',async()=>{
    const revision=t.envio_revision;if(!uuidV15(revision))throw Error('No se pudo comprobar la versión. Actualiza la lista.');if(motivo.value.trim().length<3)throw Error('Indica el motivo.');ocupado=true;const controles=[...host.querySelectorAll('button')].map(b=>[b,b.disabled]);for(const [b]of controles)b.disabled=true;
    try{const r=await pedir(accion,{entrada:t.id,revision,solicitud,motivo:motivo.value.trim()});aceptar(r);lista();estado.textContent=accion==='reactivar'?'Entrada reactivada. El QR no ha cambiado.':'Envío confirmado manualmente.';}
    catch(e){error(e.message||'No se pudo confirmar. Reintenta o actualiza.');}
    finally{ocupado=false;for(const [b,disabled]of controles)if(b.isConnected)b.disabled=disabled;}
   },'enviosGuardar',''),boton('Cancelar',()=>detalle(t),'enviosCancelar'));
  }
  permiso();base('Estado de envíos');contenido.append(n('p','Consultando entradas…'));await cargar();
 };
})();
