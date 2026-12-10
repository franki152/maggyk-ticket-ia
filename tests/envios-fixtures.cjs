/* Shipment fixture extension: all mutations stay in memory. */
function installEnviosFixtures(){
 const state=window.__fixture,copy=x=>JSON.parse(JSON.stringify(x)),uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 state.enviosCalls=[];state.enviosReplay={};state.enviosSeq=880000;
 for(const g of state.groups)for(const [i,t]of g.entradas.entries()){t.envio_revision=uid(++state.enviosSeq);t.envio_estado=t.responsable?'personal':i===1||i===2?'anterior':i===3?'preparada':i===4?'confirmada':t.utilizada?'utilizada':'disponible';t.envio=t.envio_estado==='disponible'?'pendiente':t.envio_estado==='preparada'?'preparado':t.envio_estado==='anterior'?'anterior':'confirmado';if(i===3)t.prep=uid(++state.enviosSeq);t.envio_confirmacion=t.envio_estado==='confirmada'?'manual_publico':null;}
 const rows=g=>{let num=0;return g.entradas.map(t=>({...t,numero_publico:t.responsable?null:++num,puede_reactivar:!t.utilizada&&!t.responsable&&!t.personal&&!t.anulada&&['preparada','confirmada','anterior'].includes(t.envio_estado),puede_confirmar:!t.utilizada&&!t.responsable&&!t.personal&&!t.anulada&&['preparada','anterior'].includes(t.envio_estado)}));};
 const detail=g=>({...g,grupo:g.id,entrada_propia:g.entradas.find(t=>t.responsable)?.id,entradas:rows(g)});
 const create=window.supabase.createClient;
 window.supabase.createClient=(...args)=>{const c=create(...args),original=c.rpc;c.rpc=async(name,p={})=>{
  const d=p.p_datos||{},a=p.p_accion;
  if(name==='mgk_reserva_envios'){
   state.enviosCalls.push({name,action:a,data:copy(d)});const g=state.groups.find(g=>g.id===d.grupo&&g.local_id===state.activeLocal);
   if(state.role!=='admin'||!g)return {data:null,error:{message:'Sin permiso'}};
   if(a==='ver')return {data:copy(detail(g)),error:null};
   if(state.enviosReplay[d.solicitud])return {data:copy(detail(g)),error:null};
   const t=g.entradas.find(t=>t.id===d.entrada);
   if(!t||t.utilizada||t.responsable||t.personal||t.anulada)return {data:null,error:{message:'Esta entrada no se puede reactivar'}};
   if(t.envio_revision!==d.revision)return {data:null,error:{message:'El estado cambió. Actualiza antes de continuar.'}};
   if(!d.motivo||d.motivo.length<3)return {data:null,error:{message:'Indica el motivo'}};
   t.envio_confirmacion=a==='reactivar'?null:'manual_jefe';t.envio_estado=a==='reactivar'?'disponible':'confirmada';t.envio=a==='reactivar'?'pendiente':'confirmado';t.envio_revision=uid(++state.enviosSeq);t.prep=null;state.enviosReplay[d.solicitud]=true;
   return {data:copy(detail(g)),error:null};
  }
  if(name==='mgk_v15_reparto'){
   const g=state.groups.find(g=>g.token===p.p_token);if(!g)return {data:null,error:{message:'Enlace no disponible'}};
   if(a==='ver')return {data:copy({nombre:g.nombre,evento:g.evento,entrada_propia:g.entradas.find(t=>t.responsable)?.id,entradas:rows(g).map(({codigo,invitacion,precio,pagada,telefono,invitado,...t})=>t)}),error:null};
   if(['preparar_envio','confirmar_envio'].includes(a)){
    state.enviosCalls.push({name,action:a,data:copy(d)});if(state.enviosReplay[d.solicitud])return {data:copy(state.enviosReplay[d.solicitud]),error:null};
    const t=g.entradas.find(t=>t.id===d.entrada);if(!t||t.utilizada||t.responsable||t.personal||t.anulada)return {data:null,error:{message:'Entrada no disponible'}};
    if(t.envio_revision!==d.revision)return {data:null,error:{message:'El estado cambió. Actualiza antes de continuar.'}};
    let r;
    if(a==='preparar_envio'){
     if(!['disponible','preparada'].includes(t.envio_estado))return {data:null,error:{message:'El jefe debe reactivar esta entrada'}};
     t.prep=uid(++state.enviosSeq);t.envio_revision=uid(++state.enviosSeq);t.envio_estado='preparada';t.envio='preparado';r={entrada:t.id,invitacion:t.invitacion,cliente:t.cliente,revision:t.envio_revision,preparacion:t.prep,estado:'preparada',bloqueada:false};
    }else{
     if(t.envio_estado!=='preparada'||t.prep!==d.preparacion)return {data:null,error:{message:'Preparación no válida'}};
     t.envio_estado='confirmada';t.envio_confirmacion='manual_publico';t.envio='confirmado';t.envio_revision=uid(++state.enviosSeq);r={entrada:t.id,revision:t.envio_revision,preparacion:t.prep,estado:'confirmada',bloqueada:true};
    }
    state.enviosReplay[d.solicitud]=copy(r);
    if(state.failEnvioResponse===a){state.failEnvioResponse=null;return {data:null,error:{message:'Respuesta interrumpida. Reintenta.'}};}
    return {data:copy(r),error:null};
   }
  }
  return original.call(c,name,p);
 };return c;};
}
module.exports={installEnviosFixtures};
