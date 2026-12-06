/* MAGGYK · instalación móvil y ropero compartido. */
'use strict';
const empresaMGK='34627136132';
const parametrosMGK=new URLSearchParams(location.search);
const modoPersonal=parametrosMGK.get('personal')==='1';
const instaladaMGK=(typeof window.matchMedia==='function'&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
if(!location.hash){const selector=document.createElement('section');selector.className='panel';selector.innerHTML='<h3>Tipo de acceso</h3><button type="button" id="accesoJefeMGK">Acceso para el jefe</button><button type="button" id="accesoPersonalMGK">Acceso para empleados</button><p>El acceso depende de los permisos de tu cuenta.</p>';document.querySelector('header').after(selector);selector.querySelector('#accesoJefeMGK').onclick=()=>location.replace(location.pathname+'?jefe=1');selector.querySelector('#accesoPersonalMGK').onclick=()=>location.replace(location.pathname+'?personal=1');}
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
 try{const a=await ropRPC('listar');if(n!==ropSeq)return;const d=el('ropOcupadas');d.replaceChildren(nodoV15('p',a.length+' perchas ocupadas'));for(const t of a)d.append(nodoV15('p',String(t.percha).padStart(3,'0')+' · '+t.tipo));}
 catch(e){if(n===ropSeq)el('ropOcupadas').textContent='No se pudo consultar el ropero. No asignes perchas sin conexión.';}
}
function cerrarVistaRopero(){el('roperoReal').hidden=true;pararRopero();realRopero=null;el('ropResguardo').hidden=true;}
const modoAntesRopero=modo;
modo=function(p){cerrarVistaRopero();modoAntesRopero(modoPersonal?true:p);if(modoPersonal){el('modoEmitir').hidden=true;el('demoAcceso').hidden=true;el('estado').textContent='Personal MAGGYK · puerta y ropero · 627 136 132';}};
const demoRoperoAntes=el('modoRopero').onclick;
el('roperoIA').onclick=()=>{cerrarVistaRopero();demoRoperoAntes();};
el('modoRopero').onclick=()=>{
 modoAntesRopero(true);detener();el('puerta').hidden=true;el('roperoDemo').hidden=true;el('roperoReal').hidden=false;el('emision').hidden=true;el('admin').hidden=true;
 el('modoPuerta').setAttribute('aria-pressed','false');el('modoEmitir').setAttribute('aria-pressed','false');el('modoRopero').setAttribute('aria-pressed','true');
 if(modoPersonal)el('modoEmitir').hidden=true;
 listaRoperoReal();
};
el('ropGuardar').addEventListener('submit',async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');if(b.disabled)return;b.disabled=true;
 try{
  const d=new FormData(f),percha=Number(d.get('percha')),tipo=d.get('tipo');if(!Number.isInteger(percha)||percha<1||percha>999)throw Error('Número de percha inválido');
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
 const m=/^MAGGYK-PERCHA-(\d{3})$/.exec(c);if(!m||Number(m[1])===0)throw Error('Etiqueta de percha inválida');
 el('ropGuardar').elements.percha.value=Number(m[1]);ropEstado('Percha '+m[1]+' seleccionada.');
});
el('ropScan').onclick=()=>camaraRopero('ropCam',c=>{el('ropRecoger').elements.codigo.value=codigoRopero(c);ropEstado('QR leído. Pulsa Consultar y entregar.');});
el('ropStop').onclick=pararRopero;
el('ropActualizar').onclick=listaRoperoReal;
el('ropWA').onclick=()=>{
 try{if(!realRopero)throw Error('Primero registra la prenda.');
 const tel=telefonoWhatsApp(el('ropTel').value);
 window.open('https://wa.me/'+tel+'?text='+encodeURIComponent('MAGGYK · Resguardo de ropero · Percha '+realRopero.percha+'\n'+urlResguardo(realRopero.codigo)+'\nContacto empresa: +34 627 136 132'),'_blank','noopener,noreferrer');
 }catch(e){ropEstado(e.message);}
};
el('salir').addEventListener('click',cerrarVistaRopero);
async function verResguardoReal(){
 const panel=publicPanelV15('MAGGYK · Resguardo de ropero'),s=nodoV15('p','Consultando resguardo…');panel.append(s);
 try{
  const token=codigoRopero(location.href);
  cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const t=await rpc('mgk_ropero_resguardo',{p_codigo:token});if(!t)throw Error('Resguardo no disponible.');
  s.textContent='Percha '+String(t.percha).padStart(3,'0')+' · '+t.tipo;
  panel.append(nodoV15('h3',t.entregada?'PRENDA YA ENTREGADA':'PRENDA GUARDADA'));
  if(!t.entregada){const c=document.createElement('canvas');c.style.width='100%';c.style.maxWidth='300px';pintarRopero(c,token);panel.append(c,nodoV15('p','Presenta este código al recoger tu prenda. No lo compartas.'));}
  const a=nodoV15('a','WhatsApp MAGGYK · 627 136 132');a.href='https://wa.me/'+empresaMGK;panel.append(a);
 }catch(e){s.textContent=e.message||'No se pudo conectar. Inténtalo de nuevo.';}
}
if(esResguardo)verResguardoReal();
if(modoPersonal&&!esResguardo){
 el('modoEmitir').hidden=true;el('demoAcceso').hidden=true;el('instalacionMovil').hidden=instaladaMGK;
 el('ayudaInstalar').textContent='Android: menú ⋮ → Instalar aplicación. iPhone: Safari → Compartir → Añadir a pantalla de inicio. No necesitas SIM, solo Wi-Fi.';
 window.addEventListener('appinstalled',()=>{el('instalacionMovil').hidden=true;});
 let promptInstalar=null;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstalar=e;});
 el('instalarMovil').onclick=async()=>{if(promptInstalar){await promptInstalar.prompt();promptInstalar=null;}else el('ayudaInstalar').textContent='Abre esta página en Chrome (Android) o Safari (iPhone). Menú ⋮ → Instalar aplicación, o Compartir → Añadir a pantalla de inicio.';};
}
if('serviceWorker' in navigator&&!location.hash)navigator.serviceWorker.register('sw.js').catch(()=>{});
