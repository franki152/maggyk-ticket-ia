// Isolated browser fixtures. No request in this harness reaches the real database.
function installFixtures({role='admin'}={}) {
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const names=['Frank','Eva','Rosa','Lucía','Emma','Juan','Andrea'];
 const sizes=[25,30,40,12,16,10,20];
 const groups=names.map((nombre,i)=>{
  const total=sizes[i]*15,abonado=i===2?total:0;
  return {id:uid(100+i),token:uid(200+i),nombre,total,abonado,pendiente:total-abonado,
   evento:{id:uid(300+i),nombre:'Evento '+nombre,fecha:'2099-12-12T18:00:00Z',activo:true},
   entradas:Array.from({length:sizes[i]},(_,j)=>({id:uid(1000+i*100+j),codigo:uid(3000+i*100+j),invitacion:uid(5000+i*100+j),cliente:nombre+' · '+String(j+1).padStart(3,'0'),precio:15,pagada:abonado===total,consumiciones:2,tipo_consumo:'bebidas',ropero:false,envio:'pendiente',utilizada:i===1?j<8:i===2,anulada:false}))};
 });
 const state=window.__fixture={role,groups,clipboard:'',payments:[],created:[],releases:[],apiCalls:[],cameraStops:0,
  ropa:[1,2,17,21,24,52,101,200].map(percha=>({percha,codigo:uid(9000+percha),tipo:'Abrigo',creada:'2099-12-12T18:30:00Z',entregada:false}))};
 const clone=x=>JSON.parse(JSON.stringify(x));
 const ticket=code=>groups.flatMap(g=>g.entradas.map(t=>({g,t}))).find(x=>x.t.codigo===code||x.t.invitacion===code);
 const doorList=()=>groups.filter(g=>!g.cancelada).map(g=>({id:g.id,evento_id:g.evento.id,reserva:g.nombre,evento:g.evento.nombre,fecha:g.evento.fecha,total:g.entradas.filter(t=>!t.anulada).length,accesos:g.entradas.filter(t=>t.utilizada&&!t.anulada).length,pendiente:g.pendiente}));
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{state.clipboard=text;}},configurable:true});
 navigator.share=async data=>{state.share=data;};
 window.qrcode=()=>({addData(){},make(){},getModuleCount(){return 21},isDark(i,j){return (i+j)%3===0;}});
 window.Html5Qrcode=class {
  constructor(id){this.id=id;}
  async start(c,o,fn){window.__scan=fn;const host=document.getElementById(this.id);host.innerHTML='<div style="height:220px;max-width:100%;display:grid;place-items:center;background:#171c30;border:1px solid #6c44aa;border-radius:8px;color:#b8a7d8">Cámara de prueba</div>';}
  async stop(){state.cameraStops++;}
  clear(){document.getElementById(this.id)?.replaceChildren();}
 };
 if(navigator.serviceWorker)navigator.serviceWorker.register=async()=>({});
 const originalURL=URL.createObjectURL.bind(URL);
 URL.createObjectURL=blob=>{state.lastBlob=blob;return originalURL(blob);};
 window.supabase={createClient:()=>({
  auth:{getSession:async()=>({data:{session:{}}}),onAuthStateChange(){},getUser:async()=>({data:{user:{email:'fixture@example.test'}}}),signInWithPassword:async()=>({data:{},error:null}),signOut:async()=>({}),resetPasswordForEmail:async()=>({}),updateUser:async()=>({})},
  rpc:async(name,p={})=>{
   state.apiCalls.push({name,params:clone(p)});
   let data=null,error=null;
   if(name==='mgk_rol')data=role;
   else if(name==='mgk_eventos_puerta')data=groups.map(g=>g.evento);
   else if(name==='mgk_v15_aforo')data={aforo:100,emitidas:25,accesos:0};
   else if(name==='mgk_puerta_reservas')data=doorList();
   else if(name==='mgk_validar_auto'){
    const found=ticket(p.p_codigo);
    if(!found)data={estado:'NO_EXISTE'};
    else {
     const {g,t}=found;
     const estado=t.anulada?'ANULADA':t.utilizada?'DUPLICADA':'VALIDA';
     if(estado==='VALIDA')t.utilizada=true;
     const accesos=g.entradas.filter(t=>t.utilizada&&!t.anulada).length;
     data={estado,cliente:t.cliente,evento:g.evento.nombre,reserva:g.nombre,evento_id:g.evento.id,pendiente:g.pendiente,total_reserva:g.entradas.length,accesos_reserva:accesos,faltan_reserva:g.entradas.length-accesos};
    }
   }else if(name==='mgk_v15_admin'){
    const d=p.p_datos||{};
    if(p.p_accion==='listar_todas'||p.p_accion==='listar')data=groups.filter(g=>!g.cancelada);
    else if(p.p_accion==='pagar'){
     const g=groups.find(g=>g.id===d.grupo);
     state.payments.push(d);g.abonado+=d.importe;g.pendiente=g.total-g.abonado;g.entradas.forEach(t=>{t.pagada=g.pendiente===0;});data=g;
    }else if(p.p_accion==='crear_fecha'){
     state.created.push(d);
     const g={id:uid(800),token:uid(801),nombre:d.nombre,total:d.copas*d.precio_copas+d.bebidas*d.precio_bebidas,abonado:d.anticipo,evento:{id:uid(802),nombre:d.nombre,fecha:d.fecha+'T18:00:00Z',activo:true},entradas:[]};g.pendiente=g.total-g.abonado;
     for(let i=0;i<d.copas+d.bebidas;i++)g.entradas.push({id:uid(20000+i),codigo:uid(21000+i),invitacion:uid(22000+i),cliente:d.nombre+' · '+String(i+1).padStart(3,'0'),precio:i<d.copas?d.precio_copas:d.precio_bebidas,consumiciones:i<d.copas?d.num_copas:d.num_bebidas,tipo_consumo:i<d.copas?'copas':'bebidas',pagada:g.pendiente===0,utilizada:false,anulada:false,envio:'pendiente',ropero:false});
     groups.push(g);data=g;
    }else if(p.p_accion==='cancelar'){const g=groups.find(g=>g.id===d.grupo);g.cancelada=true;g.entradas.forEach(t=>{t.anulada=true;});data={cancelada:true};}
   }else if(name==='mgk_v15_reparto'){
    const g=groups.find(g=>g.token===p.p_token),d=p.p_datos||{};
    if(p.p_accion==='repartir_una_vez'){
     const t=g.entradas.find(t=>t.id===d.entrada);
     if(t.envio==='confirmado')error={message:'Esta entrada ya está repartida y bloqueada'};
     else {t.envio='confirmado';data={invitacion:t.invitacion,cliente:t.cliente,bloqueada:true};}
    }else data={nombre:g.nombre,evento:g.evento,entradas:g.entradas.map(({invitacion,codigo,...t})=>t)};
   }else if(name==='mgk_v15_ticket'){
    const found=ticket(p.p_token);if(found)data={...found.t,evento:found.g.evento};
   }else if(name==='mgk_ropero_operar'){
    const d=p.p_datos||{};
    if(p.p_accion==='listar')data=state.ropa.filter(t=>!t.entregada);
    else if(p.p_accion==='guardar'){
     if(state.ropa.some(t=>t.percha===d.percha&&!t.entregada))error={message:'Percha ocupada'};
     else {data={percha:d.percha,tipo:d.tipo,codigo:uid(12000+d.percha),creada:'2099-12-12T19:00:00Z',entregada:false};state.ropa.push(data);}
    }else if(p.p_accion==='consultar')data=state.ropa.find(t=>t.codigo===d.codigo)||null;
    else if(p.p_accion==='entregar'){data=state.ropa.find(t=>t.codigo===d.codigo);if(data?.entregada)error={message:'La prenda ya fue entregada'};else if(data)data.entregada=true;}
    else if(p.p_accion==='liberar'){state.releases.push(d);for(const x of d.perchas){const t=state.ropa.find(t=>t.percha===x.percha&&t.creada===x.creada);if(t)t.entregada=true;}data={};}
   }else if(name==='mgk_ropero_resguardo')data=state.ropa.find(t=>t.codigo===p.p_codigo)||null;
   else if(name==='mgk_ropero_vaciar')data={total:state.ropa.length,ocupadas:state.ropa.filter(t=>!t.entregada).length,prev:'fixture'};
   return {data:clone(data),error};
  },
  from(){throw Error('The compact UI browser fixture does not allow database table writes.');}
 })};
}
module.exports={installFixtures};
