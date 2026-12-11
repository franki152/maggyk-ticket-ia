/* Isolated V244 browser fixtures. No customer data or network requests. */
function installCancellationFixtures({cancelled=false,legacy=false}={}){
 const state=window.__fixture,copy=x=>JSON.parse(JSON.stringify(x));
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const makeEntry=(number,base=810000)=>({
  id:uid(base+number),codigo:uid(base+1000+number),invitacion:uid(base+2000+number),
  numero_paquete:number,numero_publico:number===1?null:number-1,numero_anterior:number===1?null:number-1,
  cliente:number===1?'Lucía':'Invitado '+String(number).padStart(3,'0'),responsable:number===1,
  precio:number<=31?30:15,tipo_consumo:number<=31?'copas':'bebidas',consumiciones:number<=31?3:2,
  consumidas:0,ropero:false,ropero_utilizado:false,utilizada:false,anulada:false,
  envio:'confirmado',envio_estado:'recibida',envio_revision:uid(base+3000+number),
  envio_confirmacion:'manual_publico',envio_confirmado_en:'2099-12-10T20:05:00Z',
  recepcion_entrega:uid(base+4000+number),recepcion_estado:'aceptada',recepcion_aceptada_en:'2099-12-10T20:10:00Z',
  qr_guardado_en:'2099-12-10T20:12:00Z'
 });
 const main={id:uid(808000),token:uid(808100),local_id:state.activeLocal,nombre:'Lucía · Prueba local',revision:'44444444444444444444444444444441',
  seguimiento_version:240,total:1050,abonado:502.5,pendiente:547.5,
  evento:{id:uid(808200),nombre:'Lucía · Prueba local',fecha:'2099-12-12T18:00:00Z',fecha_fin:'2099-12-13T05:00:00Z',fecha_local:'2099-12-12',inicio_local:'19:00',fin_local:'06:00',aforo:100,activo:true,local_nombre:'MAGGYK',local_tema:'noche'},
  entradas:Array.from({length:39},(_,i)=>makeEntry(i+1))};
 main.entradas[1].utilizada=true;main.entradas[1].envio_estado='utilizada';
 main.entradas[2].consumidas=1;
 main.entradas[3].ropero=true;main.entradas[3].ropero_utilizado=true;
 if(cancelled){main.entradas[38].anulada=true;main.total-=15;main.pendiente-=15;}
 if(legacy)delete main.seguimiento_version;
 const other={...copy(main),id:uid(808001),token:uid(808101),nombre:'Otra reserva de prueba',total:45,abonado:15,pendiente:30,entradas:[makeEntry(1,820000),makeEntry(32,820000)]};
 state.groups.splice(0,state.groups.length,main,other);
 state.cancelCalls=[];state.cancelReplay={};state.cancelRevision=1;state.cancelMutations=0;
 state.failCancelAfterCommit=false;state.failCancelPrepare=false;state.holdCancel=false;state.holdLookup=false;
 state.originalTickets=copy(main.entradas);state.originalOther=copy(other);
 const amount=g=>({personas:g.entradas.filter(t=>!t.anulada).length,total:g.total,abonado:g.abonado,pendiente:g.pendiente});
 const rows=g=>g.entradas.map(t=>({...t,
  puede_reactivar:!t.utilizada&&!t.anulada,
  puede_confirmar:!t.utilizada&&!t.anulada&&!t.responsable&&!t.recepcion_aceptada_en
 }));
 const detail=g=>({...g,grupo:g.id,entrada_propia:g.entradas.find(t=>t.responsable)?.id,entradas:rows(g)});
 const result=data=>({data:copy(data),error:null}),failure=message=>({data:null,error:{message}});
 function preview(g,t){
  const before=amount(g);let block=null;
  if(t.anulada)block='La entrada ya está anulada.';
  else if(t.responsable)block='La entrada 001 pertenece a la persona responsable.';
  else if(t.utilizada)block='La entrada ya registró un acceso.';
  else if(t.consumidas>0)block='Ya tiene consumiciones utilizadas.';
  else if(t.ropero_utilizado)block='La entrada ya se utilizó en el ropero.';
  const refund=block?0:Math.max(0,Math.round((g.abonado-(g.total-t.precio))*100)/100);
  if(refund>0)block='El importe recibido supera el nuevo total. Revisa el cobro antes de eliminar la entrada.';
  const after=block?copy(before):{personas:before.personas-1,total:g.total-t.precio,abonado:g.abonado,pendiente:Math.round((g.total-t.precio-g.abonado)*100)/100};
  return {reserva:detail(g),entrada:copy(t),revision:g.revision,puede_anular:!block,motivo_bloqueo:block,importe:t.precio,antes:before,despues:after,a_devolver:refund};
 }
 const create=window.supabase.createClient;
 window.supabase.createClient=(...args)=>{const client=create(...args),original=client.rpc;client.rpc=async(name,p={})=>{
  const action=p.p_accion,d=p.p_datos||{};
  if(['mgk_reserva_editar','mgk_reserva_envios'].includes(name)){
   state.cancelCalls.push({name,action,data:copy(d)});
   const g=state.groups.find(x=>x.id===d.grupo&&x.local_id===state.activeLocal);
   if(state.role!=='admin'||!g)return failure('Sin permiso para esta reserva.');
   if(action==='ver')return result(detail(g));
   if(name==='mgk_reserva_envios')return failure('Acción de envío no incluida en esta prueba.');
   if(action==='buscar_qr'){
    const raw=String(d.codigo||'').trim();
    const found=g.entradas.find(t=>t.codigo===raw);
    const response=found?result({reserva:detail(g),entrada_id:found.id}):failure('Este QR no pertenece a esta reserva.');
    if(state.holdLookup){state.holdLookup=false;return new Promise(resolve=>{state.finishLookup=()=>resolve(response);});}
    return response;
   }
   const ticket=g.entradas.find(t=>t.id===d.entrada);
   if(!ticket)return failure('Entrada no disponible en esta reserva.');
   if(action==='preparar_anulacion'){
    if(state.failCancelPrepare)return failure('No se pudo consultar la reserva. Reintenta.');
    return result(preview(g,ticket));
   }
   if(action==='anular'){
    if(!d.solicitud)return failure('Falta la solicitud.');
    if(state.cancelReplay[d.solicitud]){
     if(state.cancelReplay[d.solicitud].payload!==JSON.stringify(d))return failure('La solicitud no coincide con la original.');
     return result(detail(g));
    }
    if(d.revision!==g.revision)return failure('La reserva ha cambiado. Actualiza antes de continuar.');
    const prepared=preview(g,ticket);if(!prepared.puede_anular)return failure(prepared.motivo_bloqueo);
    if(!d.motivo||d.motivo.trim().length<3)return failure('Indica el motivo.');
    const commit=()=>{
     ticket.anulada=true;ticket.anulada_en='2099-12-11T19:00:00Z';ticket.anulacion_motivo=d.motivo;
     g.total=prepared.despues.total;g.pendiente=prepared.despues.pendiente;
     g.revision='4444444444444444444444444444444'+String(++state.cancelRevision);
     state.cancelReplay[d.solicitud]={payload:JSON.stringify(d)};state.cancelMutations++;
     if(state.failCancelAfterCommit){state.failCancelAfterCommit=false;return failure('Respuesta interrumpida. Reintenta la misma eliminación.');}
     return result(detail(g));
    };
    if(state.holdCancel){state.holdCancel=false;return new Promise(resolve=>{state.finishCancel=()=>resolve(commit());});}
    return commit();
   }
   return failure('Acción no incluida en esta prueba.');
  }
  if(name==='mgk_v15_reparto'&&action==='ver'){
   const g=state.groups.find(x=>x.token===p.p_token);if(!g)return failure('Enlace no disponible.');
   return result({...(g.seguimiento_version?{seguimiento_version:g.seguimiento_version}:{}),nombre:g.nombre,evento:g.evento,entrada_propia:g.entradas.find(t=>t.responsable)?.id,
    entradas:rows(g).map(({codigo,invitacion,precio,pagada,telefono,invitado,recepcion_entrega,puede_reactivar,puede_confirmar,...t})=>t)});
  }
  if(['mgk_v15_ticket','mgk_ticket_recepcion','mgk_ticket_guardado'].includes(name)){
   const g=state.groups.find(g=>g.entradas.some(t=>t.invitacion===p.p_token)),t=g?.entradas.find(t=>t.invitacion===p.p_token);
   if(t?.anulada)return failure('Entrada anulada.');
  }
  return original.call(client,name,p);
 };return client;};
}
module.exports={installCancellationFixtures};
