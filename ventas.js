/* MAGGYK V249 — venta directa, utiliza el RPC de emisión existente. */
(function instalarVentas249(){
 'use strict';
 if(document.getElementById('ventas249'))return;
 const $=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,handler,cls='secondary')=>{const b=node('button',text,cls);b.type='button';b.onclick=handler;return b;};
 const marker='MGK_VENTA_DIRECTA_V249',money=n=>Number(n||0).toLocaleString('es-ES',{style:'currency',currency:'EUR'}),fecha=t=>new Date(t).toLocaleString('es-ES',{timeZone:'Europe/Madrid',dateStyle:'short',timeStyle:'short'});
 const admin=()=>rolActual==='admin'&&!esPersonalMGK()&&!menu.hidden&&!window.mgkTransicionSesion&&!window.mgkCambiandoLocal&&!!window.localActualMGK?.id&&!!usuarioVistaMGK;
 const ctx=()=>({local:window.localActualMGK?.id,user:usuarioVistaMGK,rev:revisionSesionMGK});
 const same=c=>admin()&&c.local===window.localActualMGK?.id&&c.user===usuarioVistaMGK&&c.rev===revisionSesionMGK;
 const pendingKey=c=>'mgk_venta_pendiente_v249_'+c.local+'_'+c.user;
 const eventKey=c=>'mgk_sesion_venta_v249_'+c.local+'_'+c.user;
 const read=k=>{const v=localStorage.getItem(k);return v?JSON.parse(v):null;};
 const persist=(k,v)=>{localStorage.setItem(k,JSON.stringify(v));};
 const clear=k=>localStorage.removeItem(k);
 const tab=btn('Ventas',()=>open(),'');tab.id='modoVentas249';tab.setAttribute('aria-pressed','false');tab.hidden=true;
 $('modoRopero').after(tab);
 const panel=node('section',undefined,'mgk-ventas249');panel.id='ventas249';panel.hidden=true;menu.append(panel);
 const style=node('style',`#modoRopero,#roperoReal,#roperoDemo,#roperoIA{display:none!important}
 body[data-mgk-view=config] #ventas249{display:none!important}
 #ventas249{margin:10px 0;padding:12px;border:1px solid #ffffff20;border-radius:12px}
 #ventas249 h2,#ventas249 h3{margin:0 0 10px;text-align:left}
 #ventas249 label{display:block;text-align:left}
 #ventas249 .venta-fila{display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:end}
 #ventas249 .venta-total{display:block;font-size:1.55rem;font-weight:bold;margin:10px 0;text-align:center}
 #ventas249 .venta-estado{font-size:.92rem;white-space:pre-line;overflow-wrap:anywhere}
 #ventas249 .venta-resumen{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
 #ventas249 .venta-resumen>div{border:1px solid #ffffff28;border-radius:10px;padding:8px;text-align:center}
 #ventas249 .venta-resumen strong{display:block;font-size:1.2rem}
 #ventas249 .venta-ticket{padding:10px;background:#fff;color:#151020;border-radius:12px;margin:10px 0;text-align:center}
 #ventas249 canvas{display:block;max-width:100%;height:auto;margin:auto}
 #ventas249 .venta-registro{display:flex;align-items:center;gap:8px;justify-content:space-between;border-top:1px solid #ffffff22;padding:5px 0;font-size:.85rem}
 #ventas249 .venta-registro button{width:auto;padding:8px;flex-shrink:0}
 #ventas249 details{margin:8px 0} #ventas249 input,#ventas249 select{min-width:0;width:100%;margin:4px 0 8px}
 #ventas249 button[disabled]{opacity:.5} #modoVentas249[aria-pressed=true]{background:var(--mgk-accent,#520bc4)!important}
 `);document.head.append(style);
 const title=node('h2','Venta de entradas');
 const status=node('p','','venta-estado');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const selector=node('select');selector.setAttribute('aria-label','Sesión de venta');selector.onchange=()=>{receipt.hidden=true;syncPrice();refreshSummary();};
 const create=node('details');create.append(node('summary','+ Abrir sesión de venta'));
 const createForm=node('form');
 function field(form,label,name,type,opts={}){const l=node('label',label),i=node('input');i.name=name;i.type=type;Object.assign(i,opts);l.append(i);form.append(l);return i;}
 const sessionName=field(createForm,'Nombre de la sesión','nombre','text',{required:true,maxLength:110,placeholder:'Ej. Sábado · venta directa'});
 const start=field(createForm,'Fecha y hora de apertura','inicio','datetime-local',{required:true});
 const end=field(createForm,'Fecha y hora de cierre','fin','datetime-local',{required:true});
 const capacity=field(createForm,'Cupo máximo de entradas para esta sesión','aforo','number',{required:true,min:'1',max:'10000',step:'1'});
 const sessionPrice=field(createForm,'Precio habitual (€)','precio','number',{required:true,min:'0',max:'99999',step:'0.01'});
 const sessionButton=node('button','Abrir sesión');sessionButton.type='submit';createForm.append(sessionButton);create.append(createForm);
 const saleForm=node('form');saleForm.append(node('h3','Nueva entrada'));
 const price=field(saleForm,'Precio de la entrada (€)','precio','number',{required:true,min:'0',max:'99999',step:'0.01'});
 const drinks=field(saleForm,'Consumiciones incluidas','consumiciones','number',{required:true,min:'0',max:'99',step:'1',value:'0'});
 const customer=field(saleForm,'Nombre (opcional)','cliente','text',{maxLength:120,placeholder:'Venta directa'});
 const total=node('strong',money(0),'venta-total');
 price.oninput=()=>total.textContent=money(price.value);
 const charge=node('button','Registrar cobro y generar QR');charge.type='submit';
 saleForm.append(total,charge);
 const pendingBox=node('div');pendingBox.hidden=true;const pendingText=node('p','Hay una venta pendiente de confirmar. Reintenta la misma operación; no cobres otra vez.','venta-estado');
 const retry=btn('Comprobar / reintentar',()=>submitPending());
 const discard=btn('Comprobar sin emitir',()=>cancelPending());
 pendingBox.append(pendingText,retry,discard);
 const receipt=node('div',undefined,'venta-ticket');receipt.hidden=true;
 const qrTitle=node('h3','Entrada digital');const canvas=node('canvas');canvas.width=640;canvas.height=810;
 const save=btn('Guardar QR',()=>{if(!lastTicket)return;const a=node('a');a.download='MAGGYK-entrada-'+lastTicket.id+'.png';a.href=canvas.toDataURL('image/png');a.click();});
 const share=btn('Compartir entrada',async()=>{if(!lastTicket)return;try{const blob=await new Promise(r=>canvas.toBlob(r));if(!blob)throw Error('No se pudo preparar el QR');const f=new File([blob],'MAGGYK-entrada.png',{type:'image/png'});if(navigator.canShare?.({files:[f]}))await navigator.share({files:[f],text:'Entrada MAGGYK · QR de un solo uso'});else save.click();}catch(e){if(e.name!=='AbortError')status.textContent=e.message;}});
 receipt.append(qrTitle,canvas,save,share);
 const summary=node('div',undefined,'venta-resumen'),records=node('div');records.setAttribute('aria-label','Últimas entradas de venta directa');
 const refresh=btn('Actualizar ventas',()=>loadSessions());
 panel.append(title,node('p','Venta directa e independiente de las reservas. Registra el cobro solo después de recibirlo.','mgk-ayuda'),selector,create,status,saleForm,pendingBox,receipt,summary,refresh,records);
 let sessions=[],busy=false,seq=0,summarySeq=0,lastTicket=null,localContext=null;
 const session=()=>sessions.find(s=>s.id===selector.value);
 const sellable=s=>!!s&&s.activo===true&&(!s.fecha_fin||new Date(s.fecha_fin)>new Date());
 function statusText(t){status.textContent=t||'';}
 function lock(value){busy=value;charge.disabled=value||!sellable(session())||!pendingBox.hidden;sessionButton.disabled=value;retry.disabled=value;discard.disabled=value;selector.disabled=value;refresh.disabled=value;}
 function pendingState(){
  if(!admin())return null;
  let p=null;
  try{p=read(pendingKey(ctx()));}catch(e){statusText('No se puede acceder al registro local de operaciones. No registres cobros hasta resolverlo.');charge.disabled=true;return null;}
  pendingBox.hidden=!p;saleForm.hidden=!!p||!sellable(session());lock(busy);return p;
 }
 function syncPrice(){const s=session();price.value=s?String(s.precio):'';total.textContent=money(price.value);pendingState();}
 async function query(q){const {data,error}=await q;if(error)throw error;return data;}
 function resetView(){seq++;summarySeq++;sessions=[];selector.replaceChildren(new Option('Selecciona una sesión',''));summary.replaceChildren();records.replaceChildren();receipt.hidden=true;lastTicket=null;statusText('');saleForm.hidden=true;pendingBox.hidden=true;}
 async function loadSessions(preferred){
  if(!admin()||panel.hidden)return;
  const c=ctx(),n=++seq,old=preferred||selector.value;statusText('Consultando sesiones de venta…');
  try{
   const data=await query(cliente.from('eventos').select('id,nombre,fecha,fecha_fin,activo,aforo,precio').eq('local_id',c.local).eq('descripcion',marker).order('fecha',{ascending:false}).limit(100));
   if(!same(c)||n!==seq||panel.hidden)return;
   sessions=data||[];selector.replaceChildren(new Option(sessions.length?'Selecciona una sesión':'No hay sesiones de venta',''));
   for(const s of sessions)selector.add(new Option(s.nombre+' · '+fecha(s.fecha)+(sellable(s)?'':' · Cerrada'),s.id));
   const target=sessions.find(s=>s.id===old)||sessions.find(sellable)||sessions[0];selector.value=target?.id||'';
   syncPrice();statusText(sessions.length?'':'Abre una sesión para empezar a vender entradas.');await refreshSummary();
  }catch(e){if(same(c)&&n===seq&&!panel.hidden){statusText('No se pudieron consultar las sesiones: '+(e.message||'error de conexión'));saleForm.hidden=true;}}
 }
 async function refreshSummary(){
  const s=session(),c=ctx(),n=++summarySeq;summary.replaceChildren();records.replaceChildren();if(!s||!admin()||panel.hidden)return;
  try{
   const rows=[];for(let from=0;;from+=500){const part=await query(cliente.from('entradas').select('id,codigo,cliente,precio,consumiciones,pagada,utilizada,anulada,creada,mgk_solicitud').eq('evento_id',s.id).order('creada',{ascending:false}).order('id',{ascending:false}).range(from,from+499));if(!same(c)||n!==summarySeq||panel.hidden)return;rows.push(...(part||[]));if(!part||part.length<500)break;}
   const active=rows.filter(t=>t.anulada!==true),paid=active.filter(t=>t.pagada===true),count=active.length;
   for(const [label,value] of [['Vendidas',String(paid.length)],['Cobrado',money(paid.reduce((a,t)=>a+Number(t.precio),0))],['Accesos',String(active.filter(t=>t.utilizada===true).length)],['Disponibles',String(Math.max(0,Number(s.aforo)-count))]]){const box=node('div');box.append(node('span',label),node('strong',value));summary.append(box);}
   records.append(node('h3','Últimas entradas'));
   if(!paid.length)records.append(node('p','Todavía no hay ventas confirmadas.','mgk-ayuda'));
   for(const t of paid.slice(0,15)){const row=node('div',undefined,'venta-registro'),label=node('span',fecha(t.creada)+' · '+money(t.precio)+(t.utilizada?' · Utilizada':''));row.append(label,btn('Ver QR',()=>{if(same(c)&&session()?.id===s.id)drawTicket(t,s); }));records.append(row);}
  }catch(e){if(same(c)&&n===summarySeq&&!panel.hidden)summary.append(node('p','No se pudo actualizar el resumen. No se muestran importes sin confirmar.'));}
 }
 createForm.onsubmit=async e=>{
  e.preventDefault();if(!admin()||busy||!createForm.reportValidity())return;
  const c=ctx();let p;try{
   const a=new Date(start.value),b=new Date(end.value);if(!Number.isFinite(+a)||!Number.isFinite(+b)||b<=a||b<=new Date())throw Error('El cierre debe ser posterior a la apertura y a la hora actual.');
   const name=sessionName.value.trim();if(!name)throw Error('Escribe el nombre de la sesión.');
   const data={nombre:'Venta · '+name,fecha:a.toISOString(),fecha_fin:b.toISOString(),aforo:Number(capacity.value),precio:Number(sessionPrice.value),descripcion:marker,activo:true,local_id:c.local};
   const saved=read(eventKey(c));if(saved&&JSON.stringify(saved.data)!==JSON.stringify(data))throw Error('Hay una apertura pendiente. Repite los mismos datos para comprobarla antes de cambiar el formulario.');
   p=saved||{id:crypto.randomUUID(),data};persist(eventKey(c),p);
  }catch(err){statusText(err.message);return;}
  lock(true);statusText('Abriendo sesión…');
  try{
   let found=await query(cliente.from('eventos').select('id,descripcion').eq('id',p.id).maybeSingle());
   if(!same(c))return;
   if(!found){const {error}=await cliente.from('eventos').insert({id:p.id,...p.data});if(error)throw error;}
   else if(found.descripcion!==marker)throw Error('Identificador de sesión inesperado.');
   clear(eventKey(c));if(!same(c))return;create.open=false;createForm.reset();await loadSessions(p.id);statusText('Sesión de venta preparada.');
  }catch(err){if(same(c))statusText('No se confirmó la apertura. Repite el mismo formulario para comprobarla. '+(err.message||''));}
  finally{lock(false);}
 };
 function drawTicket(t,s){
  if(!t?.codigo||!uuidV15(t.codigo))throw Error('QR no válido.');
  lastTicket=t;if(typeof window.mgkPintarTicket250==='function'){window.mgkPintarTicket250(canvas,{codigo:t.codigo,marca:nombreNegocioMGK(),evento:s.nombre,fecha:s.fecha,nombre:t.cliente||'Venta directa',precio:t.precio,consumiciones:t.consumiciones,tipo:t.consumiciones===3?'copas':'bebidas',venta:true});receipt.hidden=false;return;}
  const q=qrcode(0,'M');q.addData(t.codigo);q.make();const g=canvas.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,640,810);g.fillStyle='#151020';g.textAlign='center';
  const text=(v,y,size,bold=false)=>{g.font=(bold?'bold ':'')+size+'px Arial';g.fillText(String(v),320,y,600);};
  text(nombreNegocioMGK(),65,48,true);text('ENTRADA · VENTA DIRECTA',105,25,true);text(s.nombre,146,24);text(fecha(s.fecha),176,21);text(money(t.precio)+' · '+t.consumiciones+' consumición(es)',212,23,true);
  const n=q.getModuleCount(),z=Math.floor(440/(n+8)),w=z*(n+8),x=Math.floor((640-w)/2),y=242;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))g.fillRect(x+(j+4)*z,y+(i+4)*z,z,z);
  text('Pagada · QR de un solo acceso',735,25,true);text('Presenta esta entrada en puerta',775,22);receipt.hidden=false;
 }
 saleForm.onsubmit=async e=>{
  e.preventDefault();const s=session(),c=ctx();if(!admin()||busy||!sellable(s)||!saleForm.reportValidity())return;
  try{
   if(read(pendingKey(c)))return pendingState();
   const amount=Number(price.value),n=Number(drinks.value);if(!Number.isFinite(amount)||amount<0||!Number.isInteger(n)||n<0||n>99)throw Error('Revisa el importe y las consumiciones.');
   if(!confirm('¿Confirmas que ya has recibido '+money(amount)+' por esta entrada? La aplicación no realiza el cobro.'))return;
   const p={p_evento:s.id,p_cliente:customer.value.trim()||'Venta directa',p_telefono:'',p_precio:amount,p_consumiciones:n,p_ropero:false,p_pagada:true,p_solicitud:crypto.randomUUID()};
   persist(pendingKey(c),{p,s});receipt.hidden=true;pendingState();await submitPending();
  }catch(err){statusText(err.message||'No se pudo preparar la venta.');}
 };
 async function submitPending(){
  if(!admin()||busy)return;const c=ctx();let saved;try{saved=read(pendingKey(c));}catch(e){statusText(e.message);return;}if(!saved)return;
  lock(true);statusText('Comprobando venta con el servidor…');
  try{
   let t=await rpc('mgk_emitir',saved.p);if(Array.isArray(t))t=t[0];if(!t?.id||!uuidV15(t.codigo)||t.evento_id!==saved.p.p_evento||t.pagada!==true)throw Error('Respuesta no confirmada');
   clear(pendingKey(c));if(!same(c)||panel.hidden)return;
   selector.value=saved.s.id;customer.value='';pendingState();statusText('Cobro registrado. Entrada generada correctamente.');try{drawTicket(t,saved.s);}catch{statusText('Cobro registrado. El QR no se pudo mostrar; recupéralo desde Últimas entradas.');}await refreshSummary();
  }catch(e){if(same(c))statusText('Venta sin confirmar. NO vuelvas a cobrar. Comprueba o reintenta esta misma operación. '+(e.message||''));}
  finally{lock(false);if(same(c))pendingState();}
 }
 async function cancelPending(){
  if(!admin()||busy)return;const c=ctx();let saved;try{saved=read(pendingKey(c));}catch(e){statusText(e.message);return;}if(!saved)return;
  lock(true);try{
   const t=await query(cliente.from('entradas').select('id,codigo,evento_id,precio,consumiciones,pagada').eq('evento_id',saved.p.p_evento).eq('mgk_solicitud',saved.p.p_solicitud).maybeSingle());if(!same(c))return;
   if(t){clear(pendingKey(c));selector.value=saved.s.id;statusText('La venta ya estaba registrada. No se ha duplicado.');try{drawTicket(t,saved.s);}catch{statusText('La venta ya estaba registrada. Recupera el QR desde Últimas entradas.');}await refreshSummary();return;}
   // No cancelar ante una respuesta ambigua: una petición anterior podría seguir ejecutándose.
   statusText('No aparece una venta confirmada. Por seguridad, reintenta la misma operación; no se generará un segundo QR.');
  }catch(e){if(same(c))statusText('No se pudo comprobar. Mantén la operación pendiente.');}finally{lock(false);if(same(c))pendingState();}
 }
 function close(){if(panel.hidden)return;panel.hidden=true;tab.setAttribute('aria-pressed','false');seq++;summarySeq++;receipt.hidden=true;lastTicket=null;}
 const previousMode=modo;modo=function(p){close();return previousMode(p);};
 function open(){if(!admin()||busy)return;modo(false);detener();cerrarVistaRopero();$('emision').hidden=true;$('puerta').hidden=true;$('admin').hidden=true;$('modoEmitir').setAttribute('aria-pressed','false');$('modoPuerta').setAttribute('aria-pressed','false');tab.setAttribute('aria-pressed','true');panel.hidden=false;localContext=ctx();resetView();pendingState();restoreSessionForm();loadSessions();panel.scrollIntoView?.({block:'start'});}
 function restoreSessionForm(){try{const p=read(eventKey(ctx()));if(!p)return;const local=t=>{const d=new Date(t);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};sessionName.value=p.data.nombre.replace(/^Venta · /,'');start.value=local(p.data.fecha);end.value=local(p.data.fecha_fin);capacity.value=p.data.aforo;sessionPrice.value=p.data.precio;create.open=true;}catch{}}
 // No se borran registros ni accesos existentes de ropero. Se retiran sus opciones de la interfaz.
 for(const id of ['activarPuesto','altaPuesto']){const select=$(id);if(select){for(const option of [...select.options])if(option.value==='ropero')option.remove();}}
 const selectorStaff=$('selectorPuestoMGK');if(selectorStaff)for(const b of selectorStaff.querySelectorAll('button'))if(/ROPERO/i.test(b.textContent))b.remove();
 $('modoRopero').onclick=()=>{if(puestoMGK==='ropero'){cerrarVistaRopero();$('puerta').hidden=true;aviso('El puesto de ropero se ha retirado. Contacta con el responsable para configurar este móvil.');} };
 function visibility(){
  const allowed=admin();if(tab.hidden===allowed)tab.hidden=!allowed;
  if(!panel.hidden&&(!allowed||(localContext&&!same(localContext)))){close();resetView();}
  if(!menu.hidden&&puestoMGK==='ropero'){if(!$('roperoReal').hidden)cerrarVistaRopero();if(!$('puerta').hidden)$('puerta').hidden=true;}
  if($('versionMGK').textContent==='ENTRADAS Y ROPERO')$('versionMGK').textContent='ENTRADAS';
 }
 const observer=new MutationObserver(visibility);observer.observe(menu,{attributes:true,attributeFilter:['hidden'],subtree:true});observer.observe(login,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('mgk:local-ready',()=>{if(!panel.hidden)close();resetView();visibility();});
 visibility();
})();
