/* MAGGYK V253: entrada premium, responsable 001 y enlace único de reserva. */
(function instalar250(){
 'use strict';
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const money=n=>Number(n||0).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
 const date=t=>t?new Date(t).toLocaleString('es-ES',{timeZone:'Europe/Madrid',dateStyle:'long',timeStyle:'short'}):'';
 const labelTipo=(tipo,n)=>Number(n)===0?'Sin consumición':Number(n)+' '+(tipo==='copas'?(Number(n)===1?'copa':'copas'):(Number(n)===1?'consumición':'consumiciones'));
 const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v||'');
 const button=(txt,fn,primary=false)=>{const b=node('button',txt,primary?'':'secondary');b.type='button';b.onclick=fn;return b;};
 const base=location.origin+location.pathname;
 const css=node('style',`
 .mgk-grupo250{border:1px solid #bca36d80;border-radius:16px;padding:12px;margin:12px 0;background:linear-gradient(145deg,#241a38,#151224);text-align:left;color:#f8f3ff}
 .mgk-grupo250 h3{margin:0 0 8px;font-size:1.05rem;color:#f4d99e}.mgk-grupo250 p{margin:8px 0;overflow-wrap:anywhere}
 .mgk-grupo250 button,.mgk-grupo250 a{margin:5px 0}.mgk-grupo250 input{margin:4px 0 6px}
 .mgk-grupo250-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0}
 .mgk-grupo250-metrics>div{border:1px solid #ffffff20;border-radius:10px;padding:8px;text-align:center}.mgk-grupo250-metrics strong{display:block;font-size:1.3rem;color:#f4d99e}
 .mgk-grupo250-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px}.mgk-grupo250-actions button{min-width:0;padding:12px 4px;font-size:.9rem}
 .mgk-grupo250 a.mgk-private-link{display:block;color:#f4d99e;text-decoration:underline;padding:10px 0}
 .mgk-grupo250-status{font-size:.88rem;color:#e3cda6;white-space:pre-line}.mgk-grupo250-note{font-size:.83rem;color:#d4cbdf}
 #mgkGrupoInvitado250{max-width:480px;margin:14px auto;padding:10px}#mgkGrupoInvitado250 .mgk-grupo250{padding:16px}
 #mgkGrupoInvitado250 canvas{width:100%;height:auto;display:block;margin:auto;border-radius:14px}
 #mgkGrupoInvitado250 h2{text-align:center;margin:8px 0;color:#f5ddb1}#mgkGrupoInvitado250 label{display:block;margin:10px 0}
 #mgkGrupoInvitado250 .mgk-grupo250-available{font-size:1.15rem;font-weight:bold;text-align:center}
 #ventas249 .venta-ticket{background:transparent!important;color:inherit!important;padding:5px!important;border:1px solid #bca36d60}
 #ventas249 .venta-ticket canvas{border-radius:12px}
 `);document.head.append(css);
 // Shared premium visual design; QR is generated from the original server UUID, never decorative or regenerated locally.
 window.mgkPintarTicket250=function(canvas,info){
  if(!uuid(info.codigo))throw Error('QR no válido');
  const q=qrcode(0,'M');q.addData(info.codigo);q.make();
  canvas.width=900;canvas.height=1320;const g=canvas.getContext('2d');
  const bg=g.createLinearGradient(0,0,900,1320);bg.addColorStop(0,'#100d1c');bg.addColorStop(.46,'#382052');bg.addColorStop(1,'#0d0b16');
  g.fillStyle=bg;g.fillRect(0,0,900,1320);
  const gold=g.createLinearGradient(0,0,900,1320);gold.addColorStop(0,'#f8e5b3');gold.addColorStop(.45,'#a87936');gold.addColorStop(.75,'#f5d992');gold.addColorStop(1,'#9b713b');
  g.strokeStyle=gold;g.lineWidth=3;g.strokeRect(26,26,848,1268);g.lineWidth=1;g.strokeRect(39,39,822,1242);
  // Fine corner accents and restrained Art Deco geometry.
  for(const [x,y,sx,sy] of [[55,55,1,1],[845,55,-1,1],[55,1265,1,-1],[845,1265,-1,-1]]){
   g.beginPath();g.moveTo(x,y+72*sy);g.lineTo(x,y);g.lineTo(x+72*sx,y);g.stroke();
   g.beginPath();g.moveTo(x+12*sx,y+48*sy);g.lineTo(x+12*sx,y+12*sy);g.lineTo(x+48*sx,y+12*sy);g.stroke();
  }
  g.textAlign='center';g.textBaseline='middle';
  const text=(v,y,size,color='#fff',weight='400',font='Arial',max=748)=>{g.fillStyle=color;g.font=weight+' '+size+'px '+font;g.fillText(String(v??''),450,y,max);};
  const line=(y)=>{g.strokeStyle=gold;g.lineWidth=1.6;g.beginPath();g.moveTo(132,y);g.lineTo(410,y);g.moveTo(490,y);g.lineTo(768,y);g.stroke();g.fillStyle='#e7c68a';g.beginPath();g.moveTo(450,y-6);g.lineTo(456,y);g.lineTo(450,y+6);g.lineTo(444,y);g.closePath();g.fill();};
  text(info.marca||'MAGGYK',130,77,'#f8e5b3','bold','Georgia',760);text('D I S C O T E C A  ·  K A R A O K E',195,24,'#e1c892','400','Arial');
  line(235);text(info.venta?'ENTRADA EXCLUSIVA':'INVITACIÓN DIGITAL',281,35,'#f8e5b3','bold');
  text(String(info.evento||'').replace(/^Venta · /,''),340,43,'#fff','bold','Georgia');
  text(date(info.fecha),394,25,'#d7cce3');
  text(info.nombre||'Entrada personal',446,33,'#fff','bold');
  if(info.numero!=null)text('ENTRADA Nº '+String(info.numero).padStart(3,'0')+(info.responsable?' · RESPONSABLE':''),487,22,'#d7bd85','bold');
  const n=q.getModuleCount(),z=Math.floor(470/(n+8)),w=z*(n+8),x=Math.floor((900-w)/2),y=528;
  g.fillStyle='#fff';g.fillRect(x-9,y-9,w+18,w+18);g.strokeStyle=gold;g.lineWidth=3;g.strokeRect(x-13,y-13,w+26,w+26);
  g.fillStyle='#08070e';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))g.fillRect(x+(j+4)*z,y+(i+4)*z,z,z);
  const consumption=labelTipo(info.tipo,info.consumiciones);
  text((info.venta?money(info.precio)+'  ·  ':'')+consumption,1030,32,'#f8e5b3','bold');
  if(info.venta&&info.ropero)text('INCLUYE ROPERO',1072,27,'#f8e5b3','bold');
  line(1100);
  text(info.venta?'PAGO REGISTRADO':'ENTRADA PERSONAL',1135,26,'#fff','bold');
  text('QR INDIVIDUAL · UN SOLO ACCESO',1172,24,'#e0c58d','bold');
  text('Preséntalo en puerta. No compartas tu QR.',1218,23,'#d8cde0');
 };
 function saveCanvas(canvas,filename){const a=node('a');a.download=filename;a.href=canvas.toDataURL('image/png');a.click();}
 async function shareUrl(url,title){if(navigator.share){try{await navigator.share({title,text:'Abre este enlace y consigue tu entrada individual.',url});return;}catch(e){if(e.name==='AbortError')return;}}await copy(url);}
 async function copy(value){if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(value);return;}catch{}}if(typeof copiarInstagramV16==='function')return copiarInstagramV16(value);throw Error('Copia el enlace manualmente.');}
 // A correction link can be opened in a different browser. It never uses the
 // common group link, consumes a free place or changes the existing device claim.
 if(location.hash.startsWith('#nombre=')){
  login.hidden=true;menu.hidden=true;
  const token=new URLSearchParams(location.hash.slice(1)).get('nombre');
  const panel=node('main',undefined,'panel');panel.id='mgkGrupoInvitado250';
  document.body.insertBefore(panel,document.querySelector('footer'));
  const box=node('section',undefined,'mgk-grupo250'),heading=node('h2','Cambiar nombre');
  const status=node('p','Consultando la entrada…','mgk-grupo250-status');status.setAttribute('role','status');
  const contents=node('div');box.append(heading,status,contents);panel.append(box);
  if(!uuid(token)){status.textContent='Enlace no válido.';return;}
  let client;
  try{client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
  catch{status.textContent='No hay conexión. Recarga esta página.';return;}
  const key='mgk_recibo_nombre_'+token;
  let receipt=null,busy=false;
  try{receipt=sessionStorage.getItem(key);}catch{}
  if(!uuid(receipt))receipt=null;
  async function consultar(accion,nombre=null){
   if(busy)return;busy=true;
   const submit=contents.querySelector('button[type=submit]');
   if(submit)submit.disabled=true;
   try{
    if(accion==='guardar'){
     status.textContent='Guardando tu nombre…';
     if(!receipt){receipt=crypto.randomUUID();try{sessionStorage.setItem(key,receipt);}catch{}}
    }
    const {data:d,error}=await client.rpc('mgk_nombre_invitado_v259',{p_token:token,p_accion:accion,p_nombre:nombre,p_solicitud:receipt});
    if(error)throw error;
    if(!d?.numero||!['pendiente','guardado'].includes(d.estado))throw Error('No se pudo comprobar la entrada.');
    const numero=String(d.numero).padStart(3,'0');
    heading.textContent='Entrada '+numero;
    status.textContent=(d.local_nombre||'MAGGYK')+' · '+date(d.fecha);
    if(d.estado==='guardado'){
     const t=d.ticket,c=node('canvas');c.setAttribute('aria-label','Tu entrada actualizada');
     window.mgkPintarTicket250(c,{...t,marca:d.local_nombre,evento:d.reserva,fecha:d.fecha,numero:d.numero});
     contents.replaceChildren(node('h3','Nombre guardado'),node('p',t.nombre),
      button('Descargar mi entrada QR',()=>saveCanvas(c,'MAGGYK-entrada-'+numero+'.png'),true),
      c,node('p','Guarda esta copia con tu nombre. Tu QR permite un solo acceso.','mgk-grupo250-note'));
     return;
    }
    const form=node('form'),label=node('label','Tu nombre y apellidos'),input=node('input');
    input.autocomplete='name';input.maxLength=120;input.required=true;input.placeholder='Nombre y apellidos';
    const save=node('button','Guardar nombre y ver mi QR');save.type='submit';label.append(input);
    form.append(label,node('p','Comprueba el número de entrada y tu nombre antes de guardar. Solo podrás hacerlo una vez.','mgk-grupo250-note'),save);
    form.onsubmit=e=>{
     e.preventDefault();if(busy)return;
     const nuevo=input.value.trim().replace(/\s+/gu,' ');
     if(!nuevo){status.textContent='Escribe tu nombre y apellidos.';input.focus();return;}
     if(confirm('¿Guardar «'+nuevo+'» en la entrada '+numero+'?'))consultar('guardar',nuevo);
    };
    contents.replaceChildren(form);
   }catch(e){
    status.textContent=e.code==='P0001'?e.message:'No se pudo comprobar la entrada. Reintenta en esta misma pestaña.';
    if(!contents.querySelector('form')||e.message?.includes('ya no está disponible'))contents.replaceChildren(button('Volver a comprobar',()=>consultar('ver')));
   }finally{busy=false;if(submit)submit.disabled=false;}
  }
  consultar('ver');return;
 }
 // Public route: no staff login, no group administration token, no list of other guests.
 const hash=location.hash.startsWith('#grupo-link=')?new URLSearchParams(location.hash.slice(1)):null;
 if(hash){
  login.hidden=true;menu.hidden=true;
  const panel=node('main',undefined,'panel');panel.id='mgkGrupoInvitado250';
  document.body.insertBefore(panel,document.querySelector('footer'));
  const box=node('section',undefined,'mgk-grupo250');const heading=node('h2','Tu invitación MAGGYK');
  const status=node('p','Consultando disponibilidad…','mgk-grupo250-status');status.setAttribute('role','status');
  const contents=node('div');box.append(heading,status,contents);panel.append(box);
  const token=hash.get('grupo-link'),clave=hash.get('r');if(!uuid(token)||(clave!==null&&!uuid(clave))){status.textContent='Enlace no válido.';return;}
  const enlaceComun=base+'#grupo-link='+token+(clave?'&r='+clave:'');
  let secret;
  try{
   const key='mgk_grupo250_'+token;
   secret=localStorage.getItem(key);if(!uuid(secret)){secret=crypto.randomUUID();localStorage.setItem(key,secret);}
   if(localStorage.getItem(key)!==secret)throw Error('Almacenamiento no disponible');
  }catch{status.textContent='Abre este enlace en Chrome o Safari con almacenamiento habilitado para conservar tu entrada. No uses navegación privada.';return;}
  let client;try{client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}catch{status.textContent='No hay conexión. Recarga esta página.';return;}
  let busy=false;
  async function ask(action,name=null,type=null){const {data,error}=await client.rpc('mgk_grupo253_publico',{p_token:token,p_secreto:secret,p_accion:action,p_nombre:name,p_tipo:type,p_clave_responsable:clave});if(error)throw error;return data;}
  function compartirInvitados(d){
   contents.append(node('h3','Comparte el mismo enlace con tus invitados'),node('p','Tu QR es solo para ti. Reenvía este enlace para que cada persona escriba su nombre, elija las consumiciones contratadas que le correspondan y descargue su propio QR.','mgk-grupo250-note'));
   const compartir=button('Compartir enlace con invitados',async()=>{try{await shareUrl(enlaceComun,d.nombre+' · MAGGYK');}catch(e){status.textContent='No se pudo compartir. Utiliza Copiar enlace.';}},true);
   const copiar=button('Copiar enlace',async()=>{try{await copy(enlaceComun);status.textContent='Enlace copiado. Ya puedes enviarlo a tus invitados.';}catch(e){status.textContent='Copia el enlace desde la barra del navegador.';}});
   const wa=node('a','Enviar a mis invitados por WhatsApp','whatsapp');wa.href='https://wa.me/?text='+encodeURIComponent(d.nombre+' · MAGGYK\nConsigue tu entrada personal aquí:\n'+enlaceComun);wa.target='_blank';wa.rel='noopener noreferrer';
   contents.append(compartir,copiar,wa);
  }
  function render(d){
   heading.textContent=d.local_nombre||'MAGGYK';status.textContent='';contents.replaceChildren();
   contents.append(node('h3',d.nombre),node('p',date(d.fecha),'mgk-grupo250-note'),node('p','Reserva de '+d.cupo+' '+(Number(d.cupo)===1?'persona':'personas')+' · Responsable incluido','mgk-grupo250-note'));
   if(d.estado==='aceptada'&&d.ticket?.codigo){
    const c=node('canvas');c.setAttribute('aria-label','QR personal de acceso');
    window.mgkPintarTicket250(c,{codigo:d.ticket.codigo,marca:d.local_nombre,evento:d.nombre,fecha:d.fecha,nombre:d.ticket.nombre,numero:d.ticket.numero,consumiciones:d.ticket.consumiciones,tipo:d.ticket.tipo,responsable:d.ticket.responsable===true});
    if(d.ticket.responsable)contents.append(node('h3','Entrada 001 · Responsable confirmada'));
    contents.append(c,node('p','¡Tu entrada está confirmada! Guarda el QR en tu móvil. Solo sirve una vez. No compartas tu QR con otros invitados.'));
    contents.append(button('Descargar mi entrada QR',()=>saveCanvas(c,'MAGGYK-entrada-'+String(d.ticket.numero||'personal').padStart(3,'0')+'.png'),true),button('Actualizar estado',()=>load()));
    if(d.ticket.responsable)compartirInvitados(d);
    return;
   }
   if(d.estado==='utilizada'){contents.append(node('h2','Entrada ya utilizada'),node('p','Este QR ya fue validado en puerta.'));if(d.ticket?.responsable)compartirInvitados(d);return;}
   if(d.estado==='anulada'){contents.append(node('h2','Entrada no disponible'),node('p','Contacta con la persona responsable de la reserva.'));return;}
   const esResponsable=d.estado==='responsable_disponible';
   contents.append(node('p',d.disponibles+' plazas pendientes de aceptar','mgk-grupo250-available'));
   if((d.estado!=='disponible'&&!esResponsable)||!d.abierto||Number(d.disponibles)<1){contents.append(node('h3',d.abierto?'Grupo completo':'Inscripción cerrada'),node('p','Contacta con la persona responsable del evento.'),button('Actualizar',()=>load()));return;}
   if(esResponsable)contents.append(node('h3','Entrada 001 · Responsable'),node('p','Tu plaza está incluida en el total de la reserva. Acepta y descarga primero tu entrada; después comparte este mismo enlace con tus invitados.','mgk-grupo250-note'));
   const f=node('form'),l=node('label','Tu nombre y apellidos');const name=node('input');name.required=true;name.maxLength=120;name.autocomplete='name';name.placeholder='Nombre y apellidos';l.append(name);f.append(l);
   let select=null;
   if(d.tipos?.length>1){const tl=node('label','Entrada acordada con el responsable');select=node('select');select.required=true;select.append(new Option('Selecciona tu entrada',''));for(const t of d.tipos)select.append(new Option(labelTipo(t.tipo,t.consumiciones),t.tipo+':'+t.consumiciones));tl.append(select);f.append(tl);}
   else if(d.tipos?.length===1)f.append(node('p',labelTipo(d.tipos[0].tipo,d.tipos[0].consumiciones),'mgk-grupo250-note'));
   const submit=node('button',esResponsable?'Aceptar mi entrada de responsable':'Obtener mi entrada QR');submit.type='submit';f.append(submit);contents.append(f,node('p','Cada persona debe abrir el enlace desde su propio móvil y navegador. Guarda tu QR y conserva el enlace para recuperarlo.','mgk-grupo250-note'),button('Actualizar disponibilidad',()=>load()));
   f.onsubmit=async e=>{e.preventDefault();if(busy||!f.reportValidity())return;busy=true;submit.disabled=true;status.textContent='Confirmando tu entrada…';try{const type=select?select.value:d.tipos?.length===1?d.tipos[0].tipo+':'+d.tipos[0].consumiciones:null;render(await ask(esResponsable?'aceptar_responsable':'aceptar',name.value.trim(),type));}catch(e){status.textContent=e.message||'No se pudo confirmar. Reintenta en este mismo móvil.';}finally{busy=false;submit.disabled=false;}};
  }
  async function load(){if(busy)return;busy=true;status.textContent='Actualizando…';try{render(await ask('ver'));}catch(e){status.textContent=e.message||'No se pudo abrir la invitación.';if(!contents.childNodes.length)contents.append(button('Reintentar',()=>load()));}finally{busy=false;}}
  load();return;
 }
 if(location.hash)return;
 const previous=tarjetaAdminV15;
 tarjetaAdminV15=function(g){
  const card=previous(g);
  if(g.evento?.activo!==true||!g.id)return card;
  const send=card.querySelector('[data-panel="enviar"]');if(!send)return card;
  const local=window.localActualMGK?.id,rev=revisionSesionMGK,user=usuarioVistaMGK;
  const valid=()=>card.isConnected&&!menu.hidden&&rolActual==='admin'&&!window.mgkTransicionSesion&&!window.mgkCambiandoLocal&&local===window.localActualMGK?.id&&rev===revisionSesionMGK&&user===usuarioVistaMGK;
  const section=node('section',undefined,'mgk-grupo250');const title=node('h3','Enlace único de la reserva');
  const message=node('p','Activa un único enlace para el responsable y todos sus invitados.','mgk-grupo250-status');message.setAttribute('role','status');
  const body=node('div');section.append(title,message,body);send.prepend(section);
  const legacy=node('p','Reparto individual anterior (opcional). Si utilizas el enlace único, no hace falta enviar cada invitación por separado.','mgk-grupo250-note');section.after(legacy);
  let busy=false,current=null;
  async function request(action,cupo=null){
   if(busy||!valid())return;busy=true;message.textContent='Consultando el servidor…';
   for(const b of body.querySelectorAll('button,input'))b.disabled=true;
   try{const data=await rpc('mgk_grupo250_admin',{p_grupo:g.id,p_accion:action,p_cupo:cupo});if(!valid())return;current=data;paint(data);message.textContent=action==='cupo'?'Cupo de acceso actualizado. No se han modificado los importes ni el contrato.':action==='activar'?'Enlace activado. Envíalo primero al responsable.':action==='cerrar'?'No se aceptarán más invitados. Los QR emitidos siguen sujetos al cupo.':action==='abrir'?'El enlace vuelve a aceptar invitados.':'';}
   catch(e){if(valid())message.textContent=e.message||'No se pudo confirmar. Actualiza el estado antes de repetir.';}
   finally{busy=false;if(valid())for(const b of body.querySelectorAll('button,input'))b.disabled=false;}
  }
  function paint(d){
   body.replaceChildren();
   if(!d.activo){
    body.append(node('p','Genera un solo enlace. El responsable acepta primero su entrada 001, incluida en el cupo, y comparte después ese mismo enlace con todos sus invitados.','mgk-grupo250-note'),button('Activar enlace único',()=>request('activar'),true));return;
   }
   const grid=node('div',undefined,'mgk-grupo250-metrics');
   for(const [l,v] of [['Cupo de acceso',d.cupo],['Aceptadas',d.aceptadas],['Entraron',d.accesos],['Pendientes de aceptar',Number(d.disponibles)+(d.responsable_estado==='pendiente'?1:0)]]){const b=node('div');b.append(node('strong',String(v)),node('span',l));grid.append(b);}
   body.append(grid,node('p',d.abierto?'Enlace abierto':'Enlace cerrado a nuevas aceptaciones','mgk-grupo250-note'));
   if(Number(d.asignadas)>Number(d.cupo))body.append(node('p','Hay más entradas asignadas que el cupo. No se emitirán nuevas. Puerta rechazará las entradas al llegar al límite.','mgk-grupo250-status'));
   const respPendiente=d.responsable_estado==='pendiente';
   const clave=uuid(d.responsable_clave)?d.responsable_clave:null;
   const url=base+'#grupo-link='+d.token+(clave?'&r='+clave:'');
   const estadoResponsable=({pendiente:'001 reservada · pendiente de aceptar',aceptada:'001 aceptada',utilizada:'001 utilizada',revisar:'Revisar la entrada 001 en Entradas',sin_responsable:'No consta una entrada de responsable'})[d.responsable_estado]||'Actualizar estado del responsable';
   body.append(node('h3','Responsable: '+estadoResponsable),node('p',respPendiente?'Envíale este enlace solo al responsable. Debe obtener su QR antes de reenviarlo. El enlace se mantiene y no se añade una plaza extra.':'El responsable puede compartir este mismo enlace. Cada invitado obtiene su propio QR hasta completar el cupo.','mgk-grupo250-note'));
   const field=node('input');field.type='url';field.readOnly=true;field.value=url;field.setAttribute('aria-label','Enlace único de la reserva');field.onclick=()=>field.select();
   const actions=node('div',undefined,'mgk-grupo250-actions');
   actions.append(button('Copiar enlace',async()=>{try{await copy(url);message.textContent='Enlace copiado.';}catch(e){field.focus();field.select();message.textContent='Copia el enlace seleccionado.';}}),button('Compartir',async()=>{try{await shareUrl(url,g.nombre+' · MAGGYK');}catch(e){message.textContent='No se pudo compartir. Copia el enlace.';}},true));
   const wa=node('a',respPendiente?'Enviar al responsable por WhatsApp':'Compartir enlace por WhatsApp','whatsapp');wa.href='https://wa.me/?text='+encodeURIComponent(g.nombre+' · MAGGYK\n'+(respPendiente?'Primero acepta y descarga tu entrada 001. Después reenvía este mismo enlace a tus invitados.':'Abre este enlace y obtén tu entrada personal.')+'\n'+url);wa.target='_blank';wa.rel='noopener noreferrer';
   body.append(field,actions,wa);
   // No separate organizer link is needed in the common-link flow.
   const form=node('form');const label=node('label','Cambiar cupo de acceso');const input=node('input');input.type='number';input.required=true;input.min=String(Math.max(1,Number(d.accesos)));input.max=String(d.stock);input.step='1';input.value=String(d.cupo);label.append(input);
   const update=node('button','Guardar cupo');update.type='submit';form.append(label,update);
   form.onsubmit=e=>{e.preventDefault();if(busy||!valid()||!form.reportValidity())return;const n=Number(input.value);if(n<Number(d.asignadas)&&!confirm('Ya hay '+d.asignadas+' entradas asignadas. Si reduces el cupo a '+n+', cuando se alcance ese número en puerta no pasarán más personas. ¿Confirmas?'))return;request('cupo',n);};
   body.append(form,node('p','Para superar las '+d.stock+' entradas contratadas, añade personas primero en Modificar. Cambiar el cupo no ajusta el precio ni los pagos.','mgk-grupo250-note'));
   const bottom=node('div',undefined,'mgk-grupo250-actions');bottom.append(button(d.abierto?'Cerrar enlace':'Reabrir enlace',()=>{if(d.abierto&&!confirm('¿Cerrar nuevas aceptaciones? No se anulan entradas ya aceptadas.'))return;request(d.abierto?'cerrar':'abrir');}),button('Actualizar',()=>request('ver')));body.append(bottom);
  }
  body.append(button('Consultar enlace',()=>request('ver')));
  // The card is inserted synchronously by the existing renderer.
  queueMicrotask(()=>{if(valid())request('ver');});
  return card;
 };
})();
