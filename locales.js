/* Local elegido por el servidor: el móvil no concede permisos ni mezcla datos. */
'use strict';
window.localActualMGK=null;
window.mgkCambiandoLocal=false;
window.mgkPeticionesLocal=0;
let datosLocalesMGK=null;

// Vincula las peticiones a la vista que el usuario tiene delante. El servidor
// rechaza una pestaña antigua si otra pestaña ha cambiado el local de la sesión.
window.fetchLocalMGK=async function(input,init={}){
 const url=typeof input==='string'?input:input.url;
 const propia=typeof url==='string'&&(url.startsWith(SUPABASE_URL+'/rest/v1/')||url.startsWith(SUPABASE_URL+'/functions/v1/'));
 if(!propia)return fetch(input,init);
 const gestion=url.includes('/rpc/mgk_locales');
 if(window.mgkCambiandoLocal&&!gestion)throw Error('Cambiando de local. Espera un momento.');
 const headers=new Headers(init.headers||(typeof input==='object'?input.headers:undefined));
 if(window.localActualMGK?.id)headers.set('x-mgk-local',window.localActualMGK.id);
 window.mgkPeticionesLocal++;
 try{return await fetch(input,{...init,headers});}
 finally{window.mgkPeticionesLocal--;}
};

function pintarLocalesMGK(){
 const panel=document.getElementById('localesMGK');
 if(!panel||!datosLocalesMGK)return;
 const selector=document.getElementById('seleccionarLocalMGK');selector.replaceChildren();
 for(const local of datosLocalesMGK.locales||[])selector.append(new Option(local.nombre,local.id));
 selector.value=datosLocalesMGK.actual.id;
 document.getElementById('localActualTextoMGK').textContent='Local actual: '+datosLocalesMGK.actual.nombre;
 document.getElementById('crearLocalDetallesMGK').hidden=!datosLocalesMGK.puede_crear;
 document.getElementById('cambiarLocalBotonMGK').disabled=selector.options.length<2;
 document.dispatchEvent(new CustomEvent('mgk:local-ready',{detail:{local:datosLocalesMGK.actual}}));
}

async function prepararLocalMGK(){
 const {data,error}=await cliente.rpc('mgk_locales',{p_accion:'listar',p_datos:{}});
 if(error||!data?.actual?.id||!data.actual.nombre)throw Error('No se pudo comprobar el local. Vuelve a intentarlo con conexión.');
 datosLocalesMGK=data;window.localActualMGK=data.actual;pintarLocalesMGK();
}

async function cambiarLocalMGK(accion,datos){
 if(rolActual!=='admin'||menu.hidden||window.mgkCambiandoLocal)return;
 const estado=document.getElementById('estadoLocalesMGK');
 if(window.mgkPeticionesLocal){estado.textContent='Espera a que termine la operación en curso y vuelve a pulsar.';return;}
 if(accion==='seleccionar'&&datos.local===window.localActualMGK?.id)return;
 window.mgkCambiandoLocal=true;document.body.classList.add('mgk-cambiando-local');
 estado.textContent=accion==='crear'?'Creando local…':'Cambiando de local…';
 try{
  await detener();if(typeof pararRopero==='function')await pararRopero();
  const {data,error}=await cliente.rpc('mgk_locales',{p_accion:accion,p_datos:datos});
  if(error)throw error;
  if(!data?.actual?.id)throw Error('No se ha podido confirmar el local.');
  if(accion==='crear')borrarClaveV15('mgk_nuevo_local_'+datos.nombre);
  datosLocalesMGK=data;window.localActualMGK=data.actual;
  // Recarga completa: descarta formularios, QR visibles y respuestas del local anterior.
  menu.hidden=true;login.hidden=false;mensaje.textContent='Abriendo '+data.actual.nombre+'…';
  location.reload();
 }catch(e){
  estado.textContent=e.message||'No se pudo confirmar. Actualiza la aplicación antes de seguir.';
  window.mgkCambiandoLocal=false;document.body.classList.remove('mgk-cambiando-local');
 }
}

// Este panel se mueve a la pestaña Locales junto con los otros ajustes compactos.
{
 const node=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 const panel=node('div');panel.id='localesMGK';panel.hidden=true;
 const titulo=node('h3','Tus locales'),actual=node('p');actual.id='localActualTextoMGK';
 const form=node('form'),label=node('label','Trabajar en'),select=node('select');select.id='seleccionarLocalMGK';label.append(select);
 const cambiar=node('button','Cambiar de local');cambiar.id='cambiarLocalBotonMGK';cambiar.type='submit';
 form.append(label,cambiar);form.onsubmit=e=>{e.preventDefault();cambiarLocalMGK('seleccionar',{local:select.value});};
 const nuevo=node('details');nuevo.id='crearLocalDetallesMGK';nuevo.append(node('summary','+ Añadir otro local'));
 const crear=node('form'),nombreLabel=node('label','Nombre del local'),nombre=node('input');nombre.id='nombreLocalMGK';nombre.required=true;nombre.minLength=2;nombre.maxLength=60;nombre.autocomplete='organization';nombre.placeholder='Nombre del local';nombreLabel.append(nombre);
 const boton=node('button','Crear local');boton.type='submit';crear.append(nombreLabel,boton);nuevo.append(crear);
 crear.onsubmit=e=>{e.preventDefault();const n=nombre.value.trim();if(n.length<2){nombre.focus();return;}cambiarLocalMGK('crear',{nombre:n,solicitud:claveV15('mgk_nuevo_local_'+n)});};
 const nota=node('p','Cada local tiene sus reservas, entradas, ropero y móviles propios. Genera sus códigos de activación desde el local correspondiente.');nota.className='mgk-ayuda';
 const estado=node('p');estado.id='estadoLocalesMGK';estado.setAttribute('role','status');
 panel.append(titulo,actual,form,nuevo,nota,estado);menu.append(panel);
}
