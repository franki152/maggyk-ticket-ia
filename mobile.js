/* MAGGYK · instalación móvil y ropero compartido. */
'use strict';
const empresaMGK='34627136132';
const parametrosMGK=new URLSearchParams(location.search);
const claveEquipoMGK='maggyk_perfil_equipo_v1';
const configurarMGK=!location.hash&&parametrosMGK.get('configurar');
const configurarValidoMGK=configurarMGK==='jefe'||configurarMGK==='personal';
let perfilEquipoMGK=null;
try{
 if(configurarValidoMGK)localStorage.setItem(claveEquipoMGK,configurarMGK);
 perfilEquipoMGK=localStorage.getItem(claveEquipoMGK);
}catch{}
const modoPersonal=(configurarValidoMGK?configurarMGK:perfilEquipoMGK)==='personal'||
 (!configurarValidoMGK&&perfilEquipoMGK!=='jefe'&&parametrosMGK.get('personal')==='1');
const puestoMGK=modoPersonal&&!location.hash&&['puerta','ropero'].includes(parametrosMGK.get('puesto'))?parametrosMGK.get('puesto'):null;
if(puestoMGK){
 const nombre=puestoMGK==='ropero'?'ROPERO':'PUERTA';
 document.getElementById('tituloAcceso').textContent='Configuración privada · '+nombre;
 document.getElementById('versionMGK').textContent=nombre+' · V16.5';
 document.getElementById('salir').textContent='Configuración del responsable';
}
const instaladaMGK=(typeof window.matchMedia==='function'&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
const esResguardo=location.hash.startsWith('#resguardo=');
const urlApp=location.origin+location.pathname;
const ropRPC=(accion,datos={})=>rpc('mgk_ropero_operar',{p_accion:accion,p_datos:datos});
const ropEstado=t=>{el('ropEstado').textContent=t;};
function codigoRopero(raw){
 const s=String(raw).trim();
 if(uuidV15(s))return s.toLowerCase();
 try{const u=new URL(s);if(u.origin===location.origin&&u.pathname===location.pathname&&u.hash.startsWith('#resguardo=')){const t=u.hash.slice(11);if(uuidV15(t))return t.toLowerCase();}}catch{}
 throw Error('Este QR no es un resguardo MAGGYK válido.');
}
function urlResguardo(c){return urlApp+'#resguardo='+c;}
function pintarRopero(c,token){
 const q=qrcode(0,'M');q.addData(urlResguardo(token));q.make();
 const n=q.getModuleCount(),z=8,w=(n+8)*z; c.width=c.height=w;
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,w);g.fillStyle='#111';
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))g.fillRect((j+4)*z,(i+4)*z,z,z);
}
let realRopero=null,camReal=null,camRealVersion=0,ropSeq=0;
async function pararRopero(){
 camRealVersion++;const l=camReal;camReal=null;el('ropStop').hidden=true;
 if(l){try{await l.stop();}catch{}try{l.clear();}catch{}}
}
async function camaraRopero(id,fn){
 await pararRopero();await detener();const version=++camRealVersion;
 try{
  const l=new Html5Qrcode(id);camReal=l;
  await l.start({facingMode:'environment'},{fps:8,qrbox:220},async c=>{
   if(version!==camRealVersion)return;
   await pararRopero();try{fn(c);}catch(e){ropEstado(e.message);}
  },()=>{});
  if(version===camRealVersion)el('ropStop').hidden=false;else{try{await l.stop();}catch{}}
 }catch(e){camReal=null;ropEstado('No se pudo abrir la cámara. Escribe el código manualmente.');}
}
async function listaRoperoReal(){
 const n=++ropSeq;
 try{const a=await ropRPC('listar');if(n!==ropSeq)return;const d=el('ropOcupadas');d.replaceChildren(nodoV15('p',a.length+' ocupadas · '+Math.max(0,200-a.length)+' libres de 200'));for(const t of a)d.append(nodoV15('p',String(t.percha).padStart(3,'0')+' · '+t.tipo));}
 catch(e){if(n===ropSeq)el('ropOcupadas').textContent='No se pudo consultar el ropero. No asignes perchas sin conexión.';}
}
function cerrarVistaRopero(){el('roperoReal').hidden=true;pararRopero();realRopero=null;el('ropResguardo').hidden=true;}
const modoAntesRopero=modo;
const esPersonalMGK=()=>modoPersonal||rolActual==='portero';
const compartirEquipoMGK=el('compartirEquipoMGK');
const enlaceEquipoMGK=el('enlaceEquipoMGK');
const prepararEquipoMGK=el('prepararEquipoMGK');
const urlEquipoMGK=new URL('?configurar=personal',location.origin+location.pathname).href;
enlaceEquipoMGK.value=urlEquipoMGK;
compartirEquipoMGK.onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden)return;
 if(typeof navigator.share==='function'){
  try{await navigator.share({title:'MAGGYK · Instalar para empleados',url:urlEquipoMGK});return;}
  catch(e){if(e.name==='AbortError')return;}
 }
 enlaceEquipoMGK.hidden=false;enlaceEquipoMGK.focus();enlaceEquipoMGK.select();
};
modo=function(p){
 cerrarVistaRopero();const personal=esPersonalMGK();
 modoAntesRopero(personal?true:p);
 if(puestoMGK==='ropero'){el('modoRopero').onclick();el('modoPuerta').hidden=true;}
 if(puestoMGK==='puerta')el('modoRopero').hidden=true;
 prepararEquipoMGK.hidden=rolActual!=='admin'||personal;
 if(puestoMGK==='ropero')el('modoPuerta').onclick=()=>{};
 if(personal){el('modoEmitir').hidden=true;el('demoAcceso').hidden=true;el('estado').textContent='Personal MAGGYK · '+(puestoMGK||'puerta y ropero')+' · 627 136 132';}
};
const demoRoperoAntes=el('modoRopero').onclick;
el('roperoIA').onclick=()=>{cerrarVistaRopero();demoRoperoAntes();};
el('modoRopero').onclick=()=>{
 if(puestoMGK==='puerta')return;
 modoAntesRopero(true);detener();el('puerta').hidden=true;el('roperoDemo').hidden=true;el('roperoReal').hidden=false;el('emision').hidden=true;el('admin').hidden=true;
 el('modoPuerta').setAttribute('aria-pressed','false');el('modoEmitir').setAttribute('aria-pressed','false');el('modoRopero').setAttribute('aria-pressed','true');
 if(esPersonalMGK())el('modoEmitir').hidden=true;
 el('ropVaciarAdmin').hidden=rolActual!=='admin'||esPersonalMGK();
 listaRoperoReal();
};
el('ropGuardar').addEventListener('submit',async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');if(b.disabled)return;b.disabled=true;
 try{
  const d=new FormData(f),percha=Number(d.get('percha')),tipo=d.get('tipo');if(!Number.isInteger(percha)||percha<1||percha>200)throw Error('Número de percha inválido');
  const k='mgk_rop_'+percha+'_'+tipo;
  const t=await ropRPC('guardar',{percha,tipo,solicitud:claveV15(k)});borrarClaveV15(k);
  if(t.entregada)throw Error('La prenda ya se entregó.');
  realRopero=t;pintarRopero(el('ropQR'),t.codigo);el('ropDetalle').textContent='Percha '+String(t.percha).padStart(3,'0')+' · '+t.tipo;el('ropEnlace').href=urlResguardo(t.codigo);el('ropResguardo').hidden=false;
  f.reset();el('ropTel').value='';ropEstado('Prenda registrada en todos los móviles.');await listaRoperoReal();
 }catch(e){ropEstado(e.message||'No se registró. Comprueba conexión y vuelve a intentarlo.');}finally{b.disabled=false;}
});
el('ropRecoger').addEventListener('submit',async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');if(b.disabled)return;b.disabled=true;
 try{
  const codigo=codigoRopero(new FormData(f).get('codigo')),t=await ropRPC('consultar',{codigo});
  if(t.entregada)throw Error('Esta prenda ya fue entregada. No entregar de nuevo.');
  if(!confirm('¿Confirmas entregar '+t.tipo+' de la percha '+String(t.percha).padStart(3,'0')+'?'))return;
  await ropRPC('entregar',{codigo});ropEstado('ENTREGADA · Percha '+t.percha+' liberada.');f.reset();if(realRopero?.codigo===codigo){realRopero=null;el('ropResguardo').hidden=true;}await listaRoperoReal();
 }catch(e){ropEstado(e.message||'No se pudo confirmar la entrega. No entregues sin confirmación.');}finally{b.disabled=false;}
});
el('ropScanPercha').onclick=()=>camaraRopero('ropCamPercha',c=>{
 const m=/^MAGGYK-PERCHA-(\d{3})$/.exec(c);if(!m||Number(m[1])<1||Number(m[1])>200)throw Error('Etiqueta de percha inválida');
 el('ropGuardar').elements.percha.value=Number(m[1]);ropEstado('Percha '+m[1]+' seleccionada.');
});
el('ropScan').onclick=()=>camaraRopero('ropCam',c=>{el('ropRecoger').elements.codigo.value=codigoRopero(c);ropEstado('QR leído. Pulsa Consultar y entregar.');});
el('ropVaciarBoton').onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden||el('roperoReal').hidden)return;
 const b=el('ropVaciarBoton'),st=el('ropVaciarEstado');if(b.disabled)return;b.disabled=true;
 try{
  const a=await rpc('mgk_ropero_vaciar',{p_prev:null,p_confirmacion:null});
  if(!a.total){st.textContent='El ropero ya está vacío.';return;}
  if(prompt('Vas a vaciar '+a.total+' registros de ropero; '+a.ocupadas+' prendas figuran como pendientes. Sus resguardos dejarán de funcionar en todos los móviles. Solo continúa si son pruebas. Escribe VACIAR.')!=='VACIAR'){st.textContent='Cancelado. No se ha tocado el ropero.';return;}
  const t=await rpc('mgk_ropero_vaciar',{p_prev:a.prev,p_confirmacion:'VACIAR'});
  realRopero=null;el('ropResguardo').hidden=true;el('ropRecoger').reset();el('ropGuardar').reset();await listaRoperoReal();
  st.textContent='Ropero vaciado: '+t.archivadas+' registros archivados.';
 }catch(e){st.textContent=e.message||'No se pudo vaciar. Actualiza la lista y vuelve a comprobarla.';}finally{b.disabled=false;}
};
el('ropStop').onclick=pararRopero;
el('ropActualizar').onclick=listaRoperoReal;
el('ropWA').onclick=()=>{
 try{if(!realRopero)throw Error('Primero registra la prenda.');
 const tel=telefonoWhatsApp(el('ropTel').value);
 window.open('https://wa.me/'+tel+'?text='+encodeURIComponent('MAGGYK · Resguardo de ropero · Percha '+String(realRopero.percha).padStart(3,'0')+'\n'+urlResguardo(realRopero.codigo)+'\nContacto empresa: +34 627 136 132'),'_blank','noopener,noreferrer');
  ropEstado('WhatsApp preparado. Revisa el número y pulsa Enviar en WhatsApp.');
 }catch(e){ropEstado(e.message);}
};
el('salir').addEventListener('click',cerrarVistaRopero);
async function verResguardoReal(){
 const panel=publicPanelV15('Resguardo digital MAGGYK'),s=nodoV15('p','Consultando resguardo…');panel.append(s);
 try{
  const token=codigoRopero(location.href);
  cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const t=await rpc('mgk_ropero_resguardo',{p_codigo:token});if(!t)throw Error('Resguardo no disponible.');
  s.remove();
  const tarjeta=nodoV15('section','','ropTarjetaCliente'),marca=nodoV15('h3','MAGGYK'),
   subtitulo=nodoV15('p','ROPERO DIGITAL','ropTarjetaSubtitulo'),
   percha=nodoV15('p',String(t.percha).padStart(3,'0'),'ropTarjetaNumero'),
   estado=nodoV15('p',t.entregada?'PRENDA YA ENTREGADA':'PRENDA GUARDADA','ropTarjetaEstado');
  percha.setAttribute('aria-label','Percha '+percha.textContent);
  tarjeta.append(marca,subtitulo,percha,estado);
  if(!t.entregada){
   const c=document.createElement('canvas');c.setAttribute('role','img');c.setAttribute('aria-label','QR del resguardo de ropero');pintarRopero(c,token);
   const codigo=nodoV15('details','');codigo.append(nodoV15('summary','Ver código para recogida'),nodoV15('code',token));
   tarjeta.append(c,nodoV15('p',t.tipo+' · Presenta al recoger'),codigo);
  }else tarjeta.append(nodoV15('p',t.tipo));
  panel.append(tarjeta);
  const a=nodoV15('a','WhatsApp MAGGYK · 627 136 132');a.href='https://wa.me/'+empresaMGK;panel.append(a);
 }catch(e){if(!s.isConnected)panel.append(s);s.textContent=e.message||'No se pudo conectar. Inténtalo de nuevo.';}
}
if(esResguardo)verResguardoReal();
if(modoPersonal&&!location.hash){
 el('modoEmitir').hidden=true;el('demoAcceso').hidden=true;el('instalacionMovil').hidden=instaladaMGK||!!puestoMGK;
 el('ayudaInstalar').textContent='Este móvil queda configurado para empleados. Instala desde Chrome (⋮ → Instalar aplicación) y entra con una cuenta de personal. Solo necesitas Wi-Fi.';
 window.addEventListener('appinstalled',()=>{el('instalacionMovil').hidden=true;});
 let promptInstalar=null;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstalar=e;});
 el('instalarMovil').onclick=async()=>{if(promptInstalar){await promptInstalar.prompt();promptInstalar=null;}else el('ayudaInstalar').textContent='Abre esta página en Chrome (Android) o Safari (iPhone). Menú ⋮ → Instalar aplicación, o Compartir → Añadir a pantalla de inicio.';};
}
if('serviceWorker' in navigator&&!location.hash)navigator.serviceWorker.register('sw.js').catch(()=>{});


// Refresh shared read-only counters, never repeat a write after a network failure.
let refrescoMGK=false;
async function actualizarCompartidoMGK(){
 if(refrescoMGK||document.hidden||menu.hidden||!['admin','portero'].includes(rolActual))return;
 refrescoMGK=true;
 try{
  if(!el('roperoReal').hidden)await listaRoperoReal();
  else if(!el('puerta').hidden)await cargarAforoV15();
 }finally{refrescoMGK=false;}
}
setInterval(actualizarCompartidoMGK,7000);
window.addEventListener('online',actualizarCompartidoMGK);
document.addEventListener('visibilitychange',actualizarCompartidoMGK);

// A staff session persists on this device; only the responsible person knows its password.
el('cancelarSalida').onclick=()=>{el('claveSalida').value='';el('estadoSalida').textContent='';el('controlSalida').hidden=true;};
el('formSalida').addEventListener('submit',async e=>{
 e.preventDefault();if(!puestoMGK||menu.hidden)return;
 const campo=el('claveSalida'),estado=el('estadoSalida'),boton=e.currentTarget.querySelector('button');
 if(boton.disabled)return;boton.disabled=true;
 const password=campo.value;campo.value='';
 try{
  const {data,error}=await cliente.auth.getUser();
  if(error||!data?.user?.email)throw Error('No se pudo comprobar la cuenta.');
  const respuesta=await cliente.auth.signInWithPassword({email:data.user.email,password});
  if(respuesta.error)throw Error('Clave incorrecta. La sesión continúa abierta.');
  el('controlSalida').hidden=true;estado.textContent='';await cerrarSesionMGK();
 }catch(e){estado.textContent=e.message||'No se pudo verificar la clave. La sesión sigue abierta.';}
 finally{boton.disabled=false;}
});

function emailPuestoMGK(email){
 const e=email.trim().toLowerCase(),at=e.lastIndexOf('@');
 if(!puestoMGK||at<1||e.slice(at+1)!=='gmail.com'||e.includes('+maggyk-'))return e;
 return e.slice(0,at)+'+maggyk-'+puestoMGK+e.slice(at);
}
el('formAltaPuesto').addEventListener('submit',async e=>{
 e.preventDefault();if(rolActual!=='admin'||esPersonalMGK()||menu.hidden)return;
 const b=e.currentTarget.querySelector('button'),p=el('altaClave'),estado=el('altaEstado');
 if(b.disabled)return;b.disabled=true;
 const password=p.value;p.value='';
 try{
  const {data,error}=await cliente.functions.invoke('mgk-configurar-personal',{body:{puesto:el('altaPuesto').value,password}});
  if(error)throw Error('No se pudo crear el acceso. Comprueba si ya existe.');
  estado.textContent=data.message;
 }catch(e){estado.textContent=e.message;}finally{b.disabled=false;}
});

if(puestoMGK){
 el('activarEquipo').hidden=false;
 el('formLogin').hidden=true;
 el('tituloAcceso').textContent='Activar '+puestoMGK+' · solo una vez';
}
const activarRPC=async body=>{const {data,error}=await cliente.functions.invoke('mgk-activar-equipo',{body});if(error)throw Error('No se pudo completar. Comprueba el código y la conexión.');return data;};
el('activarEquipo').addEventListener('submit',async e=>{
 e.preventDefault();if(!puestoMGK)return;
 const b=e.currentTarget.querySelector('button');if(b.disabled)return;b.disabled=true;
 const campo=el('codigoEquipo'),codigo=campo.value.trim().toLowerCase();campo.value='';
 try{const solicitud=await activarRPC({accion:'solicitar',puesto:puestoMGK,codigo});
 mensaje.textContent='Espera la aprobación del jefe. Comprueba este identificador: '+solicitud.comprobacion;
 let d;for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,2000));d=await activarRPC({accion:'activar',puesto:puestoMGK,solicitud:solicitud.solicitud});if(!d.pendiente)break;}
 if(!d||d.pendiente)throw Error('Tiempo agotado. Pide otro número.');
 const {error}=await cliente.auth.signInWithPassword({email:d.email,password:d.password});
 if(error)throw Error('Activación fallida. Pide otro código.');
 await verificarAdministrador();
 }catch(e){mensaje.textContent=e.message;}finally{b.disabled=false;}
});
el('generarEquipo').onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden)return;
 const b=el('generarEquipo');if(b.disabled)return;b.disabled=true;
 try{const d=await activarRPC({accion:'generar',puesto:el('activarPuesto').value});el('codigoGenerado').value=d.codigo;el('codigoGenerado').hidden=false;el('codigoGenerado').select();el('estadoEquipo').textContent='Introduce el número en el móvil. Caduca en 2 minutos. Después pulsa Ver solicitudes pendientes.';}
 catch(e){el('estadoEquipo').textContent=e.message;}finally{b.disabled=false;}
};
el('revocarEquipo').onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden||!confirm('¿Desactivar todos los móviles de este puesto?'))return;
 try{const d=await activarRPC({accion:'revocar',puesto:el('activarPuesto').value});el('codigoGenerado').hidden=true;el('codigoGenerado').value='';el('estadoEquipo').textContent=d.message;}catch(e){el('estadoEquipo').textContent=e.message;}
};

el('verSolicitudes').onclick=async()=>{
 if(rolActual!=='admin'||esPersonalMGK()||menu.hidden)return;
 const lista=el('solicitudesEquipo'),puesto=el('activarPuesto').value;
 try{const d=await activarRPC({accion:'pendientes',puesto});lista.replaceChildren();
 if(!d.solicitudes.length)lista.textContent='No hay solicitudes pendientes.';
 for(const s of d.solicitudes){const b=document.createElement('button');b.textContent='Autorizar '+puesto+' · '+s.comprobacion;
 b.onclick=async()=>{if(!confirm('¿Coincide '+s.comprobacion+' con el identificador que muestra el móvil?'))return;b.disabled=true;try{const r=await activarRPC({accion:'aprobar',puesto,solicitud:s.comprobacion});el('estadoEquipo').textContent=r.message;b.remove();}catch(e){el('estadoEquipo').textContent=e.message;b.disabled=false;}};lista.append(b);}
 }catch(e){lista.textContent=e.message;}
};
