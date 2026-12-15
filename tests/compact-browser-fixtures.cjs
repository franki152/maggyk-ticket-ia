// Isolated browser fixtures. No request in this harness reaches the real database.
function installFixtures({role='admin',signedIn=true,venueName='MAGGYK',venueTheme='noche'}={}) {
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const venues=JSON.parse(sessionStorage.getItem('fixture_venues')||'null')||[{id:uid(70000),nombre:venueName,tema:venueTheme},{id:uid(70001),nombre:'Local de prueba B',tema:'noche'}];
 const authSaved=JSON.parse(sessionStorage.getItem('fixture_auth')||'null');
 const names=['Frank','Eva','Rosa','Lucía','Emma','Juan','Andrea'];
 const sizes=[25,30,40,12,16,10,20];
 const groups=names.map((nombre,i)=>{
  const total=sizes[i]*15,abonado=i===2?total:0;
  return {id:uid(100+i),token:uid(200+i),local_id:venues[0].id,nombre,total,abonado,pendiente:total-abonado,
   evento:{id:uid(300+i),nombre:'Evento '+nombre,fecha:'2099-12-12T18:00:00Z',activo:true,local_nombre:venues[0].nombre,local_tema:venues[0].tema},
   entradas:Array.from({length:sizes[i]},(_,j)=>({id:uid(1000+i*100+j),codigo:uid(3000+i*100+j),invitacion:uid(5000+i*100+j),cliente:nombre+' · '+String(j+1).padStart(3,'0'),responsable:i===0&&j===0,precio:15,pagada:abonado===total,consumiciones:2,tipo_consumo:'bebidas',ropero:false,envio:'pendiente',utilizada:i===1?j<8:i===2,anulada:false}))};
 });
 const state=window.__fixture={role:authSaved?.role||role,signedIn:authSaved?.signedIn??signedIn,confirmed:authSaved?.confirmed??true,userId:authSaved?.userId||uid(74000),email:authSaved?.email||'fixture@example.test',owned:authSaved?.owned||venues.map(v=>v.id),businessCode:'MGK-6A2F-91C0-84DB-A173',groups,venues,activeLocal:sessionStorage.getItem('fixture_local')||venues[0].id,clipboard:'',payments:[],created:[],releases:[],apiCalls:[],cameraStops:0,failReservations:sessionStorage.getItem('fixture_fail_reservations')==='1',
  ropa:[1,2,17,21,24,52,101,200].map(percha=>({percha,local_id:venues[0].id,local_nombre:venues[0].nombre,local_tema:venues[0].tema,codigo:uid(9000+percha),tipo:'Abrigo',creada:'2099-12-12T18:30:00Z',entregada:false}))};
 const clone=x=>JSON.parse(JSON.stringify(x));
 const persist=()=>{sessionStorage.setItem('fixture_local',state.activeLocal);sessionStorage.setItem('fixture_venues',JSON.stringify(venues));sessionStorage.setItem('fixture_auth',JSON.stringify({role:state.role,signedIn:state.signedIn,confirmed:state.confirmed,userId:state.userId,email:state.email,owned:state.owned}));sessionStorage.setItem('fixture_fail_reservations',state.failReservations?'1':'0');};
 const user=()=>({id:state.userId,email:state.email,email_confirmed_at:state.confirmed?'2099-12-01T00:00:00Z':null});
 const session=()=>state.signedIn?{user:user(),access_token:'fixture-access',refresh_token:'fixture-refresh'}:null;
 const authListeners=[];
 state.persist=persist;state.emitAuth=event=>{for(const listener of authListeners)listener(event,session());};
 const negocio=()=>({registrado:state.role==='admin',puede_registrar:state.role==='ninguno'&&state.confirmed,requiere_confirmacion:!state.confirmed,actual:state.role==='admin'?venues.find(v=>v.id===state.activeLocal):null,codigo_acceso:state.role==='admin'?state.businessCode:null});
 const ticket=code=>groups.flatMap(g=>g.entradas.map(t=>({g,t}))).find(x=>x.t.codigo===code||x.t.invitacion===code);
 const localGroups=()=>groups.filter(g=>g.local_id===state.activeLocal);
 const doorList=()=>localGroups().filter(g=>!g.cancelada).map(g=>({id:g.id,evento_id:g.evento.id,reserva:g.nombre,evento:g.evento.nombre,fecha:g.evento.fecha,total:g.entradas.filter(t=>!t.anulada).length,accesos:g.entradas.filter(t=>t.utilizada&&!t.anulada).length,pendiente:g.pendiente}));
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
  auth:{getSession:async()=>({data:{session:session()}}),onAuthStateChange(fn){authListeners.push(fn);return {data:{subscription:{unsubscribe(){const index=authListeners.indexOf(fn);if(index>=0)authListeners.splice(index,1);}}}};},getUser:async()=>({data:{user:state.signedIn?user():null}}),
   signUp:async({email,password,options})=>{state.signup={email,options};state.email=email;state.confirmed=false;state.signedIn=false;persist();return {data:{user:user(),session:null},error:null};},
   signInWithPassword:async({email,password})=>{if(!state.confirmed)return {data:{session:null},error:{message:'Email not confirmed'}};state.signedIn=true;state.email=email;persist();return {data:{session:session()},error:null};},
   setSession:async()=>{state.signedIn=true;persist();return {data:{session:session()},error:null};},
   verifyOtp:async({email,token,type})=>{state.verifiedOtp={email,token,type};if(token!=='123456')return {data:{session:null},error:{message:'expired'}};state.confirmed=true;state.signedIn=true;persist();return {data:{session:session()},error:null};},
   resend:async data=>{state.resend=data;return {data:{},error:null};},
   signOut:async()=>{state.signedIn=false;persist();state.emitAuth('SIGNED_OUT');return {};},resetPasswordForEmail:async()=>({}),updateUser:async()=>({})},
  functions:{invoke:async(name,{body})=>name==='mgk-acceso-negocio'&&body.codigo===state.businessCode?{data:{session:{access_token:'fixture-access',refresh_token:'fixture-refresh'}},error:null}:{data:null,error:{message:'No autorizado'}}},
  rpc:async(name,p={})=>{
   state.apiCalls.push({name,params:clone(p)});
   let data=null,error=null;
   if(name==='mgk_rol')data=state.role;
   else if(name==='mgk_negocio'){
    const action=p.p_accion||'ver',d=p.p_datos||{};
    if(!state.signedIn||state.role==='portero')error={message:'Sin permiso'};
    else if(action==='ver')data=negocio();
    else if(action==='crear'){
     if(!state.confirmed)error={message:'Confirma tu correo'};
     else {if(state.role!=='admin'){const v={id:uid(70000+venues.length),nombre:d.nombre,tema:d.tema};venues.push(v);state.activeLocal=v.id;state.owned=[v.id];state.role='admin';persist();}data=negocio();}
    }else if(action==='actualizar'&&state.role==='admin'){
     const v=venues.find(v=>v.id===state.activeLocal);Object.assign(v,{nombre:d.nombre,tema:d.tema});persist();data=negocio();
    }else error={message:'Sin permiso'};
   }
   else if(name==='mgk_clave_puesto')data={configurada:true,valida:p.p_clave==='clave-privada'};
   else if(name==='mgk_locales'){
    const action=p.p_accion||'listar',d=p.p_datos||{};
    if(state.role!=='admin'&&action!=='listar')error={message:'Solo el jefe puede cambiar de local'};
    else {
     if(action==='seleccionar'){if(!venues.some(v=>v.id===d.local)||!state.owned.includes(d.local))error={message:'Local no autorizado'};else state.activeLocal=d.local;}
     if(action==='crear'){const v={id:uid(70000+venues.length),nombre:d.nombre,tema:'noche'};venues.push(v);state.activeLocal=v.id;state.owned.push(v.id);}
     persist();
     data={actual:venues.find(v=>v.id===state.activeLocal),locales:state.role==='admin'?venues.filter(v=>state.owned.includes(v.id)):venues.filter(v=>v.id===state.activeLocal),puede_crear:state.role==='admin'};
    }
   }
   else if(name==='mgk_eventos_puerta')data=localGroups().map(g=>g.evento);
   else if(name==='mgk_v15_aforo')data={aforo:100,emitidas:25,accesos:0};
   else if(name==='mgk_puerta_reservas')data=doorList();
   else if(name==='mgk_validar_auto'){
    const found=ticket(p.p_codigo);
    if(!found||found.g.local_id!==state.activeLocal)data={estado:'NO_EXISTE'};
    else {
     const {g,t}=found;
     const estado=t.anulada?'ANULADA':t.utilizada?'DUPLICADA':'VALIDA';
     if(estado==='VALIDA')t.utilizada=true;
     const accesos=g.entradas.filter(t=>t.utilizada&&!t.anulada).length;
     data={estado,cliente:t.cliente,responsable:t.responsable,evento:g.evento.nombre,reserva:g.nombre,evento_id:g.evento.id,pendiente:g.pendiente,total_reserva:g.entradas.length,accesos_reserva:accesos,faltan_reserva:g.entradas.length-accesos};
     data.restantes=Math.max(0,t.consumiciones-(t.consumiciones_utilizadas||0));
     data.numero_paquete=t.numero_paquete||g.entradas.indexOf(t)+1;
     if(estado==='VALIDA')Object.assign(data,{tipo_consumo:t.tipo_consumo,pago_confirmado:g.pendiente===0});
    }
   }else if(name==='mgk_reserva_cobrar'){
    const d=p.p_datos||{},g=groups.find(g=>g.id===d.grupo&&g.local_id===state.activeLocal);
    state.paymentCalls??=[];state.paymentResults??={};state.paymentCalls.push({action:p.p_accion,data:clone(d)});
    const previous=state.paymentResults[d.solicitud];
    if(state.role!=='admin'||!g)error={message:'Sin permiso para esta reserva'};
    else if(previous&&JSON.stringify(previous.data)!==JSON.stringify(d))error={message:'Solicitud de cobro incompatible'};
    else{
     let result=previous;
     if(!result&&p.p_accion==='registrar'){
      const changed=g.total!==d.total_esperado||g.abonado!==d.abonado_esperado||g.cancelada||d.importe>g.pendiente;
      result={data:clone(d),estado:changed?'revisar':'registrado'};state.paymentResults[d.solicitud]=result;
      if(!changed){state.payments.push(clone(d));g.abonado+=d.importe;g.pendiente=g.total-g.abonado;g.entradas.forEach(t=>{t.pagada=g.pendiente===0;});}
     }
     data={estado:result?.estado||'sin_confirmar',grupo:d.grupo,solicitud:d.solicitud,importe:d.importe,metodo:d.metodo,disponible:!g.cancelada,reserva:g,motivo:result?.estado==='revisar'?'El saldo cambió. Revisa lo recibido antes de confirmar un nuevo cobro.':''};
     if(state.failPaymentAfterCommit&&p.p_accion==='registrar'){state.failPaymentAfterCommit=false;error={message:'Respuesta interrumpida'};data=null;}
    }
   }else if(name==='mgk_v15_admin'){
    const d=p.p_datos||{};
    if(p.p_accion==='listar_todas'||p.p_accion==='listar'){if(state.failReservations)error={message:'Conexión de prueba interrumpida'};else data=localGroups().filter(g=>!g.cancelada);}
    else if(p.p_accion==='pagar'){
     const g=groups.find(g=>g.id===d.grupo);
     state.payments.push(d);g.abonado+=d.importe;g.pendiente=g.total-g.abonado;g.entradas.forEach(t=>{t.pagada=g.pendiente===0;});data=g;
    }else if(p.p_accion==='crear_fecha'){
     state.created.push(d);
     const g={id:uid(800),token:uid(801),local_id:state.activeLocal,nombre:d.nombre,total:d.copas*d.precio_copas+d.bebidas*d.precio_bebidas,abonado:d.anticipo,evento:{id:uid(802),nombre:d.nombre,fecha:d.fecha+'T18:00:00Z',activo:true,local_nombre:venues.find(v=>v.id===state.activeLocal)?.nombre},entradas:[]};g.pendiente=g.total-g.abonado;
     const ownerIndex=d.responsable_tipo==='bebidas'?d.copas:0;
     for(let i=0;i<d.copas+d.bebidas;i++)g.entradas.push({id:uid(20000+i),codigo:uid(21000+i),invitacion:uid(22000+i),cliente:d.nombre+' · '+String(i+1).padStart(3,'0'),responsable:i===ownerIndex,precio:i<d.copas?d.precio_copas:d.precio_bebidas,consumiciones:i<d.copas?d.num_copas:d.num_bebidas,tipo_consumo:i<d.copas?'copas':'bebidas',pagada:g.pendiente===0,utilizada:false,anulada:false,envio:'pendiente',ropero:false});
     groups.push(g);data=g;
    }else if(p.p_accion==='cancelar'){const g=groups.find(g=>g.id===d.grupo);g.cancelada=true;g.entradas.forEach(t=>{t.anulada=true;});data={cancelada:true};}
   }else if(name==='mgk_v15_reparto'){
    const g=groups.find(g=>g.token===p.p_token),d=p.p_datos||{};
    if(p.p_accion==='mi_entrada'){
     const t=g.entradas.find(t=>t.responsable&&!t.anulada);
     if(t)data={invitacion:t.invitacion,utilizada:t.utilizada};
    }else if(['preparar_envio','confirmar_envio'].includes(p.p_accion)){
     const t=g.entradas.find(t=>t.id===d.entrada);
     if(t.responsable||t.utilizada||t.anulada)error={message:'Entrada no modificable'};
     else if(d.revision!==t.envio_revision)error={message:'El estado cambió. Actualiza.'};
     else if(p.p_accion==='preparar_envio'){
      if(t.envio==='confirmado')error={message:'El jefe debe reactivar esta entrada'};
      else {t.envio='preparado';t.envio_estado='preparada';t.preparacion=crypto.randomUUID();t.envio_revision=crypto.randomUUID();data={invitacion:t.invitacion,cliente:t.cliente,estado:'preparada',preparacion:t.preparacion,revision:t.envio_revision,bloqueada:false};}
     }else if(t.envio!=='preparado'||t.preparacion!==d.preparacion)error={message:'Preparación inválida'};
     else{t.envio='confirmado';t.envio_estado='confirmada';t.envio_confirmacion='manual_publico';t.envio_revision=crypto.randomUUID();data={estado:'confirmada',revision:t.envio_revision,bloqueada:true};}
    }else{for(const t of g.entradas){t.envio_revision??=crypto.randomUUID();if(t.envio==='pendiente'){t.envio_estado='disponible';t.envio_confirmacion=null;}}data={nombre:g.nombre,evento:g.evento,entradas:g.entradas.map(({invitacion,codigo,precio,pagada,...t})=>t)};}
   }else if(name==='mgk_v15_ticket'){
    const found=ticket(p.p_token);if(found){const {precio,pagada,...t}=found.t;data={...t,evento:found.g.evento};}
   }else if(name==='mgk_ropero_operar'){
    const d=p.p_datos||{};
    if(p.p_accion==='listar')data=state.ropa.filter(t=>!t.entregada&&t.local_id===state.activeLocal);
    else if(p.p_accion==='guardar'){
     if(state.ropa.some(t=>t.percha===d.percha&&!t.entregada&&t.local_id===state.activeLocal))error={message:'Percha ocupada'};
     else {data={percha:d.percha,tipo:d.tipo,local_id:state.activeLocal,local_nombre:venues.find(v=>v.id===state.activeLocal)?.nombre,codigo:uid(12000+d.percha),creada:'2099-12-12T19:00:00Z',entregada:false};state.ropa.push(data);}
    }else if(p.p_accion==='consultar')data=state.ropa.find(t=>t.codigo===d.codigo&&t.local_id===state.activeLocal)||null;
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
