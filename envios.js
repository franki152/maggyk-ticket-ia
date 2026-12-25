/* Envío declarado y aceptación desde el enlace son comprobaciones distintas. */
'use strict';
(() => {
 const n=(tag,text,clase)=>nodoV15(tag,text,clase);
 const labels={disponible:'Disponibles',preparada:'Preparadas',confirmada:'Enviadas · sin aceptar',recibida:'Aceptadas',anterior:'Anteriores sin confirmar',guardada:'Guardado solicitado',utilizada:'Utilizadas',personal:'Responsable / personales',anulada:'Anuladas'};
 window.abrirEstadoEnviosMGK=async function(grupo,host){
  const local=window.localActualMGK?.id;
  const usuario=typeof usuarioVistaMGK==='undefined'?null:usuarioVistaMGK,revisionSesion=typeof revisionSesionMGK==='undefined'?0:revisionSesionMGK;
  let datos,pagina=0,filtro='',busqueda='',ocupado=false,version=0,vista='lista',consultando=false;
  let camara=null,turnoCamara=0,abriendoCamara=false,paradaCamara=null,observadorCamara=null;
  let contenido,estado;
  function permiso(){
   if(rolActual!=='admin'||menu.hidden||location.hash||typeof esPersonalMGK==='function'&&esPersonalMGK())throw Error('Solo el jefe puede gestionar los envíos.');
   if(window.mgkTransicionSesion||window.mgkCambiandoLocal||window.localActualMGK?.id!==local||(typeof usuarioVistaMGK==='undefined'?null:usuarioVistaMGK)!==usuario||(typeof revisionSesionMGK==='undefined'?0:revisionSesionMGK)!==revisionSesion)throw Error('La sesión o el local han cambiado. Abre otra vez la reserva.');
  }
  const visible=()=>host.isConnected&&!host.closest('[hidden]');
  function vigente(){try{permiso();return visible();}catch{return false;}}
  async function pararCamara(){
   turnoCamara++;observadorCamara?.disconnect();observadorCamara=null;
   const anterior=camara;camara=null;
   if(!anterior)return paradaCamara;
   const parada=(async()=>{try{await anterior.stop();}catch{}try{anterior.clear();}catch{}})();paradaCamara=parada;
   try{await parada;}finally{if(paradaCamara===parada)paradaCamara=null;}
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
   if(ocupado)return;ocupado=true;version++;void pararCamara();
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
   version++;void pararCamara();host.replaceChildren();host.id='estadoEnviosMGK';host.classList.add('mgk-envios');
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
  function nombreRegistrado(t){
   const escrito=aceptada(t)&&typeof t.invitado==='string'?t.invitado.trim():'';
   return escrito?escrito+(t.responsable?' · Responsable':''):titularEntradaMGK(t,grupo);
  }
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
   vista='lista';const head=base('Estado de entradas'),acciones=n('div',undefined,'mgk-envios-head-acciones');acciones.append(boton('Leer QR',leerQR,'enviosLeerQR'),boton('Actualizar',()=>cargar(),'enviosActualizar'));head.append(acciones);
   const todas=filas(),validas=todas.filter(t=>!t.anulada),personales=validas.filter(esPersonal).length;
   const resumenPersonal=moderno()?(personales===1&&validas.some(t=>t.responsable)?'Entrada del responsable incluida':cantidadMGK(personales,'personal incluida','personales incluidas')):cantidadMGK(personales,'personal','personales');
   contenido.append(n('p',(todas.length===validas.length?cantidadMGK(todas.length,'entrada'):cantidadMGK(validas.length,'activa')+' · '+cantidadMGK(todas.length-validas.length,'anulada'))+' · '+resumenPersonal,'mgk-envios-resumen'));
   if(moderno()){
    const resumen=n('div',undefined,'mgk-envios-contadores');resumen.setAttribute('aria-label','Seguimiento del paquete');
    const repartidas=n('p'),recibidas=n('p');repartidas.append(n('strong',validas.filter(enviada).length+'/'+validas.length),n('span','Repartidas'));recibidas.append(n('strong',validas.filter(aceptada).length+'/'+validas.length),n('span','Aceptadas'));resumen.append(repartidas,recibidas);contenido.append(resumen);
   }
   if(moderno()&&validas.some(aceptada))contenido.append(boton('Reactivar nombres',elegirNombres,'enviosNombres'));
   contenido.append(bloqueRegistroMGK(grupo.id));
   const filtros=n('div',undefined,'mgk-envios-filtros'),lf=n('label','Estado'),sel=document.createElement('select');sel.id='enviosFiltro';sel.append(new Option('Todas',''));
   for(const [k,l]of Object.entries(labels)){if(k==='recibida'&&!moderno())continue;const count=todas.filter(t=>coincide(t,k)).length;sel.append(new Option(l+' ('+count+')',k));}sel.value=filtro;lf.append(sel);
   const lb=n('label','Número o nombre'),search=document.createElement('input');search.id='enviosNumero';search.type='search';search.placeholder='Ej. 001';search.value=busqueda;lb.append(search);filtros.append(lf,lb);contenido.append(filtros);
   const rows=n('div',undefined,'mgk-envios-lista'),nav=n('div');contenido.append(rows,nav);
   function buscar(t,term){
    if(!term)return true;
    if(moderno()&&/^\d+$/.test(term))return Number(numero(t))===Number(term);
    return [nombre(t),nombreRegistrado(t),t.responsable?'responsable '+grupo.nombre:''].some(x=>String(x).toLocaleLowerCase('es').includes(term));
   }
   function pintar(){
    const term=busqueda.trim().toLocaleLowerCase('es'),seleccion=todas.filter(t=>(!filtro||coincide(t,filtro))&&buscar(t,term));pagina=Math.max(0,Math.min(pagina,Math.ceil(seleccion.length/3)-1));rows.replaceChildren();
    for(const t of seleccion.slice(pagina*3,pagina*3+3)){
     const row=n('article',undefined,'mgk-envio-fila');row.dataset.envioId=t.id;row.dataset.estado=estadoEntrada(t);const info=n('div');
     info.append(n('strong',nombre(t)),n('p',nombreRegistrado(t)));
     info.append(n('p',etiqueta(t),'mgk-envio-etiqueta'));row.append(info,boton('Revisar',()=>detalle(t),null));rows.append(row);
    }
    if(!seleccion.length)rows.append(n('p','No hay entradas con ese filtro.'));nav.replaceChildren(paginacionV15(seleccion.length,pagina,p=>{pagina=p;pintar();},'envios',3));
   }
   sel.onchange=()=>{filtro=sel.value;pagina=0;pintar();};search.oninput=()=>{busqueda=search.value;pagina=0;pintar();};pintar();
   contenido.append(n('p',moderno()?'Repartidas: envío confirmado o entrada aceptada. Aceptadas: alguien pulsó «Aceptar mi entrada».':'«Enviada» es una confirmación manual. «Guardado solicitado» indica que se pulsó guardar el QR; no verifica quién lo recibió.','mgk-envios-ayuda'));
  }
  async function actualizarDetalle(id){const r=await pedir('ver');aceptar(r);const actual=filas().find(x=>x.id===id);actual?detalle(actual):lista();}
  function detalle(t){
   vista='detalle';base(nombre(t),lista);contenido.append(n('h4',nombreRegistrado(t)),n('p',etiqueta(t),'mgk-envio-etiqueta'));
   const s=estadoEntrada(t),segura=!t.utilizada&&!t.anulada;contenido.dataset.estado=s;
   const mensajes={disponible:'Está disponible en el paquete para completar su entrega.',preparada:'Se abrieron las opciones. Todavía no hay confirmación de envío ni aceptación.',confirmada:'Quien repartió la entrada confirmó su envío. Aún no se ha registrado una aceptación.',recibida:'Se pulsó «Aceptar mi entrada» desde el enlace. La aplicación no comprueba la identidad de quien lo hizo.',anterior:'El sistema anterior no registró si llegó a enviarse. Puedes habilitar un nuevo envío si hace falta.',utilizada:'Ya registró un acceso. No se puede reactivar.',personal:'Puedes recuperar la entrada del responsable. Conserva su QR y solo admite un acceso.',anulada:'Esta entrada está anulada.'};
   contenido.append(n('p',mensajes[s]||'Actualiza para consultar el estado.','mgk-envios-ayuda'));
   if(t.envio_confirmado_en)contenido.append(n('p','Envío confirmado: '+fecha(t.envio_confirmado_en),'mgk-envios-fecha'));
   if(t.recepcion_aceptada_en)contenido.append(n('p','Aceptada: '+fecha(t.recepcion_aceptada_en),'mgk-envios-fecha'));
   if(t.qr_guardado_en)contenido.append(n('p','Guardar QR pulsado: '+fecha(t.qr_guardado_en)+'. No confirma la descarga.','mgk-envios-fecha'));
   if(t.responsable)contenido.append(n('p','Es la entrada del responsable; no se puede eliminar individualmente.','mgk-envios-ayuda'));
   if(segura&&moderno()&&aceptada(t)&&numero(t)&&uuidV15(t.envio_revision)){
    const abrir=boton('Reactivar nombre',()=>gestionarNombre([t],abrir.dataset.activo?'ver':'abrir'),'enviosNombre','');
    const ayuda=n('p','Permite cambiar este nombre una vez desde el enlace original, sin liberar la plaza.','mgk-envios-ayuda');
    contenido.append(abrir,ayuda);
    const v=version;
    pedirNombres([t],'ver').then(([r])=>{
     if(v!==version||!vigente()||!abrir.isConnected||!uuidV15(r.turno))return;
     abrir.dataset.activo='1';abrir.textContent='Nombre reactivado · Ver estado';
     ayuda.textContent=(r.pin?'PIN para otro móvil · '+r.pin+'. ':'')+'El cambio sigue disponible en el mismo enlace hasta el '+fecha(r.vence)+'.';
    }).catch(()=>{/* La acción comprueba otra vez el estado al pulsar. */});
   }
   if(segura&&esPersonal(t)&&uuidV15(t.invitacion))contenido.append(boton('Recuperar entrada personal',()=>recuperarPersonal(t),'enviosRecuperarPersonal',''));
   if(segura&&t.puede_reactivar&&(moderno()||!esPersonal(t)))contenido.append(boton('Reactivar envío',()=>revisar(t,'reactivar'),'enviosReactivar',aceptada(t)?'secondary':''));
   if(segura&&t.puede_confirmar&&(moderno()||!esPersonal(t)))contenido.append(boton('Marcar como enviada',()=>revisar(t,'confirmar'),'enviosConfirmar'));
   if(!t.anulada&&!t.responsable)contenido.append(boton('Eliminar entrada',()=>prepararEliminacion(t),'enviosEliminarEntrada','secondary mgk-eliminar-entrada'));
   contenido.append(boton('Actualizar estado',()=>actualizarDetalle(t.id),'enviosActualizarEntrada'));
  }
  async function pedirNombres(seleccion,accion,turno=null){
   permiso();window.mgkPeticionesLocal=(window.mgkPeticionesLocal||0)+1;
   try{
    const peticion=seleccion.map(t=>({entrada:t.id,numero:Number(numero(t)),revision:t.envio_revision,turno}));
    const respuesta=await rpc('mgk_nombre_panel_v260',{p_grupo:grupo.id,p_accion:accion,p_datos:peticion});
    permiso();
    if(!Array.isArray(respuesta)||respuesta.length!==seleccion.length)throw Error('Actualiza la reserva para comprobar el estado.');
    return peticion.map(p=>{
     const r=respuesta.find(x=>x.entrada===p.entrada&&Number(x.numero)===p.numero);
     if(!r||(accion==='abrir'&&!uuidV15(r.turno)))throw Error('Actualiza la entrada para comprobar su número.');
     return r;
    });
   }finally{window.mgkPeticionesLocal--;}
  }
  function elegirNombres(){
   vista='nombres';base('Reactivar nombres',lista);
   const etiqueta=n('label','Números de entrada'),campo=n('input');campo.type='text';campo.placeholder='Ej. 13, 37';campo.autocomplete='off';campo.id='enviosNumerosNombre';etiqueta.append(campo);
   const ayuda=n('p','Separa los números con comas. Solo se habilita un cambio por entrada. El resto del grupo sigue igual.','mgk-envios-ayuda');
   const preview=n('p',undefined,'mgk-envios-aviso');
   let seleccion=[];
   const activar=boton('Reactivar selección',()=>gestionarNombre(seleccion,'abrir'),'enviosActivarSeleccion','');
   const revisar=()=>{
    seleccion=[];activar.disabled=true;preview.hidden=!campo.value.trim();if(preview.hidden)return;
    const partes=campo.value.trim().split(/[,;\s]+/);
    if(!partes.every(x=>/^\d{1,5}$/.test(x)&&Number(x)>0)){preview.textContent='Escribe los números completos.';return;}
    const entradas=filas();
    for(const num of new Set(partes.map(Number))){
     const t=entradas.find(x=>Number(numero(x))===num);
     if(!t||t.anulada||t.utilizada||!aceptada(t)||!uuidV15(t.envio_revision)){
      preview.textContent='Revisa la entrada '+num+'. Debe estar aceptada, activa y sin usar.';return;
     }
     seleccion.push(t);
    }
    preview.textContent=seleccion.map(t=>nombre(t)+' · '+nombreRegistrado(t)).join('\n');preview.style.whiteSpace='pre-line';
    activar.disabled=false;
   };
   campo.oninput=revisar;revisar();
   contenido.append(etiqueta,ayuda,preview,activar,boton('Cancelar',lista));campo.focus();
  }
  async function gestionarNombre(seleccion,accion,turno=null){
   const v=version;ocupado=true;estado.textContent='Comprobando las entradas…';
   try{
    const actual=await pedirNombres(seleccion,accion,turno);
    if(v!==version||!vigente())return;
    if(accion==='cerrar'||(accion==='ver'&&!actual[0].turno)){
     await actualizarDetalle(seleccion[0].id);
     estado.textContent=accion==='cerrar'?'Cambio cancelado. La entrada sigue activa.':'El cambio ya se completó o dejó de estar disponible.';return;
    }
    const una=actual.length===1;
    vista='nombre';base(una?'Nombre reactivado':'Nombres reactivados',una?()=>actualizarDetalle(seleccion[0].id):()=>cargar());
    actual.forEach((r,i)=>contenido.append(n('h4',nombre(seleccion[i])+(r.pin?' · PIN '+r.pin:''))));
    contenido.append(n('p','Cada invitado puede corregir su nombre una vez desde el mismo enlace, en el navegador en el que aceptó su entrada.','mgk-envios-ayuda'));
    if(actual.some(r=>r.pin))contenido.append(n('p','Si viene otra persona, pásale en privado solo su número y su PIN. En el enlace del grupo podrá buscar su entrada y poner su nombre. Al guardar se anulará el QR anterior.','mgk-envios-aviso'));
    if(una){
     contenido.append(n('p','Disponible hasta el '+fecha(actual[0].vence)+'.','mgk-envios-fecha'),
      boton('Comprobar nombre',()=>actualizarDetalle(seleccion[0].id),'enviosVerNombre'),
      boton('Cancelar cambio',()=>gestionarNombre(seleccion,'cerrar',actual[0].turno),'enviosCancelarNombre'));
    }else contenido.append(boton('Volver a las entradas',()=>cargar()));
   }finally{ocupado=false;}
  }
  async function editarEntrada(accion,extra){
   permiso();window.mgkPeticionesLocal=(window.mgkPeticionesLocal||0)+1;let reloj;
   try{
    const r=await Promise.race([rpc('mgk_reserva_editar',{p_accion:accion,p_datos:{grupo:grupo.id,...extra}}),new Promise((_,no)=>{reloj=setTimeout(()=>no(Error('La comprobación está tardando demasiado.')),20000);})]);
    permiso();return r;
   }finally{clearTimeout(reloj);window.mgkPeticionesLocal--;}
  }
  const claveEliminar=id=>claveAlmacenV19('mgk_anular_v244_'+usuario+'_'+grupo.id+'_'+id);
  function intentoGuardado(id){
   try{const x=JSON.parse(localStorage.getItem(claveEliminar(id))||'null');return x?.datos?.grupo===grupo.id&&x.datos.entrada===id&&uuidV15(x.datos.solicitud)&&typeof x.datos.revision==='string'&&x.datos.revision&&typeof x.datos.motivo==='string'&&x.datos.motivo.trim().length>=3&&x.vista&&Number.isFinite(Number(x.vista.importe))&&[x.vista.antes,x.vista.despues].every(y=>y&&['personas','total','abonado','pendiente'].every(k=>Number.isFinite(Number(y[k]))))?x:null;}catch{return null;}
  }
  function borrarIntento(id){try{localStorage.removeItem(claveEliminar(id));}catch{}}
  function actualizarReserva(r){
   aceptar(r);const i=gruposGuardadosV15.findIndex(x=>x.id===grupo.id);if(i>=0)gruposGuardadosV15[i]=r;
  }
  function validarPrevia(p,id){
   if(!p||p.reserva?.id!==grupo.id||p.entrada?.id!==id||typeof p.revision!=='string'||!p.revision||typeof p.puede_anular!=='boolean'||!Number.isFinite(Number(p.importe))||Number(p.importe)<0)throw Error('No se pudo comprobar esta entrada. Actualiza e inténtalo de nuevo.');
   for(const datos of [p.antes,p.despues])if(!datos||!['personas','total','abonado','pendiente'].every(k=>Number.isFinite(Number(datos[k]))))throw Error('No se pudo comprobar el importe actualizado.');
  }
  async function prepararEliminacion(t){
   vista='eliminar';base('Eliminar '+nombre(t),()=>detalle(t));contenido.append(n('p','Consultando entrada e importes…','mgk-envios-ayuda'));const v=version;
   try{
    const p=await editarEntrada('preparar_anulacion',{entrada:t.id});if(v!==version||!vigente())return;
    validarPrevia(p,t.id);actualizarReserva(p.reserva);
    if(p.entrada.anulada){borrarIntento(t.id);detalle(p.entrada);estado.textContent='Entrada anulada. Su QR ya no permite el acceso.';return;}
    mostrarEliminacion(p,intentoGuardado(t.id));
   }catch(e){if(v===version&&vigente()){error(e.message||'No se pudo consultar la entrada.');contenido.replaceChildren(boton('Reintentar consulta',()=>prepararEliminacion(t),'enviosEliminarActualizar'));}}
  }
  function mostrarEliminacion(p,intento){
   const t=p.entrada,id=t.id;
   vista='eliminar';base('Eliminar '+nombre(t),()=>detalle(t));contenido.classList.add('mgk-eliminar-revision');
   contenido.append(n('p',titularEntradaMGK(t,grupo),'mgk-envios-resumen'));
   const original=intento?.vista||p;
   if(!p.puede_anular&&!intento){
    contenido.append(n('p',p.motivo_bloqueo||'Esta entrada no se puede eliminar.','mgk-envios-aviso'));
    if(Number(p.a_devolver)>0)contenido.append(n('p','Importe a devolver: '+eurosV15(p.a_devolver)+'. El dinero recibido no se modifica automáticamente.','mgk-envios-ayuda'));
    contenido.append(boton('Actualizar estado',()=>prepararEliminacion(t),'enviosEliminarActualizar'));return;
   }
   contenido.append(n('p','Se descuentan '+eurosV15(original.importe)+' de la reserva.','mgk-eliminar-importe'));
   const tabla=n('table',undefined,'mgk-eliminar-tabla'),thead=n('thead'),cab=n('tr'),tbody=n('tbody');
   for(const texto of ['','Ahora','Después'])cab.append(n('th',texto));thead.append(cab);tabla.append(thead,tbody);
   for(const [key,texto]of [['personas','Entradas activas'],['total','Total'],['abonado','Recibido'],['pendiente','Pendiente']]){
    const fila=n('tr'),label=n('th',texto);label.scope='row';fila.append(label,n('td',key==='personas'?String(original.antes[key]):eurosV15(original.antes[key])),n('td',key==='personas'?String(original.despues[key]):eurosV15(original.despues[key])));tbody.append(fila);
   }
   contenido.append(tabla,n('p','Este QR quedará anulado. Los demás conservarán su número.','mgk-envios-ayuda'));
   const label=n('label','Motivo'),motivo=document.createElement('input');motivo.id='enviosEliminarMotivo';motivo.maxLength=200;motivo.value=intento?.datos.motivo||'Cancelación del invitado';motivo.disabled=!!intento;label.append(motivo);contenido.append(label);
   const confirmar=boton(intento?'Reintentar eliminación':'Eliminar esta entrada',async()=>{
    if(ocupado||!vigente())return;
    if(!intento){
     const texto=motivo.value.trim();if(texto.length<3)throw Error('Escribe el motivo de la eliminación.');
     const nuevo={datos:{grupo:grupo.id,entrada:id,revision:p.revision,solicitud:crypto.randomUUID(),motivo:texto},vista:{importe:p.importe,antes:p.antes,despues:p.despues}};
     try{localStorage.setItem(claveEliminar(id),JSON.stringify(nuevo));}catch{throw Error('No se pudo guardar el intento. Habilita el almacenamiento y vuelve a intentarlo.');}
     intento=nuevo;
    }
    cancelar.textContent='Comprobar eliminación';
    ocupado=true;motivo.disabled=true;const v=version,controles=[...host.querySelectorAll('button,input,select')].map(b=>[b,b.disabled]);for(const [b]of controles)b.disabled=true;
    estado.textContent='Anulando entrada…';estado.setAttribute('role','status');host.setAttribute('aria-busy','true');
    try{
     const r=await editarEntrada('anular',intento.datos);
     if(r?.id!==grupo.id||!Array.isArray(r.entradas)||!r.entradas.some(x=>x.id===id&&x.anulada))throw Error('No se recibió una confirmación válida.');
     borrarIntento(id);actualizarReserva(r);
     if(v===version&&vigente()){
      detalle(r.entradas.find(x=>x.id===id));estado.textContent=nombre(t)+' eliminada. Total '+eurosV15(r.total)+' · Pendiente '+eurosV15(r.pendiente)+'.';
     }
    }catch(e){
     if(v!==version||!vigente())return;
     const revision=/reserva (?:cambió|ha cambiado)|revisión|versión|ya está anulada|ya anulada|ya fue anulada/i.test(e.message||''),definitiva=/^(?:Solicitud incompatible|Reserva no disponible|Esta entrada no pertenece a esta reserva|Esta entrada ya (?:registró|utilizó)|Es la entrada del responsable|El dinero recibido supera el nuevo total|Revisa el importe de esta entrada)/i.test(e.message||'');
     if(revision||definitiva){
      borrarIntento(id);intento=null;await prepararEliminacion(t);
      if(vista==='eliminar'&&vigente())error(revision?'La reserva cambió. Revisa los importes antes de confirmar.':e.message);
     }else{
      confirmar.textContent='Reintentar eliminación';error(/permiso|autorizada|incompatible|Solo el jefe/i.test(e.message||'')?e.message:'Eliminación sin confirmar. Comprueba el estado o reintenta la misma operación.');
     }
    }finally{ocupado=false;host.removeAttribute('aria-busy');for(const [b,disabled]of controles)if(b.isConnected)b.disabled=disabled;}
   },'enviosEliminarConfirmar','mgk-eliminar-confirmar');
   const cancelar=boton(intento?'Comprobar eliminación':'Cancelar',()=>intento?prepararEliminacion(t):detalle(t),'enviosEliminarCancelar');
   contenido.append(confirmar,cancelar);
   if(intento)estado.textContent='Eliminación pendiente de confirmar. Se conserva el mismo intento.';
  }
  async function leerQR(){
   vista='qr';base('Buscar una entrada por QR',lista);const v=version;
   contenido.classList.add('mgk-envios-qr');contenido.append(n('p','Busca una entrada de '+grupo.nombre+'. Esta lectura no registra un acceso.','mgk-envios-ayuda'));
   const lector=n('div');lector.id='enviosLectorQR';contenido.append(lector);
   const cam=n('div',undefined,'mgk-envios-qr-acciones'),abrir=boton('Abrir cámara',abrirCamara,'enviosAbrirCamara'),parar=boton('Detener cámara',async()=>{await pararCamara();lector.hidden=true;parar.hidden=true;abrir.disabled=false;},'enviosPararCamara');parar.hidden=true;cam.append(abrir,parar);contenido.append(cam);
   const label=n('label','O pega el código del QR'),codigo=document.createElement('input');codigo.id='enviosCodigoQR';codigo.autocomplete='off';codigo.spellcheck=false;codigo.placeholder='Código del QR';label.append(codigo);const buscar=boton('Buscar entrada',()=>buscarCodigo(codigo.value),'enviosBuscarQR');contenido.append(label,buscar);
   async function buscarCodigo(raw){
    const valor=String(raw||'').trim();if(!uuidV15(valor))throw Error('Lee el QR de la entrada o pega su código completo.');
    if(ocupado||v!==version||!vigente())return;
    ocupado=true;buscar.disabled=abrir.disabled=true;estado.textContent='Buscando entrada…';await pararCamara();parar.hidden=true;
    try{
     const r=await editarEntrada('buscar_qr',{codigo:valor});if(v!==version||!vigente())return;
     if(r?.reserva?.id!==grupo.id||!uuidV15(r.entrada_id)||!r.reserva.entradas?.some(t=>t.id===r.entrada_id))throw Error('No se encontró esa entrada en esta reserva.');
     actualizarReserva(r.reserva);detalle(r.reserva.entradas.find(t=>t.id===r.entrada_id));
    }catch(e){if(v===version&&vigente()){lector.hidden=true;error(e.message||'No se pudo buscar la entrada.');}}
    finally{ocupado=false;buscar.disabled=abrir.disabled=false;}
   }
   async function abrirCamara(){
    if(abriendoCamara||camara||ocupado||v!==version||!vigente())return;
    abriendoCamara=true;abrir.disabled=true;parar.hidden=false;lector.hidden=false;estado.textContent='';
    await pararCamara();if(v!==version||!vigente()){abriendoCamara=false;return;}
    const turno=++turnoCamara;let instancia,leido=false;
    try{
     if(typeof detener==='function')await detener();if(typeof pararRopero==='function')await pararRopero();
     if(turno!==turnoCamara||v!==version||!vigente())return;
     instancia=new Html5Qrcode('enviosLectorQR');camara=instancia;
     observadorCamara=new MutationObserver(()=>{if(!vigente()){void pararCamara();}});observadorCamara.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class']});
     await instancia.start({facingMode:'environment'},{fps:8,qrbox:180},async raw=>{
      if(leido||turno!==turnoCamara||v!==version||!vigente()||!uuidV15(String(raw||'').trim()))return;
      leido=true;codigo.value=String(raw).trim();try{await buscarCodigo(codigo.value);}catch(e){if(v===version&&vigente())error(e.message);}
     },()=>{});
    }catch(e){if(turno===turnoCamara&&v===version&&vigente()){await pararCamara();lector.hidden=true;parar.hidden=true;error('No se pudo abrir la cámara. Puedes pegar el código del QR.');}}
    finally{
     if(instancia&&(turno!==turnoCamara||v!==version||!vigente())){
      if(camara===instancia)await pararCamara();else{try{await instancia.stop();}catch{}try{instancia.clear();}catch{}}
     }
     abriendoCamara=false;if(v===version&&vigente())abrir.disabled=!!camara;
    }
   }
   await abrirCamara();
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
   if(accion==='reactivar'&&moderno()&&aceptada(t))contenido.append(n('p','Para corregir solo el nombre, vuelve atrás y pulsa «Reactivar nombre». Reactivar el envío quita la aceptación actual.','mgk-envios-aviso'));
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
