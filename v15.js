/* MAGGYK TICKET IA V15. Las decisiones de pago y acceso son del servidor. */
'use strict';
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
const tipoV15 = t => t.consumiciones===3?'3 copas':t.consumiciones+' consumiciones';
const adminV15 = (accion,datos) => rpc('mgk_v15_admin',{p_accion:accion,p_datos:datos});
const repartoV15 = (token,accion,datos={}) => rpc('mgk_v15_reparto',{p_token:token,p_accion:accion,p_datos:datos});
function nodoV15(tag,txt,clase){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(clase)n.className=clase;return n;}
function botonV15(txt,fn,clase='secondary'){const b=nodoV15('button',txt,clase);b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn();}catch(e){aviso(e.message||'Error de conexión');}finally{b.disabled=false;}};return b;}
function whatsappV15(texto,tel=''){const a=nodoV15('a','Abrir WhatsApp','whatsapp');a.href='https://wa.me/'+tel+'?text='+encodeURIComponent(texto);a.target='_blank';a.rel='noopener noreferrer';return a;}
function claveV15(k){try{let x=localStorage.getItem(k);if(!x){x=crypto.randomUUID();localStorage.setItem(k,x);}return x;}catch{return crypto.randomUUID();}}
function borrarClaveV15(k){try{localStorage.removeItem(k);}catch{}}
let consultasV15=0;
async function cargarGruposV15(){
 const panel=el('v15Reservas'),ev=el('eventos').value,seq=++consultasV15;
 panel.replaceChildren();
 if(rolActual!=='admin'||!ev)return;
 panel.append(nodoV15('p','Consultando reservas…'));
 try{
  const grupos=await adminV15('listar',{evento:ev});if(seq!==consultasV15||ev!==el('eventos').value)return;
  panel.replaceChildren(nodoV15('h3','Reservas guardadas'));
  if(!grupos.length)panel.append(nodoV15('p','No hay reservas V15 en este evento.'));
  for(const g of grupos)panel.append(tarjetaAdminV15(g));
 }catch(e){if(seq===consultasV15)panel.replaceChildren(nodoV15('p','No se han podido cargar las reservas: '+e.message));}
}
function tarjetaAdminV15(g){
 const a=nodoV15('article',undefined,'v15-card');
 a.append(nodoV15('h3',g.nombre),nodoV15('p',g.entradas.length+' entradas · '+g.entradas.filter(t=>t.envio==='confirmado').length+' enviadas · '+g.entradas.filter(t=>t.utilizada).length+' accesos registrados'),nodoV15('p','Total '+eurosV15(g.total)+' · Recibido '+eurosV15(g.abonado)),nodoV15('h3',Number(g.pendiente)>0?'PENDIENTE '+eurosV15(g.pendiente)+' · acceso bloqueado':'PAGO COMPLETO · acceso habilitado'));
 if(Number(g.pendiente)>0){
  const label=nodoV15('label','Importe recibido (€)'),importe=document.createElement('input');
  importe.type='number';importe.min='0.01';importe.max=String(g.pendiente);importe.step='0.01';importe.value=String(g.pendiente);label.append(importe);
  const metodo=document.createElement('select');for(const x of ['efectivo','tarjeta','transferencia','otro'])metodo.append(new Option(x,x));
  const metodoLabel=nodoV15('label','Método de pago');metodoLabel.append(metodo);
  a.append(label,metodoLabel,botonV15('Confirmar pago recibido',async()=>{
   const n=Number(importe.value);if(!Number.isFinite(n)||n<=0||n>Number(g.pendiente)||Math.abs(n*100-Math.round(n*100))>1e-6)throw Error('Importe inválido');
   if(!confirm('¿Confirmas que MAGGYK ha recibido '+eurosV15(n)+' de '+g.nombre+'? No realiza ningún cargo bancario.'))return;
   const k='mgk_v15_pago_'+g.id+'_'+n+'_'+metodo.value;
   await adminV15('pagar',{grupo:g.id,solicitud:claveV15(k),importe:n,metodo:metodo.value});borrarClaveV15(k);
   await cargarGruposV15();await cargarAforoV15();aviso('Pago recibido registrado en la reserva.');
  }));
 }
 const u=linkV15('grupo',g.token);
 a.append(nodoV15('p','Enlace privado del responsable: permite repartir las entradas. No lo compartas con todo el grupo.'));
 const aWA=whatsappV15('MAGGYK · '+g.nombre+'\nReparte las entradas individualmente desde tu enlace privado:\n'+u);aWA.textContent='Compartir reserva con responsable';a.append(aWA);
 const ver=nodoV15('a','Abrir reparto privado');ver.href=u;ver.target='_blank';ver.rel='noopener noreferrer';a.append(ver);
 a.append(botonV15('Imprimir tickets de consumiciones',async()=>{
  const items=[];
  for(const t of g.entradas){if(t.anulada)continue;const x=await rpc('mgk_v15_ticket',{p_token:t.invitacion});if(!x)throw Error('La entrada ya no está disponible');items.push({t:x,tipo:tipoV15(x),evento:x.evento});}
  if(!items.length)throw Error('No hay entradas disponibles');
  const anterior=lote;lote=items;try{el('imprimirGrupo').onclick();}finally{lote=anterior;}
 }));
 return a;
}
ejecutar(fg,async f=>{
 const ev=el('eventos').value;if(!ev)throw Error('Selecciona un evento activo');
 const datos={evento:ev,nombre:String(f.get('nombre')).trim(),copas:Number(f.get('copas')),bebidas:Number(f.get('refrescos')),precio_copas:Number(f.get('pc')),precio_bebidas:Number(f.get('pr')),anticipo:Number(f.get('anticipo')),ropero:f.has('ropero')};
 const total=datos.copas*datos.precio_copas+datos.bebidas*datos.precio_bebidas;
 if(datos.copas+datos.bebidas<1||datos.copas+datos.bebidas>100||datos.anticipo>total||datos.anticipo<0)throw Error('Revisa el número de entradas y el anticipo.');
 if(!confirm('Crear '+(datos.copas+datos.bebidas)+' entradas REALES para '+datos.nombre+' · Total '+eurosV15(total)+' · anticipo ya recibido '+eurosV15(datos.anticipo)+'?'))return;
 const k='mgk_v15_grupo_'+JSON.stringify(datos);
 await adminV15('crear',{...datos,solicitud:claveV15(k)});borrarClaveV15(k);
 fg.reset();resumenGrupo();await cargarGruposV15();await cargarAforoV15();aviso('Reserva creada. Los QR se han guardado y pueden recuperarse desde cualquier dispositivo autorizado.');
});
const cargarEventosAnteriorV15=cargarEventos;
cargarEventos=async()=>{await cargarEventosAnteriorV15();await Promise.all([cargarGruposV15(),cargarAforoV15()]);};
el('recargar').onclick=cargarEventos;
el('eventos').addEventListener('change',()=>{el('v15Puerta').replaceChildren();aviso('');cargarGruposV15();cargarAforoV15();});
const abrirGrupoAnteriorV15=el('abrirGrupo').onclick;
el('abrirGrupo').onclick=()=>{abrirGrupoAnteriorV15();if(!el('grupo').hidden){lote=[];el('enlacesGrupo').replaceChildren();el('listaGrupo').replaceChildren();el('imprimirGrupo').hidden=true;fg.hidden=false;el('v15Reservas').hidden=false;cargarGruposV15();}};
const rosaAnteriorV15=el('recuperarRosa').onclick;
el('recuperarRosa').onclick=async()=>{await rosaAnteriorV15();fg.hidden=true;el('v15Reservas').hidden=true;};
async function cargarAforoV15(){
 const v=el('v15Aforo'),ev=el('eventos').value;if(!ev){v.textContent='Selecciona un evento activo.';return;}
 try{const a=await rpc('mgk_v15_aforo',{p_evento:ev});if(ev===el('eventos').value)v.textContent='Aforo '+a.aforo+' · Entradas emitidas '+a.emitidas+' · Accesos registrados '+a.accesos;}
 catch(e){if(ev===el('eventos').value)v.textContent='Aforo no disponible. Actualiza la lista.';}
}
validar=async function(c){
 if(ocupado)return;const box=el('v15Puerta');box.replaceChildren();box.dataset.state='error';
 if(!el('eventos').value)throw Error('Selecciona un evento');if(!uuidV15(c))throw Error('Código QR inválido');
 if(rolActual!=='admin'&&rolActual!=='portero')throw Error('Sesión no autorizada');
 ocupado=true;
 try{
  const r=await rpc('mgk_validar',{p_evento:el('eventos').value,p_codigo:c,p_accion:el('accion').value});
  box.dataset.state=r.estado==='VALIDA'?'VALIDA':r.estado==='PENDIENTE_PAGO'?'PENDIENTE_PAGO':'error';
  const mensajes={VALIDA:'AUTORIZADA',PENDIENTE_PAGO:'NO DEJAR PASAR · PAGO PENDIENTE',DUPLICADA:'NO DEJAR PASAR · QR YA UTILIZADO',FUERA_HORARIO:'NO DEJAR PASAR · EVENTO NO DISPONIBLE',NO_EXISTE:'QR NO VÁLIDO PARA ESTE EVENTO',ANULADA:'ENTRADA ANULADA',SIN_ACCESO:'PRIMERO DEBE VALIDAR LA ENTRADA',SIN_CONSUMICIONES:'SIN CONSUMICIONES DISPONIBLES',SIN_ROPERO:'ROPERO NO DISPONIBLE'};
  box.append(nodoV15('h2',mensajes[r.estado]||'Operación rechazada'),nodoV15('p',[r.cliente,r.grupo].filter(Boolean).join(' · ')));
  if(r.estado==='PENDIENTE_PAGO')box.append(nodoV15('h3','Faltan '+eurosV15(r.pendiente)),nodoV15('p','Esperar a que llegue el responsable y administración confirme el cobro. Volver a escanear después.'));
  if(r.estado==='VALIDA')box.append(nodoV15('h3','PAGADO · Pendiente 0,00 €'),nodoV15('p','Consumiciones restantes: '+(r.restantes??'—')));
  if(r.estado==='VALIDA')el('codigo').value='';
  aviso('');await cargarAforoV15();
 }catch(e){box.append(nodoV15('h2','NO SE HA VALIDADO'),nodoV15('p','No autorices el acceso. Revisa la conexión e inténtalo de nuevo.'));throw e;}
 finally{ocupado=false;}
};
function publicPanelV15(titulo){
 login.hidden=true;menu.hidden=true;const panel=nodoV15('main',undefined,'panel');panel.append(nodoV15('h2',titulo));document.body.insertBefore(panel,document.querySelector('footer'));return panel;
}
async function abrirPublicoV15(tipo,token){
 const panel=publicPanelV15(tipo==='grupo'?'Reparto de entradas MAGGYK':'Tu entrada MAGGYK');
 const status=nodoV15('p','Comprobando enlace…');status.setAttribute('role','status');panel.append(status);
 if(!uuidV15(token)){status.textContent='Enlace inválido';return;}
 cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const contenido=nodoV15('div');panel.append(contenido);
 async function cargar(){
  try{
   const datos=tipo==='grupo'?await repartoV15(token,'ver'):await rpc('mgk_v15_ticket',{p_token:token});
   if(!datos)throw Error('Entrada no disponible');
   status.textContent='';contenido.replaceChildren();
   if(tipo==='entrada'){
    contenido.append(nodoV15('h3',datos.cliente),nodoV15('p',tipoV15(datos)+(datos.ropero?' · Ropero incluido':'')),nodoV15('h3',datos.utilizada?'QR YA UTILIZADO':datos.pagada?'PAGO COMPLETO':'PAGO PENDIENTE · acceso bloqueado'));
    dibujarEntrada(datos,datos.evento,tipoV15(datos));
    const img=document.createElement('img');img.src=el('qr').toDataURL();img.style.width='100%';img.alt='Entrada digital MAGGYK con código QR';contenido.append(img);
    contenido.append(nodoV15('p','El estado se comprueba nuevamente en puerta. No compartas tu QR.'));
    return;
   }
   contenido.append(nodoV15('h3',datos.nombre),nodoV15('p',datos.entradas.filter(t=>t.envio==='confirmado').length+' de '+datos.entradas.length+' envíos confirmados · '+datos.entradas.filter(t=>t.envio!=='confirmado').length+' pendientes'));
   for(const t of datos.entradas){
    const a=nodoV15('article',undefined,'v15-card');contenido.append(a);
    a.append(nodoV15('h3',(t.envio==='confirmado'?'✓ ENVIADA':t.envio==='preparado'?'ENVÍO PREPARADO':'PENDIENTE')+' · '+t.cliente),nodoV15('p',tipoV15(t)+(t.ropero?' · Ropero':'')));
    if(t.anulada||t.utilizada){a.append(nodoV15('p',t.anulada?'Entrada anulada':'Entrada utilizada'));continue;}
    const err=nodoV15('p');err.setAttribute('role','status');
    const u=linkV15('entrada',t.invitacion);
    if(t.envio!=='confirmado'){
     const nom=document.createElement('input'),tel=document.createElement('input');nom.placeholder='Nombre del invitado';nom.value=t.invitado||'';nom.maxLength=120;tel.type='tel';tel.placeholder='WhatsApp (+34)';tel.value=t.telefono||'';
     a.append(nom,tel,botonV15('Guardar asignación',async()=>{try{await repartoV15(token,'asignar',{entrada:t.id,nombre:nom.value.trim(),telefono:telefonoWhatsApp(tel.value)});await cargar();}catch(e){err.textContent=e.message;}}));
    }
    if(t.envio!=='pendiente'){
     a.append(nodoV15('p','Asignada a '+t.invitado));
     const wa=whatsappV15('Hola '+t.invitado+', esta es tu entrada individual MAGGYK:\n'+u,t.telefono);wa.textContent=t.envio==='confirmado'?'Reenviar al mismo invitado':'Enviar entrada por WhatsApp';a.append(wa);
     if(t.envio==='preparado')a.append(botonV15('Confirmar que ya la he enviado',async()=>{try{if(!confirm('¿Has enviado esta entrada por WhatsApp?'))return;await repartoV15(token,'confirmar',{entrada:t.id});await cargar();}catch(e){err.textContent=e.message;}}));
    }
    a.append(err);
   }
  }catch(e){status.textContent=e.message||'No se pudo consultar el enlace';contenido.replaceChildren();}
 }
 panel.append(botonV15('Actualizar estado',cargar));
 await cargar();
}
const hashV15=location.hash.match(/^#(grupo|entrada)=([^&]+)$/);
if(hashV15)abrirPublicoV15(hashV15[1],hashV15[2]).catch(e=>{const p=document.querySelector('main.panel');if(p)p.append(nodoV15('p','Conexión no disponible. Recarga la página.'));});
else if(!location.hash.startsWith("#resguardo=")&&!abrirAvisoSalida()&&!abrirRoperoPublico()&&!abrirEntradasPublicas())iniciar();

