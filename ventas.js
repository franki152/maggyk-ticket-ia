/* MAGGYK V255 · ventas, historial y resguardos de ropero. */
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
 #ventas249 input[type=checkbox]{width:auto;margin:0 10px 0 0;accent-color:#9663e6}
 #ventas249 .venta-check{display:flex;align-items:center;margin:8px 0}
 #ventas249 .venta-print-range{border:1px solid #ffffff24;border-radius:12px;padding:10px;margin:12px 0}
 #ventas249 .venta-print-range h3{margin:0 0 8px}
 #ventas249 .venta-danger{background:#71313d!important;color:#fff!important}
 #ventas249 .venta-history-tabs{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:8px 0}
 #ventas249 .venta-history-tabs button{font-size:.92rem;padding:10px 4px;margin:0}
 #ventas249 .venta-history-tabs button[aria-pressed=true]{background:#5415c8!important}
 #ventas249 .venta-registro{flex-wrap:wrap}
 #ventas249 .venta-registro .venta-registro-acciones{display:flex;gap:5px;margin-left:auto}
 #ventas249 button[disabled]{opacity:.5} #modoVentas249[aria-pressed=true]{background:var(--mgk-accent,#520bc4)!important}
 `);document.head.append(style);
 const title=node('h2','Venta de entradas');
 const version=node('p','V262 · Ventas e historial','mgk-ayuda');
 const historyTabs=node('div',undefined,'venta-history-tabs');
 const activeTab=btn('Ventas actuales',()=>switchHistory(false)),historyTab=btn('Historial de ventas',()=>switchHistory(true));
 historyTabs.append(activeTab,historyTab);
 const dateLabel=node('label','Filtrar por fecha de sesión'),dateFilter=node('input');dateFilter.type='date';dateLabel.append(dateFilter);dateFilter.onchange=()=>renderSessions();
 const clearDate=btn('Todas las fechas',()=>{dateFilter.value='';renderSessions();});
 const closedNote=node('p','','mgk-ayuda');closedNote.hidden=true;
 const status=node('p','','venta-estado');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const selector=node('select');selector.setAttribute('aria-label','Sesión de venta');selector.onchange=()=>{renderSessions(selector.value);};
 const create=node('details');create.append(node('summary','+ Abrir sesión de venta'));
 const archiveBox=node('details');archiveBox.hidden=true;archiveBox.append(node('summary','Organizar sesiones / archivar'));
 const archiveOne=btn('Quitar esta sesión de la lista',()=>archiveSessions(session()?[session()]:[],!showHistory),'venta-danger');
 const archiveDay=btn('Quitar sesiones de esta fecha',()=>archiveSessions(daySessions(),true),'venta-danger');
 archiveBox.append(node('p','Archivar oculta el registro de ventas, pero conserva su historial, importes y QR. No anula entradas.','mgk-ayuda'),archiveOne,archiveDay);
 const createForm=node('form');
 function field(form,label,name,type,opts={}){const l=node('label',label),i=node('input');i.name=name;i.type=type;Object.assign(i,opts);l.append(i);form.append(l);return i;}
 const sessionName=field(createForm,'Nombre de la sesión','nombre','text',{required:true,maxLength:110,placeholder:'Ej. Sábado · venta directa'});
 const start=field(createForm,'Fecha y hora de apertura (Madrid)','inicio','datetime-local',{required:true});
 const end=field(createForm,'Fecha y hora de cierre (Madrid)','fin','datetime-local',{required:true});
 const capacity=field(createForm,'Cupo máximo de entradas para esta sesión','aforo','number',{required:true,min:'1',max:'10000',step:'1',value:'300'});
 const sessionPrice=field(createForm,'Precio habitual (€)','precio','number',{required:true,min:'0',max:'99999',step:'0.01',value:'12'});
 const sessionButton=node('button','Abrir sesión');sessionButton.type='submit';createForm.append(sessionButton);create.append(createForm);
 const saleForm=node('form');saleForm.append(node('h3','Nueva venta'));
 const presetLabel=node('label','¿Qué estás vendiendo?'),preset=node('select');
 for(const [v,label] of [['pack','Entrada + 1 consumición + ropero'],['solo','Entrada sola'],['bebida','Entrada + 1 consumición'],['custom','Personalizado']])preset.add(new Option(label,v));
 presetLabel.append(preset);saleForm.append(presetLabel);
 const price=field(saleForm,'Precio de la entrada (€)','precio','number',{required:true,min:'0',max:'99999',step:'0.01'});
 const drinks=field(saleForm,'Consumiciones por persona','consumiciones','number',{required:true,min:'0',max:'99',step:'1',value:'1'});
 const roperoLabel=node('label',undefined,'venta-check'),ropero=node('input');ropero.type='checkbox';ropero.checked=true;roperoLabel.append(ropero,node('span','Incluye ropero · 2 resguardos al imprimir'));saleForm.append(roperoLabel);
 const quantity=field(saleForm,'Número de personas (1–300)','cantidad','number',{required:true,min:'1',max:'300',step:'1',value:'1'});
 const customer=field(saleForm,'Nombre (opcional)','cliente','text',{maxLength:120,placeholder:'Venta directa'});
 const total=node('strong',money(12),'venta-total');
 function updateTotal(){total.textContent=quantity.value+' × '+money(price.value)+' = '+money(Math.round(Number(price.value)*100)*Number(quantity.value)/100);}
 price.oninput=updateTotal;quantity.oninput=updateTotal;
 function applyPreset(){const v=preset.value;if(v==='pack'){price.value='12';drinks.value='1';ropero.checked=true;}else if(v==='solo'||v==='bebida'){price.value=String(session()?.precio??12);drinks.value=v==='solo'?'0':'1';ropero.checked=false;}updateTotal();}
 preset.onchange=applyPreset;drinks.onchange=()=>{preset.value='custom';};ropero.onchange=()=>{preset.value='custom';};

 const charge=node('button','Registrar cobro y generar entradas');charge.type='submit';
 saleForm.append(total,charge);
 const pendingBox=node('div');pendingBox.hidden=true;const pendingText=node('p','Hay una venta pendiente de confirmar. Reintenta la misma operación; no cobres otra vez.','venta-estado');
 const retry=btn('Comprobar / reintentar',()=>submitPending());
 const discard=btn('Comprobar sin emitir',()=>cancelPending());
 pendingBox.append(pendingText,retry,discard);
 const receipt=node('div',undefined,'venta-ticket');receipt.hidden=true;
 const qrTitle=node('h3','Entrada digital');const canvas=node('canvas');canvas.width=640;canvas.height=810;
 const save=btn('Guardar QR',()=>{if(!lastTicket)return;const a=node('a');a.download='MAGGYK-entrada-'+lastTicket.id+'.png';a.href=canvas.toDataURL('image/png');a.click();});
 const share=btn('Compartir entrada',async()=>{if(!lastTicket)return;try{const blob=await new Promise(r=>canvas.toBlob(r));if(!blob)throw Error('No se pudo preparar el QR');const f=new File([blob],'MAGGYK-entrada.png',{type:'image/png'});if(navigator.canShare?.({files:[f]}))await navigator.share({files:[f],text:'Entrada MAGGYK · QR de un solo uso'});else save.click();}catch(e){if(e.name!=='AbortError')status.textContent=e.message;}});
 const ticketPicker=node('select');ticketPicker.setAttribute('aria-label','Seleccionar entrada del lote');ticketPicker.onchange=()=>{const t=receiptTickets.find(t=>t.id===ticketPicker.value);if(t&&receiptSession)drawTicket(t,receiptSession);};
 function printChoice(){
  const label=node('label',undefined,'venta-check'),input=node('input');input.type='checkbox';
  label.append(input,node('span','Solo resguardos de ropero (sin QR)'));
  return {label,input};
 }
 const receiptChoice=printChoice(),rangeChoice=printChoice();
 const printOne=btn('Imprimir entrada seleccionada',()=>printTickets(lastTicket?[lastTicket]:[],receiptSession,receiptChoice.input.checked),'');
 const printAll=btn('Imprimir todas las entradas de la venta',()=>printTickets(receiptTickets,receiptSession,receiptChoice.input.checked),'');
 receipt.append(qrTitle,ticketPicker,canvas,receiptChoice.label,printOne,printAll,save,share);
 const summary=node('div',undefined,'venta-resumen'),records=node('div');records.setAttribute('aria-label','Últimas entradas de venta directa');
 const refresh=btn('Actualizar ventas',()=>loadSessions());
 const printRange=node('div',undefined,'venta-print-range');printRange.hidden=true;
 const rangeForm=node('form');printRange.append(node('h3','Imprimir entradas vendidas'));
 const rangeStart=field(rangeForm,'Desde el número','desde','number',{required:true,min:'1',step:'1',value:'1'});
 const rangeEnd=field(rangeForm,'Hasta el número','hasta','number',{required:true,min:'1',step:'1',value:'300'});
 const rangeButton=node('button','Imprimir rango / guardar PDF');rangeButton.type='submit';rangeForm.append(rangeChoice.label,rangeButton);
 printRange.append(rangeForm,node('p','Solo entradas pagadas, sin usar y sin anular. Cada entrada con ropero lleva una copia para el cliente y otra para el personal. Al reimprimir se conservan los números.','mgk-ayuda'));
 const cancelBox=node('details');cancelBox.className='venta-print-range';cancelBox.hidden=true;cancelBox.append(node('summary','Anular ventas'));
 const cancelForm=node('form');
 const cancelStart=field(cancelForm,'Desde el número','desde','number',{required:true,min:'1',step:'1',value:'1'});
 const cancelEnd=field(cancelForm,'Hasta el número','hasta','number',{required:true,min:'1',step:'1',value:'1'});
 const cancelRange=node('button','Anular rango de entradas','venta-danger');cancelRange.type='submit';cancelForm.append(cancelRange);
 const cancelAll=btn('Anular todas las entradas sin usar de esta sesión',()=>cancelTickets(soldTickets.filter(t=>!t.utilizada)),'venta-danger');
 cancelBox.append(node('p','Solo se anulan entradas pagadas que no hayan sido utilizadas. Los QR dejan de ser válidos y la venta se conserva como anulada. No se realiza ningún reembolso automático.','mgk-ayuda'),cancelForm,cancelAll);
 cancelForm.onsubmit=e=>{e.preventDefault();if(!cancelForm.reportValidity())return;const a=Number(cancelStart.value),b=Number(cancelEnd.value);if(!Number.isInteger(a)||!Number.isInteger(b)||b<a||b-a>=300){statusText('Selecciona un rango de hasta 300 números.');return;}const selected=soldTickets.filter(t=>t.numero_venta_v251>=a&&t.numero_venta_v251<=b);if(selected.some(t=>t.utilizada)){statusText('El rango contiene entradas utilizadas. No se ha anulado ninguna.');return;}cancelTickets(selected);};
 rangeForm.onsubmit=e=>{e.preventDefault();if(!rangeForm.reportValidity()||!admin()||!session())return;const a=Number(rangeStart.value),b=Number(rangeEnd.value);if(!Number.isInteger(a)||!Number.isInteger(b)||b<a||b-a>=300){statusText('Selecciona un rango de hasta 300 números.');return;}const selected=soldTickets.filter(t=>t.numero_venta_v251>=a&&t.numero_venta_v251<=b&&!t.utilizada);if(!selected.length){statusText('No hay entradas pagadas pendientes de acceso en ese rango.');return;}printTickets(selected,session(),rangeChoice.input.checked);};

 panel.append(title,version,historyTabs,dateLabel,clearDate,selector,closedNote,create,archiveBox,status,saleForm,pendingBox,receipt,summary,refresh,printRange,cancelBox,records);
 let sessions=[],busy=false,seq=0,summarySeq=0,lastTicket=null,localContext=null,receiptTickets=[],receiptSession=null,soldTickets=[],showHistory=false;
 const session=()=>sessions.find(s=>s.id===selector.value);
 const sellable=s=>!!s&&!s.venta_archivada_v252&&s.activo===true&&(!s.fecha_fin||new Date(s.fecha_fin)>new Date());
 function statusText(t){status.textContent=t||'';}
 function lock(value){busy=value;charge.disabled=value||!sellable(session())||!pendingBox.hidden;sessionButton.disabled=value;retry.disabled=value;discard.disabled=value;selector.disabled=value;refresh.disabled=value;for(const b of [activeTab,historyTab,dateFilter,clearDate,archiveOne,archiveDay,cancelRange,cancelAll])b.disabled=value;}
 function pendingState(){
  if(!admin())return null;
  let p=null;
  try{p=read(pendingKey(ctx()));}catch(e){statusText('No se puede acceder al registro local de operaciones. No registres cobros hasta resolverlo.');charge.disabled=true;return null;}
  pendingBox.hidden=!p;saleForm.hidden=!!p||showHistory||!sellable(session());lock(busy);return p;
 }
 function syncPrice(){preset.value='pack';applyPreset();quantity.value='1';updateTotal();pendingState();}
 async function query(q){const {data,error}=await q;if(error)throw error;return data;}
 function resetView(){seq++;summarySeq++;sessions=[];selector.replaceChildren(new Option('Selecciona una sesión',''));summary.replaceChildren();records.replaceChildren();receipt.hidden=true;lastTicket=null;receiptTickets=[];receiptSession=null;soldTickets=[];printRange.hidden=true;cancelBox.hidden=true;archiveBox.hidden=true;closedNote.hidden=true;statusText('');saleForm.hidden=true;pendingBox.hidden=true;}
 function dayOf(s){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s.fecha));}
 function daySessions(){const day=dateFilter.value|| (session()?dayOf(session()):'');return day?sessions.filter(s=>!s.venta_archivada_v252&&dayOf(s)===day):[];}
 function switchHistory(value){if(busy)return;showHistory=value;dateFilter.value='';receipt.hidden=true;lastTicket=null;receiptTickets=[];receiptSession=null;archiveBox.open=false;renderSessions();}
 function renderSessions(preferred){
  if(!admin()||panel.hidden)return;
  const old=preferred||selector.value;const visible=sessions.filter(s=>!!s.venta_archivada_v252===showHistory&&(!dateFilter.value||dayOf(s)===dateFilter.value));
  activeTab.setAttribute('aria-pressed',String(!showHistory));historyTab.setAttribute('aria-pressed',String(showHistory));
  title.textContent=showHistory?'Historial de ventas':'Venta de entradas';
  create.hidden=showHistory;
  selector.replaceChildren(new Option(visible.length?'Selecciona una sesión':showHistory?'No hay sesiones en el historial':'No hay sesiones para esta fecha',''));
  for(const s of visible)selector.add(new Option(s.nombre+' · '+fecha(s.fecha)+(s.venta_archivada_v252?' · Archivada':sellable(s)?'':' · Cerrada'),s.id));
  const target=visible.find(s=>s.id===old)||visible.find(sellable)||visible[0];selector.value=target?.id||'';
  receipt.hidden=true;lastTicket=null;receiptTickets=[];receiptSession=null;
  archiveBox.hidden=!target;archiveOne.textContent=showHistory?'Recuperar esta sesión':'Archivar esta sesión';archiveDay.hidden=showHistory;
  closedNote.hidden=!!(target&&sellable(target)&&!showHistory);
  closedNote.textContent=showHistory?'Aquí se guardan las sesiones archivadas.':target?'Sesión cerrada. Puedes consultar, imprimir, anular o archivar sus ventas. Abre otra sesión para vender.':'Abre una sesión para empezar a vender entradas.';
  rangeChoice.input.checked=false;syncPrice();refreshSummary();
 }
 async function loadSessions(preferred){
  if(!admin()||panel.hidden)return;
  const c=ctx(),n=++seq,old=preferred||selector.value;statusText('Consultando sesiones de venta…');
  try{
   const data=[];for(let from=0;;from+=500){const part=await query(cliente.from('eventos').select('id,nombre,fecha,fecha_fin,activo,aforo,precio,venta_archivada_v252').eq('local_id',c.local).eq('descripcion',marker).order('fecha',{ascending:false}).order('id',{ascending:false}).range(from,from+499));if(!same(c)||n!==seq||panel.hidden)return;data.push(...(part||[]));if(!part||part.length<500)break;}
   sessions=data;renderSessions(old);statusText('');
  }catch(e){if(same(c)&&n===seq&&!panel.hidden){statusText('No se pudieron consultar las sesiones: '+(e.message||'error de conexión'));saleForm.hidden=true;}}
 }
 async function archiveSessions(rows,archive){
  if(busy||!admin()||!rows.length)return;
  if(!pendingBox.hidden){statusText('Confirma primero la venta pendiente.');return;}
  if(rows.length>300){statusText('Selecciona un máximo de 300 sesiones.');return;}
  const c=ctx();
  const sesiones=cantidadMGK(rows.length,'sesión','sesiones'),una=rows.length===1;
  const question=archive?'¿Archivar '+sesiones+' de venta? '+(una?'Se retirará de Ventas actuales y dejará':'Se retirarán de Ventas actuales y dejarán')+' de admitir ventas nuevas. Los QR ya emitidos y el historial se conservan.':'¿Recuperar '+sesiones+' del historial?';
  if(!confirm(question))return;
  lock(true);statusText('Actualizando historial…');
  try{const result=await rpc('mgk_venta252_archivar',{p_eventos:rows.map(x=>x.id),p_archivar:archive});if(result?.estado!=='confirmada')throw Error('No se confirmó el cambio.');if(!same(c)||panel.hidden)return;
   archiveBox.open=false;await loadSessions();
   if(archive)statusText(una?'Sesión archivada. Puedes recuperarla en Historial de ventas.':'Sesiones archivadas. Puedes recuperarlas en Historial de ventas.');
   else statusText(una?'Sesión recuperada. Aparece en Ventas actuales.':'Sesiones recuperadas. Aparecen en Ventas actuales.');
  }catch(e){if(same(c))statusText('No se confirmó el cambio. Actualiza el historial antes de repetir. '+(e.message||''));}finally{lock(false);if(same(c))pendingState();}
 }
 async function cancelTickets(rows){
  const ev=session();if(!admin()||busy||!ev||!rows.length){statusText('No hay entradas disponibles para anular.');return;}
  if(!pendingBox.hidden){statusText('Confirma primero la venta pendiente.');return;}
  if(rows.length>300||rows.some(t=>t.evento_id!==ev.id||t.anulada||t.utilizada||t.pagada!==true)){statusText('Selecciona hasta 300 entradas pagadas y sin utilizar.');return;}
  const c=ctx(),amount=rows.reduce((v,t)=>v+Number(t.precio),0);
  const entradas=cantidadMGK(rows.length,'entrada');
  const reason=prompt('Vas a anular '+entradas+' por un total de '+money(amount)+'. '+(rows.length===1?'Su QR dejará':'Sus QR dejarán')+' de funcionar. Indica el motivo (por ejemplo, venta de prueba).');
  if(reason===null)return;
  if(reason.trim().length<3||reason.trim().length>300){statusText('Escribe un motivo de entre 3 y 300 caracteres.');return;}
  if(!confirm('¿Confirmas anular '+entradas+'? No se devolverá dinero automáticamente.'))return;
  lock(true);statusText('Anulando ventas…');
  try{const result=await rpc('mgk_venta252_anular',{p_evento:ev.id,p_entradas:rows.map(t=>t.id),p_motivo:reason.trim()});if(result?.estado!=='confirmada')throw Error('No se confirmó la anulación.');if(!same(c)||panel.hidden)return;
   receipt.hidden=true;lastTicket=null;receiptTickets=[];receiptSession=null;cancelBox.open=false;
   await refreshSummary();statusText('Anuladas: '+result.anuladas+' · Importe anulado: '+money(result.importe)+'. El historial se conserva. No se ha realizado ningún reembolso.');
  }catch(e){if(same(c)){receipt.hidden=true;lastTicket=null;receiptTickets=[];receiptSession=null;await refreshSummary();statusText(e.message||'No se confirmó. Comprueba el historial antes de repetir.');}}finally{lock(false);if(same(c))pendingState();}
 }
 async function refreshSummary(){
  const s=session(),c=ctx(),n=++summarySeq;summary.replaceChildren();records.replaceChildren();soldTickets=[];printRange.hidden=true;cancelBox.hidden=true;if(!s||!admin()||panel.hidden)return;
  try{
   const rows=[];for(let from=0;;from+=500){const part=await query(cliente.from('entradas').select('id,codigo,evento_id,cliente,precio,consumiciones,ropero,pagada,utilizada,anulada,creada,mgk_solicitud,numero_venta_v251').eq('evento_id',s.id).order('creada',{ascending:false}).order('id',{ascending:false}).range(from,from+499));if(!same(c)||n!==summarySeq||panel.hidden)return;rows.push(...(part||[]));if(!part||part.length<500)break;}
   const active=rows.filter(t=>t.anulada!==true),paid=active.filter(t=>t.pagada===true),count=active.length,voided=rows.filter(t=>t.anulada===true&&t.pagada===true);soldTickets=paid.sort((a,b)=>a.numero_venta_v251-b.numero_venta_v251);printRange.hidden=!paid.some(t=>!t.utilizada);cancelBox.hidden=!paid.some(t=>!t.utilizada);if(paid.length){cancelStart.value=String(paid[0].numero_venta_v251||1);cancelEnd.value=cancelStart.value;}if(paid.length){rangeStart.value=String(paid[0].numero_venta_v251||1);rangeEnd.value=String(paid[Math.min(299,paid.length-1)].numero_venta_v251||300);}
   rangeChoice.label.hidden=!paid.some(t=>!t.utilizada&&t.ropero===true);
   if(rangeChoice.label.hidden)rangeChoice.input.checked=false;
   for(const [label,value] of [['Vendidas',String(paid.length)],['Cobrado vigente',money(paid.reduce((a,t)=>a+Number(t.precio),0))],['Anuladas',String(voided.length)],['Importe anulado',money(voided.reduce((a,t)=>a+Number(t.precio),0))],['Con ropero',String(paid.filter(t=>t.ropero===true).length)],['Accesos',String(active.filter(t=>t.utilizada===true).length)],['Disponibles',String(Math.max(0,Number(s.aforo)-count))]]){const box=node('div');box.append(node('span',label),node('strong',value));summary.append(box);}
   records.append(node('h3','Últimas entradas'));
   if(!paid.length)records.append(node('p','Todavía no hay ventas confirmadas.','mgk-ayuda'));
   for(const t of [...paid].reverse().slice(0,15)){const row=node('div',undefined,'venta-registro'),label=node('span','N.º '+num(t)+' · '+money(t.precio)+(t.ropero?' · Ropero':'')+(t.utilizada?' · Utilizada':''));row.append(label);if(!t.utilizada){const actions=node('div',undefined,'venta-registro-acciones');actions.append(btn('Ver / imprimir',()=>{if(same(c)&&session()?.id===s.id&&!busy)showTickets([t],s);}),btn('Anular',()=>{if(same(c)&&session()?.id===s.id)cancelTickets([t]);},'venta-danger'));row.append(actions);}records.append(row);}if(voided.length){const h=node('details');h.append(node('summary','Historial de anuladas ('+voided.length+')'));for(const t of voided.slice(0,300))h.append(node('p','N.º '+num(t)+' · '+money(t.precio)+' · Anulada','mgk-ayuda'));records.append(h);}
  }catch(e){if(same(c)&&n===summarySeq&&!panel.hidden)summary.append(node('p','No se pudo actualizar el resumen. No se muestran importes sin confirmar.'));}
 }
 createForm.onsubmit=async e=>{
  e.preventDefault();if(!admin()||busy||!createForm.reportValidity())return;
  const c=ctx();let p;try{
   const saved=read(eventKey(c));
   const a=instanteFormularioMGK(start.value,saved?.data.fecha),b=instanteFormularioMGK(end.value,saved?.data.fecha_fin);
   if(b<=a||b<=new Date())throw Error('El cierre debe ser posterior a la apertura y a la hora actual.');
   const name=sessionName.value.trim();if(!name)throw Error('Escribe el nombre de la sesión.');
   const data={nombre:'Venta · '+name,fecha:a.toISOString(),fecha_fin:b.toISOString(),aforo:Number(capacity.value),precio:Number(sessionPrice.value),descripcion:marker,activo:true,local_id:c.local};
   if(saved&&JSON.stringify(saved.data)!==JSON.stringify(data))throw Error('Hay una apertura pendiente. Repite los mismos datos para comprobarla antes de cambiar el formulario.');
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
  lastTicket=t;ticketPicker.value=t.id;
  receiptChoice.label.hidden=t.ropero!==true;
  receiptChoice.input.checked=false;
 qrTitle.textContent='Entrada n.º '+num(t)+(receiptTickets.length>1?' · '+receiptTickets.length+' entradas':'');
 if(typeof window.mgkPintarTicket250==='function'){window.mgkPintarTicket250(canvas,{codigo:t.codigo,marca:nombreNegocioMGK(),evento:s.nombre,fecha:s.fecha,nombre:t.cliente||'Venta directa',precio:t.precio,consumiciones:t.consumiciones,tipo:'bebidas',venta:true,ropero:t.ropero===true,numero:t.numero_venta_v251});receipt.hidden=false;return;}
  const q=qrcode(0,'M');q.addData(t.codigo);q.make();const g=canvas.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,640,810);g.fillStyle='#151020';g.textAlign='center';
  const text=(v,y,size,bold=false)=>{g.font=(bold?'bold ':'')+size+'px Arial';g.fillText(String(v),320,y,600);};
  text(nombreNegocioMGK(),65,48,true);text('ENTRADA · VENTA DIRECTA',105,25,true);text(s.nombre,146,24);text(fecha(s.fecha),176,21);text(money(t.precio)+' · '+cantidadMGK(t.consumiciones,'consumición','consumiciones'),212,23,true);
  const n=q.getModuleCount(),z=Math.floor(440/(n+8)),w=z*(n+8),x=Math.floor((640-w)/2),y=242;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))g.fillRect(x+(j+4)*z,y+(i+4)*z,z,z);
  text('N.º '+num(t)+(t.ropero?' · Incluye ropero':''),710,23,true);text('Pagada · QR de un solo acceso',735,25,true);text('Presenta esta entrada en puerta',775,22);receipt.hidden=false;
 }
 saleForm.onsubmit=async e=>{
  e.preventDefault();const s=session(),c=ctx();if(!admin()||busy||!sellable(s)||!saleForm.reportValidity())return;
  try{
   if(read(pendingKey(c)))return pendingState();
   const amount=Number(price.value),n=Number(drinks.value),qty=Number(quantity.value);if(!Number.isFinite(amount)||amount<0||!Number.isInteger(n)||n<0||n>99||!Number.isInteger(qty)||qty<1||qty>300)throw Error('Revisa el precio, la cantidad y las consumiciones.');
   const due=Math.round(amount*100)*qty/100;
   if(!confirm('¿Confirmas que ya has recibido '+money(due)+' por '+cantidadMGK(qty,'entrada')+'? '+money(amount)+' por persona · '+cantidadMGK(n,'consumición','consumiciones')+(ropero.checked?' + ropero':'')+'. La aplicación no realiza el cobro.'))return;
   const p={p_evento:s.id,p_cliente:customer.value.trim()||'Venta directa',p_precio:amount,p_consumiciones:n,p_ropero:ropero.checked,p_cantidad:qty,p_solicitud:crypto.randomUUID()};
   persist(pendingKey(c),{p,s});receipt.hidden=true;pendingState();await submitPending();
  }catch(err){statusText(err.message||'No se pudo preparar la venta.');}
 };
 async function submitPending(){
  if(!admin()||busy)return;const c=ctx();let saved;try{saved=read(pendingKey(c));}catch(e){statusText(e.message);return;}if(!saved)return;
  lock(true);statusText('Comprobando venta con el servidor…');
  try{
   const rows=await recoverSale(saved,'emitir');if(!rows.length)throw Error('Respuesta no confirmada');
   clear(pendingKey(c));if(!same(c)||panel.hidden)return;
   selector.value=saved.s.id;customer.value='';quantity.value='1';updateTotal();pendingState();statusText('Cobro registrado. '+cantidadMGK(rows.length,'entrada generada','entradas generadas')+'.');try{showTickets(rows,saved.s);}catch{statusText('Cobro registrado. Recupera las entradas desde el historial.');}await refreshSummary();
  }catch(e){if(same(c))statusText('Venta sin confirmar. NO vuelvas a cobrar. Comprueba o reintenta esta misma operación. '+(e.message||''));}
  finally{lock(false);if(same(c))pendingState();}
 }
 async function cancelPending(){
  if(!admin()||busy)return;const c=ctx();let saved;try{saved=read(pendingKey(c));}catch(e){statusText(e.message);return;}if(!saved)return;
  lock(true);try{
   const rows=await recoverSale(saved,'consultar');if(!same(c))return;
   if(rows.length){clear(pendingKey(c));selector.value=saved.s.id;statusText('La venta ya estaba registrada. No se ha duplicado.');try{showTickets(rows,saved.s);}catch{statusText('La venta ya estaba registrada. Recupera las entradas desde el historial.');}await refreshSummary();return;}
   // No cancelar ante una respuesta ambigua: una petición anterior podría seguir ejecutándose.
   statusText('No aparece una venta confirmada. Por seguridad, reintenta la misma operación; no se generará un segundo QR.');
  }catch(e){if(same(c))statusText('No se pudo comprobar. Mantén la operación pendiente.');}finally{lock(false);if(same(c))pendingState();}
 }
 function close(){if(panel.hidden)return;panel.hidden=true;tab.setAttribute('aria-pressed','false');seq++;summarySeq++;receipt.hidden=true;lastTicket=null;receiptTickets=[];receiptSession=null;soldTickets=[];printRange.hidden=true;cancelBox.hidden=true;archiveBox.hidden=true;}
 async function recoverSale(saved,action){
  let rows;
  if(saved.p.p_cantidad!=null){
   const result=await rpc('mgk_venta251_lote',{...saved.p,p_accion:action});
   if(result?.estado==='pendiente'&&action==='consultar')return [];
   if(result?.estado!=='confirmada')throw Error('Respuesta no confirmada');
   rows=result.entradas;
  }else if(action==='consultar'){
   const t=await query(cliente.from('entradas').select('id,codigo,evento_id,cliente,precio,consumiciones,ropero,pagada,utilizada,anulada,creada,numero_venta_v251').eq('evento_id',saved.p.p_evento).eq('mgk_solicitud',saved.p.p_solicitud).maybeSingle());rows=t?[t]:[];
  }else{const t=await rpc('mgk_emitir',saved.p);rows=Array.isArray(t)?t:[t];}
  if(!Array.isArray(rows)||(rows.length!==Number(saved.p.p_cantidad||1)&&!(action==='consultar'&&!rows.length))||rows.some(t=>!t?.id||!uuidV15(t.codigo)||t.evento_id!==saved.p.p_evento||t.pagada!==true||!Number.isInteger(t.numero_venta_v251))||new Set(rows.map(t=>t.codigo)).size!==rows.length)throw Error('Respuesta de venta no confirmada');
  return rows;
 }
 function num(t){return String(t.numero_venta_v251??'').padStart(3,'0');}
 function showTickets(rows,s){receiptTickets=rows.filter(t=>!t.anulada&&!t.utilizada);receiptSession=s;if(!receiptTickets.length){receipt.hidden=true;return;}ticketPicker.replaceChildren(...receiptTickets.map(t=>new Option('Entrada n.º '+num(t),t.id)));ticketPicker.hidden=receiptTickets.length===1;printAll.hidden=receiptTickets.length===1;drawTicket(receiptTickets[0],s);}

 const previousMode=modo;modo=function(p){close();return previousMode(p);};
 function open(){if(!admin()||busy)return;modo(false);detener();cerrarVistaRopero();$('emision').hidden=true;$('puerta').hidden=true;$('admin').hidden=true;$('modoEmitir').setAttribute('aria-pressed','false');$('modoPuerta').setAttribute('aria-pressed','false');tab.setAttribute('aria-pressed','true');panel.hidden=false;localContext=ctx();showHistory=false;dateFilter.value='';activeTab.setAttribute('aria-pressed','true');historyTab.setAttribute('aria-pressed','false');resetView();pendingState();restoreSessionForm();loadSessions();panel.scrollIntoView?.({block:'start'});}

function salePair(t,s,brand){
 const day=new Date(s.fecha).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'});
 return parRoperoMGK(t,t.numero_venta_v251,brand,String(s.nombre||'').replace(/^Venta · /,''),day,'V');
}
function buildPDF(tickets,session,brand){
 const W=595.28,H=841.89,margin=24,boxW=W-margin*2,boxH=150,gap=8,perPage=5;
 const sanitize=v=>textoPdfMGK.esc(String(v??'').replace(/€/g,' EUR'));
 const fmt=n=>Number(n.toFixed(2)).toString();
 let objs=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'],kids=[];
 function makePage(items,pno){
  let out='0 g 0 G 0.8 w\n';
  function rect(x,y,w,h,fill=false){out+=[x,y,w,h].map(fmt).join(' ')+' re '+(fill?'f':'S')+'\n';}
  function txt(x,y,size,v,bold=false,max=200){const z=textoPdfMGK.recortar(String(v??''),size,max);out+='BT /F'+(bold?'2':'1')+' '+fmt(size)+' Tf 1 0 0 1 '+fmt(x)+' '+fmt(y)+' Tm ('+sanitize(z)+') Tj ET\n';}
  txt(margin,H-15,8,brand+' | Entradas de venta directa',true,350);txt(W-70,H-15,8,'Pág. '+pno);
  items.forEach((t,i)=>{
   const y=H-24-boxH-i*(boxH+gap),x=margin,stub=t.ropero===true?188:0,mainW=boxW-stub,number=String(t.numero_venta_v251).padStart(3,'0'),qrX=x+mainW-108,qrY=y+24;
   rect(x,y,boxW,boxH);
   if(stub)out+=pdfParRoperoMGK(salePair(t,session,brand),x+mainW,y,stub,boxH,'F2');
   const tx=x+10,mw=mainW-124;
   txt(tx,y+boxH-20,18,brand,true,mw);txt(tx,y+boxH-34,9,'ENTRADA DE VENTA DIRECTA',true,mw);
   txt(tx,y+boxH-56,18,'N.º '+number,true,mw);
   const n=Number(t.consumiciones)||0,descr=n===0?'ENTRADA':'ENTRADA + '+cantidadMGK(n,'CONSUMICIÓN','CONSUMICIONES');
   txt(tx,y+boxH-72,11,descr,true,mw);
   if(t.ropero)txt(tx,y+boxH-86,11,'INCLUYE ROPERO',true,mw);
   txt(tx,y+44,10,Number(t.precio).toFixed(2)+' EUR - PAGADA',true,mw);
   txt(tx,y+31,8,String(session.nombre||'').replace(/^Venta · /,''),false,mw);
   txt(tx,y+19,8,fecha(session.fecha),false,mw);
   txt(tx,y+7,7,'Resguardo del cliente - conservar',false,mw);
   const qr=qrcode(0,'M');qr.addData(t.codigo);qr.make();const count=qr.getModuleCount(),z=2.3,w=(count+8)*z;
   out+='1 g\n';rect(qrX,qrY,w,w,true);out+='0 g\n';
   for(let rr=0;rr<count;rr++){let cc=0;while(cc<count){if(!qr.isDark(rr,cc)){cc++;continue;}const start=cc;while(cc<count&&qr.isDark(rr,cc))cc++;rect(qrX+(4+start)*z,qrY+(4+count-1-rr)*z,(cc-start)*z,z,true);}}
   txt(qrX,y+12,7,'QR: un solo acceso',true,101);
  });
  const id=objs.length+1;kids.push(id+' 0 R');
  objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+out.length+' >>\nstream\n'+out+'endstream');
 }
 for(let i=0;i<tickets.length;i+=perPage)makePage(tickets.slice(i,i+perPage),i/perPage+1);
 objs[1]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objs.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n';}
 const pos=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF';return pdf;
}
function printTickets(tickets,s,onlyCoats=false){
 if(!admin()||!s||session()?.id!==s.id||panel.hidden||document.body.dataset.mgkView==='config')return;
 try{
  const valid=tickets.filter(t=>t.evento_id===s.id&&t.pagada===true&&!t.anulada&&!t.utilizada&&uuidV15(t.codigo)&&Number.isInteger(t.numero_venta_v251));
  if(!valid.length)throw Error('No hay entradas válidas para imprimir.');
  const ordered=[...valid].sort((a,b)=>a.numero_venta_v251-b.numero_venta_v251);
  const brand=nombreNegocioMGK(),coats=ordered.filter(t=>t.ropero===true);
  if(onlyCoats&&!coats.length)throw Error('Ninguna de las entradas seleccionadas incluye ropero.');
  const pdf=onlyCoats?pdfValesV16(coats.map(t=>({n:0,ropero:salePair(t,s,brand)}))):buildPDF(ordered,s,brand);
  const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));const a=node('a');
  a.href=url;a.download=(onlyCoats?'MAGGYK-ropero-':'MAGGYK-entradas-')+num(ordered[0])+'-'+num(ordered[ordered.length-1])+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);
  const info=coats.length?'Ropero · '+coats.length+' para clientes + '+coats.length+' para el personal. ':'';
  statusText((onlyCoats?'':'PDF de '+cantidadMGK(ordered.length,'entrada')+'. ')+info+'Ábrelo en Descargas y pulsa Imprimir.');
 }catch(e){statusText(e.message||'No se pudo preparar la impresión.');}
}
 function restoreSessionForm(){try{const p=read(eventKey(ctx()));if(!p)return;sessionName.value=p.data.nombre.replace(/^Venta · /,'');start.value=fechaFormularioMGK(p.data.fecha);end.value=fechaFormularioMGK(p.data.fecha_fin);capacity.value=p.data.aforo;sessionPrice.value=p.data.precio;create.open=true;}catch{}}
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
