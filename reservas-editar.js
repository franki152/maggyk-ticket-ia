/* Edición de reservas: cada cambio se valida y confirma en el servidor. */
'use strict';
(() => {
 const node=(tag,text,clase)=>nodoV15(tag,text,clase);
 const activas=g=>(g.entradas||[]).filter(t=>!t.anulada);
 const dinero=n=>eurosV15(n);
 const centimos=n=>Math.round(Number(n)*100);
 const solicitudes=new Map();
 const cantidad=(n,nombre,min=0,max=100)=>{
  const value=Number(n);if(String(n).trim()===''||!Number.isInteger(value)||value<min||value>max)throw Error('Revisa '+nombre+'.');return value;
 };
 const importe=(n,nombre)=>{
  const value=Number(n);if(String(n).trim()===''||!Number.isFinite(value)||value<0||value>1000000||Math.abs(value*100-Math.round(value*100))>0.00001)throw Error('Revisa '+nombre+'; usa como máximo dos decimales.');return value;
 };
 const resumen=g=>({personas:activas(g).length,total:Number(g.total),abonado:Number(g.abonado),pendiente:Number(g.pendiente)});
 const tipoIva=g=>[10,21].includes(Number(g.iva_tipo))?Number(g.iva_tipo):0;
 const baseCents=g=>tipoIva(g)?activas(g).reduce((s,t)=>s+centimos(t.precio),0):centimos(g.total);
 const totalConCambio=(g,delta)=>{const base=baseCents(g)+delta;return (base+Math.round(base*tipoIva(g)/100))/100;};
 const ivaTexto=g=>tipoIva(g)?' · IVA '+tipoIva(g)+' % aparte':'';
 const sinIva=g=>tipoIva(g)?', sin IVA':'';
 const minutosBarra=g=>Number(g.barra_libre_minutos??0);
 const textoBarra=g=>'Barra libre · '+duracionBarraMGK(minutosBarra(g));
 const precioComun=tickets=>tickets.every(t=>centimos(t.precio)===centimos(tickets[0].precio))?tickets[0]?.precio:'';

 function horaMadrid(value){
  if(!value)return '';
  const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';
  return date.toLocaleTimeString('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hour12:false});
 }
 function fechaMadrid(value){
  if(!value)return '';
  const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');
 }
 function nuevaSolicitud(grupo,accion,datos){
  const firma=JSON.stringify(datos),key=grupo+'_'+accion,saved=solicitudes.get(key);
  if(saved?.firma===firma&&uuidV15(saved.solicitud))return {key,solicitud:saved.solicitud};
  const solicitud=crypto.randomUUID();solicitudes.set(key,{firma,solicitud});
  return {key,solicitud};
 }
 function revision(g){if(typeof g?.revision!=='string'||!g.revision)throw Error('No se pudo comprobar la versión de la reserva. Actualiza e inténtalo de nuevo.');return g.revision;}
 // Leaving a subview must not restore its old balance. Read the reservation
 // again; if another confirmed operation updates it meanwhile, read once more.
 window.volverReservaActualMGK=async function(host,id,leer){
  const cache=()=>JSON.stringify(gruposGuardadosV15.find(g=>g.id===id)||null);
  for(let intento=0;intento<2;intento++){
   const antes=cache(),actual=await leer();if(!host.isConnected)return;
   if(antes!==cache())continue;
   revision(actual);
   if(actual.id!==id||!Array.isArray(actual.entradas)||!Number.isFinite(Number(actual.total))||!Number.isFinite(Number(actual.abonado))||!Number.isFinite(Number(actual.pendiente)))throw Error('No se pudo comprobar la reserva. Vuelve a pulsar Volver.');
   const tarjeta=tarjetaAdminV15(actual),i=gruposGuardadosV15.findIndex(g=>g.id===id);if(i>=0)gruposGuardadosV15[i]=actual;
   host.replaceWith(tarjeta);
   const estado=tarjeta.querySelector('[data-cobro-estado]');
   if(estado?.textContent&&!estado.closest('[hidden]')&&el('resultado').textContent===estado.textContent)aviso('');
   return;
  }
  throw Error('La reserva cambió. Vuelve a pulsar Volver para actualizarla.');
 };
 window.abrirEditorReservaMGK=async function(reserva,host){
  const local=window.localActualMGK?.id;
  const autorizado=()=>{
   if(rolActual!=='admin'||menu.hidden||location.hash||typeof esPersonalMGK==='function'&&esPersonalMGK())throw Error('Solo el jefe puede modificar esta reserva.');
   if(window.mgkCambiandoLocal||window.localActualMGK?.id!==local)throw Error('El local ha cambiado. Abre otra vez la reserva.');
  };
  autorizado();
  let grupo,ocupado=false,versionVista=0;
  const borradores={};
  const pedir=async(accion,datos)=>{
   autorizado();window.mgkPeticionesLocal=(window.mgkPeticionesLocal||0)+1;
   try{const r=await rpc('mgk_reserva_editar',{p_accion:accion,p_datos:datos});autorizado();return r;}
   finally{window.mgkPeticionesLocal--;}
  };
  host.classList.add('mgk-editor-reserva');host.setAttribute('aria-busy','true');
  host.replaceChildren(node('p','Consultando la reserva…','mgk-edit-ayuda'));
  try{grupo=await pedir('ver',{grupo:reserva.id});revision(grupo);if(!Array.isArray(grupo.entradas)||grupo.id!==reserva.id)throw Error('Reserva no disponible.');}
  catch(e){if(host.isConnected)mostrarListaReservasV15();throw e;}
  finally{host.removeAttribute('aria-busy');}
  if(!host.isConnected)return;
  function boton(text,fn,{id,clase='secondary'}={}){
   const b=node('button',text,clase);b.type='button';if(id)b.id=id;
   b.onclick=async()=>{if(ocupado)return;try{autorizado();await fn();}catch(e){error(e.message||'No se pudo confirmar. Comprueba la conexión.');}};return b;
  }
  let cuerpo,estado,titulo;
  function base(nombre,volver=menuEdicion){
   versionVista++;host.replaceChildren();delete host.dataset.editError;delete host.dataset.stale;host.classList.add('mgk-editor-reserva');
   const top=node('div',undefined,'mgk-edit-cabecera');
   top.append(boton('‹ Volver',volver,{id:'editarReservaVolver'}),node('p',grupo.nombre));
   titulo=node('h3',nombre);titulo.id='editarReservaTitulo';
   cuerpo=node('div',undefined,'mgk-edit-contenido');estado=node('p',undefined,'mgk-edit-estado');estado.id='editarReservaEstado';estado.setAttribute('role','status');estado.tabIndex=-1;
   host.append(top,titulo,estado,cuerpo);
  }
  function error(text){
   if(!host.isConnected)return;host.dataset.editError='true';estado.textContent=text;estado.setAttribute('role','alert');estado.focus();
   if(/revisi[oó]n|versi[oó]n|actualiz|ha cambiado|modificad/i.test(text)&&!host.querySelector('#editarReservaActualizar')){host.dataset.stale='true';host.append(boton('Actualizar reserva',async()=>{const nueva=await pedir('ver',{grupo:grupo.id});revision(nueva);grupo=nueva;for(const k of Object.keys(borradores))delete borradores[k];menuEdicion();},{id:'editarReservaActualizar'}));}
  }
  function dato(nombre,label,type,value,extra={}){
   const l=node('label',label),i=document.createElement(type==='select'?'select':'input');i.id='editarReserva_'+nombre;i.name=nombre;
   if(type!=='select')i.type=type;
   for(const [key,val]of Object.entries(extra))if(key==='options'){for(const [v,t]of val)i.append(new Option(t,String(v)));}else i[key]=val;
   if(type==='checkbox')i.checked=!!value;else i.value=String(value??'');l.append(i);return {label:l,input:i};
  }
  function fila(...labels){const r=node('div',undefined,'mgk-edit-fila');r.append(...labels);return r;}
  function ayuda(text){return node('p',text,'mgk-edit-ayuda');}
  function formulario(fn){const f=node('form');f.noValidate=true;f.onsubmit=e=>{e.preventDefault();if(!ocupado)try{autorizado();fn();}catch(err){error(err.message);}};cuerpo.append(f);return f;}
  function continuar(f,text='Revisar cambios'){const b=node('button',text);b.id='editarReservaRevisar';b.type='submit';f.append(b);}
  async function salir(){
   if(ocupado)return;ocupado=true;versionVista++;
   const controles=[...host.querySelectorAll('button,input,select')].map(c=>[c,c.disabled]);for(const [c]of controles)c.disabled=true;
   host.setAttribute('aria-busy','true');estado.textContent='Actualizando reserva…';
   try{await window.volverReservaActualMGK(host,grupo.id,()=>pedir('ver',{grupo:grupo.id}));}
   catch(e){error('No se pudo actualizar la reserva. Vuelve a pulsar Volver para reintentar.');}
   finally{ocupado=false;host.removeAttribute('aria-busy');for(const [c,disabled]of controles)if(c.isConnected)c.disabled=disabled;}
  }
  function menuEdicion(){
   base('Modificar reserva',salir);
   cuerpo.append(ayuda(cantidadMGK(activas(grupo).length,'persona')+' · Responsable incluido · '+dinero(grupo.total)+ivaTexto(grupo)));
   const barra=minutosBarra(grupo)>0;
   if(barra)cuerpo.append(ayuda(textoBarra(grupo)));
   const opciones=[['datos','Datos del evento','Nombre, fecha y horario',editarDatos],['anadir','Añadir personas','Más entradas en esta reserva',barra?anadirBarra:()=>anadirPersonas(1)],['oferta','Cambiar ofertas',barra?'Precio y ropero de la barra libre':'Bebidas, consumiciones, precio y ropero',elegirOferta],['cobro','Corregir cobro','Modificar el total ya recibido',editarCobro],['fusionar','Unir otra reserva','Juntar, por ejemplo, una ampliación',elegirUnion]];
   for(const [key,text,desc,fn]of opciones){const b=boton('',fn,{id:'editarReserva_'+key,clase:'secondary mgk-edit-opcion'});b.append(node('strong',text),node('span',desc));cuerpo.append(b);}
   cuerpo.append(ayuda('Las entradas existentes conservan sus códigos QR.'));
  }
  function editarDatos(){
   base('Datos del evento');
   const d=borradores.datos||{nombre:grupo.nombre,fecha:grupo.evento?.fecha_local||fechaMadrid(grupo.evento?.fecha),inicio:grupo.evento?.inicio_local||horaMadrid(grupo.evento?.fecha),fin:grupo.evento?.fin_local||horaMadrid(grupo.evento?.fecha_fin)};
   const nombre=dato('nombre','Nombre del evento','text',d.nombre,{required:true,maxLength:120}),fecha=dato('fecha','Fecha','date',d.fecha,{required:true}),inicio=dato('inicio','Inicio','time',d.inicio,{required:true}),fin=dato('fin','Fin','time',d.fin,{required:true});
   const f=formulario(()=>{
    const nuevo={nombre:nombre.input.value.trim(),fecha:fecha.input.value,inicio:inicio.input.value,fin:fin.input.value};
    if(!nuevo.nombre||nuevo.nombre.length>120)throw Error('Escribe el nombre del evento.');
    if(!fecha.input.checkValidity()||!/^\d{4}-\d{2}-\d{2}$/.test(nuevo.fecha))throw Error('Selecciona una fecha válida.');
    if(!/^\d{2}:\d{2}$/.test(nuevo.inicio)||!/^\d{2}:\d{2}$/.test(nuevo.fin))throw Error('Completa el horario del evento.');
    const duracion=minutosEventoMGK(nuevo.inicio,nuevo.fin,nuevo.fecha);
    if(!Number.isFinite(duracion))throw Error('Revisa el horario. La hora debe existir en Madrid para esa fecha.');
    if(minutosBarra(grupo)>duracion)throw Error('El evento debe durar al menos lo mismo que la barra libre ('+duracionBarraMGK(minutosBarra(grupo))+').');
    borradores.datos=nuevo;
    revisar('editar',nuevo,resumen(grupo),[nuevo.nombre,nuevo.fecha+' · '+nuevo.inicio+'–'+nuevo.fin],editarDatos);
   });
   f.append(nombre.label,fecha.label,fila(inicio.label,fin.label),ayuda('Si la hora de fin es anterior al inicio, termina al día siguiente.'));continuar(f);
  }
  function anadirBarra(){
   base('Añadir personas');
   const actuales=activas(grupo),d=borradores.anadir||{bebidas:'',precio_bebidas:precioComun(actuales),ropero:false};
   const personas=dato('bebidas','Personas que se añaden','number',d.bebidas,{min:1,max:100-actuales.length,step:1});
   const precio=dato('precio_bebidas','Precio por persona (€'+sinIva(grupo)+')','number',d.precio_bebidas,{min:0,max:10000,step:'0.01'});
   const ropero=dato('ropero','Ropero incluido en las nuevas entradas','checkbox',d.ropero);
   ropero.label.classList.add('mgk-edit-checkbox');
   const f=formulario(()=>{
    const n=cantidad(personas.input.value,'el número de personas',1);
    if(actuales.length+n>100)throw Error('Esta reserva admite hasta 100 personas en total.');
    const unidad=importe(precio.input.value,'el precio de la barra libre');
    if(unidad>10000)throw Error('El precio por persona no puede superar los 10.000 €.');
    const datos={copas:0,bebidas:n,num_copas:3,num_bebidas:1,precio_copas:0,precio_bebidas:unidad,ropero:ropero.input.checked,barra_libre_minutos:minutosBarra(grupo)};
    borradores.anadir=datos;
    const total=totalConCambio(grupo,n*centimos(unidad));
    revisar('anadir',datos,{...resumen(grupo),personas:actuales.length+n,total,pendiente:(centimos(total)-centimos(grupo.abonado))/100},
     [textoBarra(grupo)+' · '+n+' × '+dinero(unidad)+sinIva(grupo),datos.ropero?'Con ropero':'Sin ropero'],anadirBarra);
   });
   f.append(ayuda(textoBarra(grupo)),ayuda('Ahora hay '+cantidadMGK(actuales.length,'persona')+'. Las nuevas entradas mantienen la misma duración.'),fila(personas.label,precio.label),ropero.label);
   continuar(f);
  }
  function anadirPersonas(paso){
   const d=borradores.anadir||(borradores.anadir={copas:0,bebidas:0,num_copas:3,num_bebidas:2,precio_copas:30,precio_bebidas:15,ropero:false});
   base('Añadir personas · '+paso+' de 2',paso===1?menuEdicion:()=>anadirPersonas(1));
   if(paso===1){
    const copas=dato('copas','Personas con copas','number',d.copas,{min:0,max:100,step:1}),bebidas=dato('bebidas','Con otras bebidas','number',d.bebidas,{min:0,max:100,step:1});
    const nc=dato('num_copas','Copas por persona','select',d.num_copas,{options:[[1,'1'],[2,'2'],[3,'3']]}),nb=dato('num_bebidas','Bebidas por persona','select',d.num_bebidas,{options:[[1,'1'],[2,'2'],[3,'3']]});
    const f=formulario(()=>{
     if(copas.input.validity.badInput||bebidas.input.validity.badInput)throw Error('Revisa el número de personas.');
     const a=cantidad(copas.input.value||'0','las personas con copas'),b=cantidad(bebidas.input.value||'0','las personas con otras bebidas');
     if(a+b<1)throw Error('Indica cuántas personas quieres añadir.');
     if(activas(grupo).length+a+b>100)throw Error('Esta reserva admite hasta 100 personas en total.');
     const numCopas=a?cantidad(nc.input.value,'las copas por persona',1,3):d.num_copas,numBebidas=b?cantidad(nb.input.value,'las bebidas por persona',1,3):d.num_bebidas;
     Object.assign(d,{copas:a,bebidas:b,num_copas:numCopas,num_bebidas:numBebidas});anadirPersonas(2);
    });
    const ajustar=()=>{nc.input.disabled=Number(copas.input.value||0)===0;nb.input.disabled=Number(bebidas.input.value||0)===0;nc.label.hidden=nc.input.disabled;nb.label.hidden=nb.input.disabled;};copas.input.addEventListener('input',ajustar);bebidas.input.addEventListener('input',ajustar);ajustar();
    f.append(ayuda('Ahora hay '+cantidadMGK(activas(grupo).length,'persona')+'. Escribe solo las que se añaden.'),fila(copas.label,bebidas.label),fila(nc.label,nb.label),ayuda('Otras bebidas: cerveza, tinto de verano o refresco. El responsable ya está incluido.'));continuar(f,'Siguiente');
   }else{
    const pc=dato('precio_copas','Copas (€ / persona'+sinIva(grupo)+')','number',d.precio_copas,{min:0,step:'0.01'}),pb=dato('precio_bebidas','Otras bebidas (€ / persona'+sinIva(grupo)+')','number',d.precio_bebidas,{min:0,step:'0.01'}),rop=dato('ropero','Ropero incluido en las nuevas entradas','checkbox',d.ropero);rop.label.classList.add('mgk-edit-checkbox');
    pc.input.disabled=!d.copas;pb.input.disabled=!d.bebidas;pc.label.hidden=!d.copas;pb.label.hidden=!d.bebidas;
    // Keep each draft price when returning to the first step. A category with
    // no people contributes zero to this request, without becoming free if
    // the owner selects it again before saving.
    const recordar=()=>{if(d.copas)d.precio_copas=pc.input.value;if(d.bebidas)d.precio_bebidas=pb.input.value;d.ropero=rop.input.checked;};
    for(const input of [pc.input,pb.input,rop.input]){input.addEventListener('input',recordar);input.addEventListener('change',recordar);}
    const f=formulario(()=>{
     const precioCopas=d.copas?importe(pc.input.value,'el precio de copas'):0,precioBebidas=d.bebidas?importe(pb.input.value,'el precio de otras bebidas'):0;
     if(d.copas)d.precio_copas=precioCopas;if(d.bebidas)d.precio_bebidas=precioBebidas;d.ropero=rop.input.checked;
     const datos={...d,precio_copas:precioCopas,precio_bebidas:precioBebidas},total=totalConCambio(grupo,d.copas*centimos(precioCopas)+d.bebidas*centimos(precioBebidas));
     const reparto=d.copas+d.bebidas===1?'Se añade 1 persona '+(d.copas?'con copas.':'con otras bebidas.'):'Se añaden '+cantidadMGK(d.copas,'persona')+' con copas y '+d.bebidas+' con otras bebidas.';
     revisar('anadir',datos,{...resumen(grupo),personas:activas(grupo).length+d.copas+d.bebidas,total,pendiente:(centimos(total)-centimos(grupo.abonado))/100},[reparto,'El responsable sigue incluido en el total.'],()=>anadirPersonas(2));
    });
    f.append(ayuda(activas(grupo).length+' → '+(activas(grupo).length+d.copas+d.bebidas)+' personas'),fila(pc.label,pb.label),rop.label,ayuda('Los nuevos QR se añaden al mismo enlace de la reserva.'));continuar(f);
   }
  }
  function editarCobro(){
   base('Corregir el total recibido');
   const d=borradores.cobro||{abonado:grupo.abonado,motivo:''};
   const ab=dato('abonado','Total recibido hasta ahora (€)','number',d.abonado,{min:0,max:grupo.total,step:'0.01'}),mot=dato('motivo','Motivo de la corrección','text',d.motivo,{required:true,maxLength:200,placeholder:'Ej. Anticipo registrado por error'});
   const f=formulario(()=>{const abonado=importe(ab.input.value,'el total recibido');if(centimos(abonado)>centimos(grupo.total))throw Error('El total recibido no puede superar el precio total de la reserva.');const motivo=mot.input.value.trim();if(motivo.length<3)throw Error('Escribe el motivo de la corrección.');borradores.cobro={abonado,motivo};revisar('editar',{abonado,motivo},{...resumen(grupo),abonado,pendiente:(centimos(grupo.total)-centimos(abonado))/100},['Sustituye el total recibido; no añade otro cobro.','Motivo: '+motivo],editarCobro);});
   f.append(ayuda('Registrado: '+dinero(grupo.abonado)+' de '+dinero(grupo.total)),ab.label,mot.label,ayuda('Para un pago nuevo, utiliza «Cobrar». Esta corrección no realiza cargos ni reembolsos.'));continuar(f);
  }
  function elegirOferta(){
   base('Cambiar ofertas');
   const opciones=minutosBarra(grupo)?[['barra_libre','Todas las entradas con barra libre']]:[['copas','Todas las entradas con copas'],['bebidas','Todas las entradas con otras bebidas']];
   opciones.push(['una','Una entrada concreta']);
   const alcance=dato('alcance','Qué entradas modificar','select',opciones[0][0],{options:opciones});
   const persona=dato('entrada','Entrada','select','',{options:ordenarEntradasMGK(activas(grupo)).map(t=>[t.id,tituloEntradaMGK(t,grupo)])});persona.label.hidden=true;
   alcance.input.onchange=()=>{persona.label.hidden=alcance.input.value!=='una';};
   const f=formulario(()=>{const tickets=activas(grupo).filter(t=>alcance.input.value==='una'?t.id===persona.input.value:alcance.input.value==='barra_libre'||esCopaV16(t)===(alcance.input.value==='copas'));if(!tickets.length)throw Error('No hay entradas con esa oferta.');editarOferta(tickets);});
   f.append(alcance.label,persona.label,ayuda('Se conservan los mismos QR, incluso si ya se enviaron.'));continuar(f,'Siguiente');
  }
  function editarOferta(tickets,anterior={}){
   base('Oferta de '+tickets.length+(tickets.length===1?' persona':' personas'),elegirOferta);
   const barra=minutosBarra(grupo)>0,baseTipo=esCopaV16(tickets[0])?'copas':'bebidas';
   const tipo=barra?null:dato('tipo_consumo','Tipo de bebida','select',anterior.tipo_consumo||baseTipo,{options:[['copas','Copas'],['bebidas','Cerveza, tinto o refresco']]});
   const cons=barra?null:dato('consumiciones','Consumiciones por persona','select',anterior.consumiciones??tickets[0].consumiciones,{options:[[1,'1'],[2,'2'],[3,'3']]});
   const precio=dato('precio','Precio por persona (€'+sinIva(grupo)+')','number',anterior.precio??(barra?precioComun(tickets):tickets[0].precio),{min:0,step:'0.01'});
   const ropero=dato('ropero','Ropero incluido','checkbox',anterior.ropero??tickets.every(t=>t.ropero));ropero.label.classList.add('mgk-edit-checkbox');
   const f=formulario(()=>{
    const d={entradas:tickets.map(t=>t.id),precio:importe(precio.input.value,'el precio'),ropero:ropero.input.checked};
    if(!barra){
     d.tipo_consumo=tipo.input.value;d.consumiciones=Number(cons.input.value);
     if(tickets.some(t=>Number(t.consumidas||0)>d.consumiciones))throw Error('Alguna entrada ya ha consumido más. No puedes reducir esa cantidad.');
     if(tickets.some(t=>Number(t.consumidas||0)>0&&(esCopaV16(t)?'copas':'bebidas')!==d.tipo_consumo))throw Error('No puedes cambiar el tipo de bebida de una entrada que ya consumió.');
    }
    if(d.precio>10000)throw Error('El precio por persona no puede superar los 10.000 €.');
    if(!d.ropero&&tickets.some(t=>t.ropero_utilizado))throw Error('Alguna entrada ya utilizó el ropero. No puedes retirarlo.');
    const total=totalConCambio(grupo,-tickets.reduce((sum,t)=>sum+centimos(t.precio),0)+tickets.length*centimos(d.precio));
    if(centimos(total)<centimos(grupo.abonado))throw Error('El nuevo total sería menor que lo recibido. Revisa primero el cobro registrado.');
    const oferta=barra?textoBarra(grupo)+' · '+tickets.length+' × '+dinero(d.precio)+sinIva(grupo)+(d.ropero?' · Con ropero':' · Sin ropero'):cantidadMGK(tickets.length,'entrada')+' con '+(d.tipo_consumo==='copas'?cantidadMGK(d.consumiciones,'copa'):cantidadMGK(d.consumiciones,'consumición','consumiciones'))+' por persona.';
    revisar('oferta',d,{...resumen(grupo),total,pendiente:(centimos(total)-centimos(grupo.abonado))/100},[oferta,'Los códigos QR y los accesos ya registrados se conservan.'],()=>editarOferta(tickets,d));
   });
   if(barra){
    f.append(ayuda(textoBarra(grupo)),precio.label,ropero.label,ayuda('Se aplicarán el precio y el ropero a todas las entradas seleccionadas. La duración se mantiene.'));
    continuar(f);return;
   }
   f.append(tipo.label,fila(cons.label,precio.label),ropero.label,ayuda('Se aplicará esta oferta a '+tickets.length+(tickets.length===1?' entrada.':' entradas.')+' Se respetan las consumiciones ya utilizadas.'));continuar(f);
  }
  async function elegirUnion(){
   base('Unir otra reserva');cuerpo.append(ayuda('Consultando reservas…'));const vista=versionVista;
   const grupos=await adminV15('listar_todas',{});autorizado();if(vista!==versionVista||!host.isConnected)return;
   const opciones=Array.isArray(grupos)?grupos.filter(g=>g.id!==grupo.id&&!g.cancelada&&g.evento?.activo!==false&&minutosBarra(grupo)===minutosBarra(g)):[];cuerpo.replaceChildren();
   if(minutosBarra(grupo))cuerpo.append(ayuda(textoBarra(grupo)+'. Solo puedes unir reservas con la misma duración de barra libre.'));
   if(!opciones.length){cuerpo.append(ayuda('No hay otra reserva activa compatible que unir.'));return;}
   const sel=dato('origen','Reserva que añadir a '+grupo.nombre,'select','',{options:[['','Selecciona una reserva'],...opciones.map(g=>[g.id,g.nombre+' · '+cantidadMGK(activas(g).length,'persona')])]});
   const f=formulario(async()=>{});f.onsubmit=async e=>{
    e.preventDefault();if(ocupado)return;
    try{if(!sel.input.value)throw Error('Selecciona la reserva que quieres unir.');ocupado=true;const origen=await pedir('ver',{grupo:sel.input.value});revision(origen);if(vista!==versionVista||!host.isConnected)return;
     if(minutosBarra(grupo)!==minutosBarra(origen))throw Error('Las reservas no tienen la misma modalidad o duración de barra libre.');
     if(tipoIva(grupo)!==tipoIva(origen))throw Error('Las reservas tienen distinto tipo de IVA o un desglose fiscal incompatible.');const total=totalConCambio(grupo,baseCents(origen)),abonado=(centimos(grupo.abonado)+centimos(origen.abonado))/100;if(centimos(total)<centimos(abonado))throw Error('El nuevo total sería menor que lo recibido. Revisa los cobros.');const after={personas:activas(grupo).length+activas(origen).length,total,abonado,pendiente:(centimos(total)-centimos(abonado))/100};
     if(after.personas>100)throw Error('La unión superaría las 100 personas que admite una reserva.');
     const unidas=[...activas(grupo),...activas(origen)],copas=unidas.filter(esCopaV16).length;
     const dia=grupo.evento?.fecha_local||fechaMadrid(grupo.evento?.fecha),inicio=grupo.evento?.inicio_local||horaMadrid(grupo.evento?.fecha),fin=grupo.evento?.fin_local||horaMadrid(grupo.evento?.fecha_fin);
     const oferta=minutosBarra(grupo)?textoBarra(grupo)+' · '+unidas.length+' personas':cantidadMGK(copas,'persona')+' con copas · '+(unidas.length-copas)+' con otras bebidas.';
     revisar('fusionar',{origen:origen.id,revision_origen:origen.revision},after,[oferta,'Evento final: '+grupo.nombre+' · '+dia+' · '+inicio+'–'+fin+'.','Los QR y ambos enlaces siguen funcionando. El enlace anterior de '+origen.nombre+' conserva solo '+(activas(origen).length===1?'su única entrada.':'sus '+activas(origen).length+' entradas.')],elegirUnion,{origen});
    }catch(err){error(err.message);}finally{ocupado=false;}
   };
   f.append(sel.label,ayuda('Úsalo si creaste otra reserva para añadir personas al mismo evento. Ambas sumarán sus entradas, pagos y accesos.'));continuar(f);
  }
  function revisar(accion,datos,despues,notas,volver,extra={}){
   base(accion==='fusionar'?'Revisar unión':'Revisar cambios',volver);
   const antes=resumen(grupo),tabla=node('table',undefined,'mgk-edit-comparacion'),caption=node('caption',extra.origen?grupo.nombre+' + '+extra.origen.nombre:'Resumen de la reserva');tabla.append(caption);
   const head=node('tr');for(const text of ['','Ahora','Después'])head.append(node('th',text));const thead=node('thead');thead.append(head);tabla.append(thead);const body=node('tbody');
   for(const [key,label]of [['personas','Personas'],['total','Total'],['abonado','Recibido'],['pendiente','Pendiente']]){const tr=node('tr'),th=node('th',label);th.scope='row';tr.append(th,node('td',key==='personas'?String(antes[key]):dinero(antes[key])),node('td',key==='personas'?String(despues[key]):dinero(despues[key])));body.append(tr);}tabla.append(body);cuerpo.append(tabla);
   for(const text of notas)cuerpo.append(ayuda(text));
   const pago=minutosBarra(grupo)
    ?(despues.pendiente>0?'Acceso permitido · Entrega los pases de barra libre cuando se complete el pago.':'Pago completo · Puedes entregar los pases de barra libre.')
    :(despues.pendiente>0?'Acceso permitido · Vales pendientes hasta completar el pago.':'Pago completo · Puedes entregar los vales.');
   cuerpo.append(node('p',pago,'mgk-edit-pago'));
   let confirmar;
   if(accion==='fusionar'){confirmar=dato('confirmar_union','Confirmo que las dos reservas pertenecen al mismo evento','checkbox',false);confirmar.label.classList.add('mgk-edit-checkbox');cuerpo.append(confirmar.label);}
   const payload={grupo:grupo.id,revision:revision(grupo),...datos};const operacion=nuevaSolicitud(grupo.id,accion,payload);
   const guardar=boton(accion==='fusionar'?'Confirmar unión':'Guardar cambios',async()=>{
    if(confirmar&&!confirmar.input.checked)throw Error('Confirma que las dos reservas pertenecen al mismo evento.');
    ocupado=true;for(const b of host.querySelectorAll('button,input,select'))b.disabled=true;estado.textContent='Guardando…';
    try{
     const actualizado=await pedir(accion,{...payload,solicitud:operacion.solicitud});revision(actualizado);
     if(actualizado.id!==grupo.id||!Array.isArray(actualizado.entradas))throw Error('Respuesta no confirmada. Pulsa de nuevo para comprobar el mismo cambio.');
     solicitudes.delete(operacion.key);
     grupo=actualizado;mostrarResultadoReservaV15(actualizado,accion==='fusionar'?'Reservas unidas · QR conservados':'Cambios guardados · QR conservados');
     await Promise.allSettled([cargarGruposV15(),cargarAforoV15()]);
    }catch(err){error(err.message||'No se pudo confirmar el cambio. Vuelve a pulsar Guardar.');}
    finally{ocupado=false;for(const b of host.querySelectorAll('button,input,select'))b.disabled=false;}
   },{id:'editarReservaConfirmar',clase:''});cuerpo.append(guardar);
   cuerpo.append(boton('Volver a modificar',volver,{id:'editarReservaCorregir'}));
  }
  menuEdicion();
 };
})();
