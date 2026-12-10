/* Extends the isolated app fixtures with versioned reservation editing. */
function installReservationFixtures({merged=false}={}){
 const state=window.__fixture,uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),clone=x=>JSON.parse(JSON.stringify(x));
 function make(id,nombre,copas,bebidas,abonado){
  const g={id:uid(id),token:uid(id+100),local_id:state.activeLocal,nombre,revision:'r1',total:copas*30+bebidas*15,abonado,
   evento:{id:uid(id+200),nombre,fecha:'2099-12-12T18:00:00Z',fecha_fin:'2099-12-13T05:00:00Z',fecha_local:'2099-12-12',inicio_local:'19:00',fin_local:'06:00',aforo:100,activo:true,local_nombre:'MAGGYK'},
   entradas:Array.from({length:copas+bebidas},(_,i)=>({id:uid(id*100+i),codigo:uid(id*100+1000+i),invitacion:uid(id*100+2000+i),cliente:nombre+' · '+String(i+1).padStart(3,'0'),responsable:i===0,precio:i<copas?30:15,tipo_consumo:i<copas?'copas':'bebidas',consumiciones:i<copas?3:2,consumidas:i===1?2:0,ropero:false,ropero_utilizado:false,utilizada:i===1,envio:i===1?'confirmado':'pendiente',anulada:false}))};g.pendiente=g.total-g.abonado;return g;
 }
 const lucia=make(800,'RESERVA B',30,6,495),extra=make(801,'RESERVA B EXTRA',1,1,7.50),otro=make(802,'Reserva C',2,1,0);
 state.groups.splice(0,state.groups.length,lucia,extra,otro);state.edits=[];state.savedEdits={};state.failEditAfterCommit=false;state.extraOwn=extra.entradas[0].id;
 if(merged){extra.originalOwn=extra.entradas[0].id;extra.fusionada=lucia.id;for(const t of extra.entradas){if(t.responsable){t.personal=true;t.responsable=false;}lucia.entradas.push(t);}lucia.total+=extra.total;lucia.abonado+=extra.abonado;lucia.pendiente=lucia.total-lucia.abonado;extra.cancelada=true;}
 const create=window.supabase.createClient;
 window.supabase.createClient=(...args)=>{
  const client=create(...args),original=client.rpc;
  client.rpc=async(name,p={})=>{
   if(name==='mgk_reserva_editar'){
    const action=p.p_accion,d=p.p_datos||{};state.edits.push({action,data:clone(d)});
    const g=state.groups.find(x=>x.id===d.grupo&&!x.cancelada);
    if(state.role!=='admin'||!g||g.local_id!==state.activeLocal)return {data:null,error:{message:'Sin permiso para esta reserva'}};
    if(action==='ver')return {data:clone(g),error:null};
    if(state.savedEdits[d.solicitud])return {data:clone(state.savedEdits[d.solicitud]),error:null};
    if(!d.solicitud||d.revision!==g.revision)return {data:null,error:{message:'La reserva ha cambiado. Actualiza antes de guardar.'}};
    if(action==='editar'){
     if(d.nombre!=null){g.nombre=d.nombre;g.evento.nombre=d.nombre;}
     if(d.fecha!=null)Object.assign(g.evento,{fecha_local:d.fecha,inicio_local:d.inicio,fin_local:d.fin,fecha:d.fecha+'T18:00:00Z'});
     if(d.abonado!=null){if(!d.motivo||d.abonado<0||d.abonado>g.total)return {data:null,error:{message:'Importe o motivo no válido'}};g.abonado=d.abonado;}
    }else if(action==='anadir'){
     for(let i=0;i<d.copas+d.bebidas;i++){const copa=i<d.copas,index=g.entradas.length;g.entradas.push({id:uid(200000+index),codigo:uid(210000+index),invitacion:uid(220000+index),cliente:g.nombre+' · '+String(index+1).padStart(3,'0'),responsable:false,precio:copa?d.precio_copas:d.precio_bebidas,tipo_consumo:copa?'copas':'bebidas',consumiciones:copa?d.num_copas:d.num_bebidas,consumidas:0,ropero:d.ropero,utilizada:false,envio:'pendiente',anulada:false});}
     g.total+=d.copas*d.precio_copas+d.bebidas*d.precio_bebidas;
    }else if(action==='oferta'){
     const rows=g.entradas.filter(t=>d.entradas.includes(t.id));
     if(rows.some(t=>t.consumidas>d.consumiciones))return {data:null,error:{message:'Ya hay consumiciones utilizadas'}};
     for(const t of rows){g.total+=d.precio-t.precio;Object.assign(t,{precio:d.precio,consumiciones:d.consumiciones,ropero:d.ropero,tipo_consumo:d.tipo_consumo});}
    }else if(action==='fusionar'){
     const source=state.groups.find(x=>x.id===d.origen&&!x.cancelada);
     if(!source||source.local_id!==g.local_id||source.revision!==d.revision_origen)return {data:null,error:{message:'La reserva de origen ha cambiado. Actualiza.'}};
     source.originalOwn=source.entradas.find(t=>t.responsable)?.id;source.fusionada=g.id;
     for(const t of source.entradas){if(t.responsable){t.personal=true;t.responsable=false;}g.entradas.push(t);}
     g.total+=source.total;g.abonado+=source.abonado;source.cancelada=true;
    }else return {data:null,error:{message:'Acción desconocida'}};
    g.pendiente=Math.round((g.total-g.abonado)*100)/100;g.revision='r'+(Number(g.revision.slice(1))+1);state.savedEdits[d.solicitud]=clone(g);
    if(state.failEditAfterCommit){state.failEditAfterCommit=false;return {data:null,error:{message:'Respuesta interrumpida. Reintenta el mismo cambio.'}};}
    return {data:clone(g),error:null};
   }
   if(name==='mgk_v15_reparto'){
    const source=state.groups.find(g=>g.token===p.p_token),g=source?.fusionada?state.groups.find(g=>g.id===source.fusionada):source;
    if(!g)return {data:null,error:{message:'Enlace no disponible'}};
    const propias=source.fusionada?source.entradas:g.entradas,own=source.fusionada?source.originalOwn:propias.find(t=>t.responsable)?.id;
    if(p.p_accion==='ver')return {data:{nombre:g.nombre,evento:g.evento,entrada_propia:own,entradas:propias.map(t=>({id:t.id,cliente:t.cliente,responsable:t.responsable,personal:t.personal||t.responsable,consumiciones:t.consumiciones,tipo_consumo:t.tipo_consumo,envio:t.envio,utilizada:t.utilizada,anulada:t.anulada}))},error:null};
    if(p.p_accion==='mi_entrada')return {data:{invitacion:propias.find(t=>t.id===own).invitacion},error:null};
   }
   return original.call(client,name,p);
  };
  return client;
 };
}
module.exports={installReservationFixtures};
