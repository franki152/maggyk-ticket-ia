/* Owner registration and business presentation. Authorisation remains on the server. */
(function(){
 'use strict';
 const palettes=Object.freeze({
  noche:{nombre:'Noche',fondo:'#0c1020',acento:'#ad86ff',texto:'#f5f6fc',boton:'#7c3aed',tarjeta:'#171d30',linea:'#46516a'},
  elegante:{nombre:'Elegante',fondo:'#161613',acento:'#e5c779',texto:'#faf7ed',boton:'#806122',tarjeta:'#26251e',linea:'#625b44'},
  neon:{nombre:'Neón',fondo:'#081c22',acento:'#63efda',texto:'#edfffb',boton:'#086e68',tarjeta:'#102d35',linea:'#33636d'}
 });
 const q=id=>document.getElementById(id);
 const node=(tag,text,clase)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(clase)n.className=clase;return n;};
 const button=(text,fn,clase='secondary')=>{const b=node('button',text,clase);b.type='button';if(fn)b.onclick=fn;return b;};
 const field=(id,label,type='text')=>{const l=node('label',label),i=node('input');i.id=id;i.type=type;l.append(i);return {label:l,input:i};};
 const isPublic=()=>/^#(?:grupo|entrada|resguardo|prueba|entradas|salida-demo)=/.test(location.hash);
 const isRecovery=()=>new URLSearchParams(location.search).get('recuperar')==='1'||new URLSearchParams(location.hash.slice(1)).get('type')==='recovery'||!q('nuevaClave')?.hidden;
 const staffMode=()=>{
  try{if(typeof esPersonalMGK==='function'&&esPersonalMGK())return true;}catch{}
  if(typeof rolActual!=='undefined'&&rolActual==='portero')return true;
  const search=new URLSearchParams(location.search);
  if(search.get('configurar')==='personal')return true;
  if(search.get('configurar')==='jefe')return false;
  try{return localStorage.getItem('maggyk_perfil_equipo_v1')==='personal';}catch{return false;}
 };
 let accessView='login',registrationEmail='',settingSequence=0,provisionSequence=0,settingBusy=false;
 let businessInfo=null,settingsLoadedFor=null;
 window.mgkAltaVisible=false;
 window.paletaNegocioMGK=tema=>({...palettes[Object.hasOwn(palettes,tema)?tema:'noche']});
 window.aplicarMarcaNegocioMGK=function(local={}){
  const tema=Object.hasOwn(palettes,local.tema)?local.tema:'noche',p=palettes[tema];
  document.documentElement.dataset.mgkTema=tema;document.body.dataset.mgkTema=tema;
  for(const [key,value] of Object.entries({'--mgk-bg':p.fondo,'--mgk-card':p.tarjeta,'--mgk-line':p.linea,'--mgk-purple':p.boton,'--mgk-acento':p.acento,'--mgk-texto':p.texto}))document.documentElement.style.setProperty(key,value);
  const brand=document.querySelector('body>header h1');
  if(brand){brand.textContent=String(local.nombre||'MAGGYK');brand.title=brand.textContent;}
 };
 window.reiniciarMarcaNegocioMGK=function(){
  settingSequence++;businessInfo=null;settingsLoadedFor=null;
  const code=q('codigoNegocioMGK');if(code)code.value='';
  const welcomeCode=q('altaNegocioCodigoMGK');if(welcomeCode)welcomeCode.value='';
  window.aplicarMarcaNegocioMGK({nombre:'MAGGYK',tema:'noche'});
 };
 function themes(id,onchange){
  const box=node('fieldset',null,'mgk-temas');box.id=id;box.append(node('legend','Diseño'));
  let value='noche';
  const choices=[];
  for(const [key,p] of Object.entries(palettes)){
   const b=button(p.nombre,()=>set(key,true),'mgk-tema');b.dataset.tema=key;b.setAttribute('aria-label','Diseño '+p.nombre);
   const swatch=node('span',null,'mgk-tema-muestra');swatch.style.background=p.fondo;swatch.style.borderColor=p.acento;swatch.append(node('span','Aa'));swatch.firstChild.style.color=p.acento;
   b.prepend(swatch);choices.push(b);box.append(b);
  }
  function set(key,notify=false){value=Object.hasOwn(palettes,key)?key:'noche';for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.tema===value));if(notify&&onchange)onchange(value);}
  set('noche');return {box,get:()=>value,set};
 }
 function safeError(e,fallback){return e?.status===429?'Espera un momento antes de volver a intentarlo.':e?.message||fallback;}
 function emailError(e,fallback){
  if(e?.code==='email_address_not_authorized'||/sending.*(?:email|mail)|smtp|email.*not.*authorized/i.test(e?.message||''))return 'No se ha podido enviar el correo de confirmación. Contacta con quien te ha facilitado la aplicación para activar el envío de correos.';
  return safeError(e,fallback);
 }
 async function businessRPC(action,data={}){
  if(!cliente)throw Error('Espera a que se compruebe la conexión.');
  const r=await cliente.rpc('mgk_negocio',{p_accion:action,p_datos:data});if(r.error)throw r.error;if(!r.data)throw Error('No se pudo comprobar el negocio.');return r.data;
 }
 async function copyCode(input,status){
  if(!input.value)return;
  try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(input.value);status.textContent='Código copiado.';}
  catch{input.focus();input.select();status.textContent='Mantén pulsado el código para copiarlo.';}
 }
 function codeCard(id,title){
  const box=node('div',null,'mgk-codigo-negocio'),label=node('label',title);label.htmlFor=id;
  const row=node('div',null,'mgk-codigo-fila'),input=node('input');input.id=id;input.readOnly=true;input.autocomplete='off';input.setAttribute('aria-label',title);
  const status=node('p','', 'mgk-ayuda');status.setAttribute('role','status');
  row.append(input,button('Copiar',()=>copyCode(input,status)));
  box.append(label,row,node('p','Úsalo junto con tu contraseña para iniciar sesión.','mgk-ayuda'),status);return {box,input,status};
 }

 // Creating an account never creates a venue until Auth confirms a real session.
 const accessTabs=node('div',null,'mgk-tabs mgk-acceso-tabs');accessTabs.id='accesoNegocioTabsMGK';accessTabs.setAttribute('role','tablist');
 const loginTab=button('Entrar',()=>showAccess('login')),registerTab=button('Crear cuenta',()=>showAccess('registro'));
 loginTab.id='accesoEntrarMGK';registerTab.id='accesoCrearMGK';loginTab.setAttribute('role','tab');registerTab.setAttribute('role','tab');accessTabs.append(loginTab,registerTab);
 q('formLogin').before(accessTabs);
 const registration=node('form');registration.id='registroNegocioMGK';registration.hidden=true;
 const regEmail=field('registroEmailMGK','Correo electrónico','email');regEmail.input.required=true;regEmail.input.autocomplete='email';
 const regPassword=field('registroClaveMGK','Contraseña (mínimo 12 caracteres)','password');regPassword.input.required=true;regPassword.input.minLength=12;regPassword.input.maxLength=72;regPassword.input.autocomplete='new-password';
 const regRepeat=field('registroRepetirMGK','Repite la contraseña','password');regRepeat.input.required=true;regRepeat.input.minLength=12;regRepeat.input.maxLength=72;regRepeat.input.autocomplete='new-password';
 const registerSubmit=node('button','Crear mi cuenta');registerSubmit.type='submit';
 const registerStatus=node('p','','mgk-ayuda');registerStatus.id='registroEstadoMGK';registerStatus.setAttribute('role','status');
 registration.append(regEmail.label,regPassword.label,regRepeat.label,registerSubmit,registerStatus);
 const confirmation=node('div');confirmation.id='confirmarCorreoMGK';confirmation.hidden=true;
 const confirmText=node('p');confirmText.id='confirmarCorreoTextoMGK';
 const confirmBack=button('Ya he confirmado · Iniciar sesión',()=>{q('email').value=registrationEmail;showAccess('login');q('password').focus();});
 const confirmResend=button('Reenviar correo',async()=>{
  if(!registrationEmail)return;confirmResend.disabled=true;
  try{const {error}=await cliente.auth.resend({type:'signup',email:registrationEmail,options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;confirmStatus.textContent='Si la cuenta está pendiente de confirmar, recibirás otro correo. Revisa también el spam.';}
  catch(e){confirmStatus.textContent=emailError(e,'No se pudo reenviar. Inténtalo más tarde.');}finally{confirmResend.disabled=false;}
 });
 const otpDetails=node('details');otpDetails.id='registroCodigoDetallesMGK';otpDetails.append(node('summary','Si has recibido un código en el correo'));
 const otpForm=node('form'),otp=field('registroOtpMGK','Código recibido');otp.input.required=true;otp.input.inputMode='numeric';otp.input.pattern='[0-9]{6,10}';otp.input.maxLength=10;otp.input.autocomplete='one-time-code';
 const otpSubmit=node('button','Confirmar código');otpSubmit.type='submit';otpForm.append(otp.label,otpSubmit);otpDetails.append(otpForm);
 const confirmStatus=node('p','','mgk-ayuda');confirmStatus.id='confirmarCorreoEstadoMGK';confirmStatus.setAttribute('role','status');
 confirmation.append(node('h3','Confirma tu correo'),confirmText,confirmBack,confirmResend,otpDetails,confirmStatus);
 q('formLogin').after(registration,confirmation);
 function showAccess(view){accessView=view;window.actualizarAccesoNegocioMGK();}
 window.actualizarAccesoNegocioMGK=function(){
  const allowed=!staffMode()&&!isPublic()&&!isRecovery();
  accessTabs.hidden=!allowed;registration.hidden=!allowed||accessView!=='registro';confirmation.hidden=!allowed||accessView!=='confirmacion';
  if(q('elegirEmpleadoMGK'))q('elegirEmpleadoMGK').hidden=!allowed||accessView!=='login';
  if(!allowed)return;
  q('formLogin').hidden=accessView!=='login';q('recuperarClave').hidden=accessView!=='login';
  loginTab.setAttribute('aria-selected',String(accessView==='login'));registerTab.setAttribute('aria-selected',String(accessView!=='login'));
  if(accessView!=='login')q('codigoRecuperacion').hidden=true;
 };
 registration.onsubmit=async e=>{
  e.preventDefault();if(staffMode()||registerSubmit.disabled||!registration.reportValidity())return;
  if(regPassword.input.value!==regRepeat.input.value){registerStatus.textContent='Las contraseñas no coinciden.';regRepeat.input.focus();return;}
  registerSubmit.disabled=true;registerStatus.textContent='Creando la cuenta…';
  const email=regEmail.input.value.trim(),password=regPassword.input.value;
  try{
   if(!cliente?.auth?.signUp)throw Error('Espera a que se compruebe la conexión.');
   const {data,error}=await cliente.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
   if(error)throw error;
   registrationEmail=email;regPassword.input.value=regRepeat.input.value='';registerStatus.textContent='';
   if(data?.session){await verificarAdministrador();}
   else{confirmText.textContent='Abre el enlace de confirmación enviado a '+email+'. Después vuelve aquí e inicia sesión para preparar tu negocio.';showAccess('confirmacion');}
  }catch(e){registerStatus.textContent=emailError(e,'No se pudo crear la cuenta. Comprueba los datos y la conexión.');}
  finally{regPassword.input.value=regRepeat.input.value='';registerSubmit.disabled=false;}
 };
 otpForm.onsubmit=async e=>{
  e.preventDefault();if(otpSubmit.disabled||!registrationEmail||!otpForm.reportValidity())return;otpSubmit.disabled=true;confirmStatus.textContent='Comprobando código…';
  try{const {data,error}=await cliente.auth.verifyOtp({email:registrationEmail,token:otp.input.value.trim(),type:'email'});if(error||!data?.session)throw Error('Código no válido o caducado. Revisa el último correo.');otp.input.value='';await verificarAdministrador();}
  catch(e){confirmStatus.textContent=safeError(e,'No se pudo confirmar el correo.');}finally{otpSubmit.disabled=false;}
 };

 const alta=node('section',null,'panel mgk-alta-negocio');alta.id='altaNegocioMGK';alta.hidden=true;
 const altaTitle=node('h2','Prepara tu negocio'),altaStatus=node('p','', 'mgk-ayuda');altaStatus.id='altaNegocioEstadoMGK';altaStatus.setAttribute('role','status');
 const altaForm=node('form');altaForm.id='altaNegocioFormMGK';
 const altaName=field('altaNegocioNombreMGK','Nombre del negocio');altaName.input.required=true;altaName.input.minLength=2;altaName.input.maxLength=60;altaName.input.autocomplete='organization';altaName.input.placeholder='Nombre de tu local';
 const altaThemes=themes('altaNegocioTemasMGK');
 const altaSubmit=node('button','Crear mi negocio');altaSubmit.type='submit';
 altaForm.append(altaName.label,altaThemes.box,node('p','Podrás cambiar el nombre y el diseño cuando quieras.','mgk-ayuda'),altaSubmit);
 const complete=node('div');complete.id='altaNegocioListaMGK';complete.hidden=true;
 const welcome=node('p');welcome.id='altaNegocioBienvenidaMGK';const welcomeCode=codeCard('altaNegocioCodigoMGK','Tu código de acceso');
 const continueButton=button('Entrar en mi negocio',async()=>{continueButton.disabled=true;try{await verificarAdministrador();}catch(e){altaStatus.textContent=safeError(e,'No se pudo abrir. Vuelve a intentarlo.');}finally{continueButton.disabled=false;}},'');
 continueButton.id='altaNegocioContinuarMGK';complete.append(welcome,welcomeCode.box,continueButton);
 const exit=button('Cerrar sesión',()=>cerrarSesionMGK());exit.id='altaNegocioSalirMGK';
 alta.append(altaTitle,altaStatus,altaForm,complete,exit);menu.after(alta);
 function ready(info){
  if(!info?.registrado||!info.actual?.id||!info.codigo_acceso)throw Error('No se pudo confirmar el alta. Pulsa de nuevo para comprobarla.');
  businessInfo=info;window.localActualMGK=info.actual;window.aplicarMarcaNegocioMGK(info.actual);
  altaTitle.textContent='Tu negocio está listo';altaStatus.textContent='';altaForm.hidden=true;complete.hidden=false;welcome.textContent=info.actual.nombre;
  welcomeCode.input.value=info.codigo_acceso;welcomeCode.status.textContent='';
 }
 window.mostrarAltaNegocioMGK=async function(){
  if(staffMode()||isPublic())return false;
  const seq=++provisionSequence;window.mgkAltaVisible=true;login.hidden=true;menu.hidden=true;alta.hidden=false;altaForm.hidden=true;complete.hidden=true;altaStatus.textContent='Comprobando tu cuenta…';altaTitle.textContent='Prepara tu negocio';
  try{
   const info=await businessRPC('ver');if(seq!==provisionSequence)return true;
   if(info.registrado){ready(info);return true;}
   if(info.requiere_confirmacion){altaStatus.textContent='Confirma tu correo y vuelve a iniciar sesión para crear el negocio.';return true;}
   if(!info.puede_registrar){altaStatus.textContent='Esta cuenta no puede registrar un negocio. Utiliza tu cuenta de propietario.';return true;}
   altaStatus.textContent='Elige el nombre y el diseño de tu local.';altaForm.hidden=false;
  }catch(e){if(seq===provisionSequence)altaStatus.textContent=safeError(e,'No se pudo comprobar la cuenta. Vuelve a iniciar sesión.');}
  return true;
 };
 window.cerrarAltaNegocioMGK=function(){provisionSequence++;window.mgkAltaVisible=false;alta.hidden=true;accessView='login';window.actualizarAccesoNegocioMGK();};
 altaForm.onsubmit=async e=>{
  e.preventDefault();if(staffMode()||altaSubmit.disabled||!altaForm.reportValidity())return;altaSubmit.disabled=true;altaStatus.textContent='Creando tu negocio…';
  const seq=provisionSequence;
  try{
   const {data,error}=await cliente.auth.getUser();if(error||!data?.user?.id)throw Error('Vuelve a iniciar sesión para continuar.');
   if(seq!==provisionSequence)return;
   const key='mgk_alta_negocio_v20_'+data.user.id;let request;
   try{request=localStorage.getItem(key);if(!request){request=crypto.randomUUID();localStorage.setItem(key,request);}}catch{request=crypto.randomUUID();}
   const info=await businessRPC('crear',{nombre:altaName.input.value.trim(),tema:altaThemes.get(),solicitud:request});
   if(seq!==provisionSequence)return;
   ready(info);try{localStorage.removeItem(key);}catch{}
  }catch(e){altaStatus.textContent=safeError(e,'No se pudo confirmar. Pulsa de nuevo para comprobar el alta.');}
  finally{altaSubmit.disabled=false;}
 };

 // Settings are only requested by an authenticated owner, never by a public ticket.
 const settings=q('negocioAjustesMGK'),settingsForm=node('form');settingsForm.id='negocioEditarFormMGK';
 const settingsName=field('negocioNombreMGK','Nombre del negocio');settingsName.input.required=true;settingsName.input.minLength=2;settingsName.input.maxLength=60;settingsName.input.autocomplete='organization';
 const settingsThemes=themes('negocioTemasMGK'),settingsSave=node('button','Guardar cambios');settingsSave.type='submit';
 const settingsStatus=node('p','','mgk-ayuda');settingsStatus.id='negocioEstadoMGK';settingsStatus.setAttribute('role','status');
 const settingsCode=codeCard('codigoNegocioMGK','Código de acceso');
 settingsForm.append(settingsName.label,settingsThemes.box,settingsSave);settings.append(settingsForm,settingsStatus,settingsCode.box);
 window.cargarAjustesNegocioMGK=async function(force=false){
  if(typeof rolActual==='undefined'||rolActual!=='admin'||staffMode()||menu.hidden||!window.localActualMGK?.id)return;
  const current=window.localActualMGK.id;if(!force&&settingsLoadedFor===current)return;
  const seq=++settingSequence;settingsStatus.textContent='Comprobando negocio…';settingsSave.disabled=true;settingsCode.input.value='';
  try{
   const info=await businessRPC('ver');if(seq!==settingSequence||current!==window.localActualMGK?.id)return;
   if(!info.registrado||info.actual?.id!==current)throw Error('Actualiza la pantalla antes de cambiar el negocio.');
   businessInfo=info;settingsName.input.value=info.actual.nombre;settingsThemes.set(info.actual.tema);settingsCode.input.value=info.codigo_acceso||'';settingsCode.box.hidden=!info.codigo_acceso;
   settingsLoadedFor=current;settingsStatus.textContent='';
  }catch(e){if(seq===settingSequence)settingsStatus.textContent=safeError(e,'No se pudo comprobar el negocio. Abre otra vez los ajustes.');}
  finally{if(seq===settingSequence)settingsSave.disabled=false;}
 };
 settingsForm.onsubmit=async e=>{
  e.preventDefault();if(rolActual!=='admin'||staffMode()||menu.hidden||settingBusy||!settingsForm.reportValidity())return;
  if(window.mgkPeticionesLocal){settingsStatus.textContent='Espera a que termine la operación en curso.';return;}
  const current=window.localActualMGK?.id;if(!current||settingsLoadedFor!==current)return;
  settingBusy=true;settingsSave.disabled=true;settingsStatus.textContent='Guardando cambios…';
  try{
   const info=await businessRPC('actualizar',{nombre:settingsName.input.value.trim(),tema:settingsThemes.get()});
   if(info.actual?.id!==current||window.localActualMGK?.id!==current)throw Error('El local cambió. Actualiza la pantalla.');
   businessInfo=info;actualizarDetalleLocalMGK(info.actual);window.aplicarMarcaNegocioMGK(info.actual);settingsCode.input.value=info.codigo_acceso||'';
   settingsStatus.textContent='Nombre y diseño guardados.';
  }catch(e){settingsStatus.textContent=safeError(e,'No se pudo guardar. Vuelve a intentarlo.');}
  finally{settingBusy=false;settingsSave.disabled=false;}
 };
 document.addEventListener('mgk:local-ready',e=>{window.aplicarMarcaNegocioMGK(e.detail.local);if(settingsLoadedFor&&settingsLoadedFor!==e.detail.local.id){settingsLoadedFor=null;settingsCode.input.value='';}});
 document.addEventListener('click',e=>{if(e.target.closest?.('#configTab_locales'))window.cargarAjustesNegocioMGK();});
 window.actualizarAccesoNegocioMGK();
})();
