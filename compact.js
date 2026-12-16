/* Presentación compacta. Pagos, QR y permisos siguen en sus flujos originales. */
'use strict';
(() => {
 if (document.body.dataset.compactReady) return;
 document.body.dataset.compactReady='true';
 const node=(tag,text,clase)=>nodoV15(tag,text,clase);
 const hidden=(n,value)=>{if(n&&n.hidden!==value)n.hidden=value;};
 const texto=(n,value)=>{if(n&&n.textContent!==value)n.textContent=value;};
 const arriba=()=>document.querySelector('header')?.scrollIntoView?.({block:'start'});
 const boton=(id,text,fn,clase='secondary')=>{const b=botonV15(text,fn,clase);b.id=id;return b;};
 const header=document.querySelector('body > header');
 const brand=node('div',undefined,'mgk-brand');
 brand.append(header.querySelector('h1'),el('versionMGK'));
 header.prepend(brand);
 const acciones=node('div',undefined,'mgk-header-actions');header.append(acciones);
 const nav=menu.querySelector(':scope > nav');nav.classList.add('mgk-main-nav');
 nav.setAttribute('aria-label','Secciones de la aplicación');
 texto(el('modoEmitir'),'Reservas');texto(el('modoPuerta'),'Puerta');
 let configuracionAbierta=false;
 const config=node('section',undefined,'mgk-config');config.id='configuracionCompacta';config.hidden=true;
 const volverConfig=boton('cerrarConfiguracionMGK','‹ Volver',()=>{configuracionAbierta=false;actualizarShell();arriba();});
 const tituloConfig=node('div',undefined,'mgk-section-heading');tituloConfig.append(volverConfig,node('h2','Configuración'));
 config.append(tituloConfig);
 const configTabs=node('div',undefined,'mgk-tabs');configTabs.setAttribute('role','tablist');configTabs.setAttribute('aria-label','Configuración');
 const equipo=el('prepararEquipoMGK'),admin=el('admin'),selector=menu.querySelector(':scope > .step');
 const eventosConfig=node('div');eventosConfig.id='configEventosMGK';
 eventosConfig.append(selector,admin);
 const configurarPanel=(nombre)=>{
  for(const [key,panel,b] of configSecciones){hidden(panel,key!==nombre);b.setAttribute('aria-selected',String(key===nombre));b.tabIndex=key===nombre?0:-1;}
  if(nombre==='eventos')hidden(admin,false);
 };
 const configSecciones=[];
 for(const [key,label,panel] of [['moviles','Móviles',equipo],['eventos','Eventos',eventosConfig],['locales','Negocio',el('localesMGK')]]){
  const b=boton('configTab_'+key,label,()=>configurarPanel(key));b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);configTabs.append(b);configSecciones.push([key,panel,b]);
 }
 config.append(configTabs,equipo,eventosConfig,el('localesMGK')); pintarLocalesMGK();
 const salirAdmin=node('div',undefined,'mgk-config-salir');config.append(salirAdmin);menu.append(config);
 const abrirConfig=boton('abrirConfiguracionMGK','Configuración',async()=>{
  if(rolActual!=='admin'||menu.hidden||esPersonalMGK())return;
  await detener();await pararRopero();aviso('');configuracionAbierta=true;equipo.open=true;configurarPanel('moviles');actualizarShell();arriba();
 });acciones.append(abrirConfig);
 // Los ajustes de empleados se presentan de uno en uno, conservando sus controles.
 const resumenEquipo=equipo.querySelector('summary');resumenEquipo.hidden=true;
 const equipoTabs=node('div',undefined,'mgk-tabs');equipoTabs.setAttribute('role','tablist');equipoTabs.setAttribute('aria-label','Móviles de empleados');
 const panelesEquipo=[];
 const equipoActivar=node('div');equipoActivar.id='equipoActivarCompacto';
 equipoActivar.append(node('h3','Activar un móvil'),node('p','Elige el puesto y genera su código de seis números.','mgk-ayuda'),el('activarPuesto').closest('label'),el('generarEquipo'),el('codigoGenerado'),el('estadoEquipo'),el('revocarEquipo'));
 const equipoClave=node('div');equipoClave.id='equipoClaveCompacto';
 equipoClave.append(node('h3','Contraseña del responsable'),node('p','Guarda una contraseña privada para cerrar o configurar los móviles de este puesto y local.','mgk-ayuda'),el('formAltaPuesto'),el('altaEstado'));
 const equipoCompartir=node('div');equipoCompartir.id='equipoCompartirCompacto';
 equipoCompartir.append(node('h3','Instalar en otro móvil'),node('p','Comparte la aplicación y activa el otro móvil con un código de 6 números.','mgk-ayuda'),el('compartirEquipoMGK'),el('enlaceEquipoMGK'),el('estadoCompartirEquipoMGK'));
 for(const [key,label,panel] of [['activar','Activar',equipoActivar],['clave','Contraseña',equipoClave],['instalar','Instalar',equipoCompartir]]){
  const b=boton('equipoTab_'+key,label,()=>mostrarEquipo(key));b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);equipoTabs.append(b);panelesEquipo.push([key,panel,b]);
 }
 function mostrarEquipo(key){for(const [k,p,b] of panelesEquipo){hidden(p,k!==key);b.setAttribute('aria-selected',String(k===key));b.tabIndex=k===key?0:-1;}}
 equipo.replaceChildren(resumenEquipo,equipoTabs,equipoActivar,equipoClave,equipoCompartir);equipo.open=true;mostrarEquipo('activar');configurarPanel('moviles');
 selector.querySelector('h3').textContent='Selecciona un evento';
 // Cada ajuste de eventos se abre por separado, sin una columna de formularios.
 const detallesEventos=[...admin.querySelectorAll(':scope > details')];
 for(const d of detallesEventos)d.addEventListener('toggle',()=>{if(d.open)for(const otro of detallesEventos)if(otro!==d)otro.open=false;});
 const eventoForm=el('evento'),nombreEvento=eventoForm.elements.namedItem('nombre'),nombreLabel=node('label','Nombre del evento');
 nombreEvento.before(nombreLabel);nombreLabel.append(nombreEvento);
 const datosEvento=node('div',undefined,'mgk-form-row');datosEvento.append(eventoForm.elements.namedItem('aforo').closest('label'),eventoForm.elements.namedItem('precio').closest('label'));
 const guardarEvento=eventoForm.querySelector('button'),accionesEvento=node('div',undefined,'mgk-form-row');
 guardarEvento.before(datosEvento,accionesEvento);accionesEvento.append(guardarEvento,el('limpiarEvento'));texto(el('limpiarEvento'),'Limpiar');el('limpiarEvento').setAttribute('aria-label','Limpiar nombre y fechas del evento');

 // Crear reserva en tres pasos. Se mueven los mismos campos: FormData y RPC no cambian.
 const emision=el('emision'),grupo=el('grupo');
 const crear=boton('crearReservaCompacta','+ Crear reserva',()=>abrirWizard(),'');emision.insertBefore(crear,grupo);
 const cabeceraWizard=node('div',undefined,'mgk-wizard-header');cabeceraWizard.id='wizardHeaderCompacto';cabeceraWizard.hidden=true;
 const volverWizard=boton('volverReservasCompacto','‹ Reservas',()=>cerrarWizard());
 const pasoTitulo=node('h2');pasoTitulo.id='pasoReservaTitulo';
 const progreso=node('p',undefined,'mgk-ayuda');progreso.id='pasoReservaIndicador';progreso.setAttribute('role','status');
 cabeceraWizard.append(volverWizard,pasoTitulo,progreso);fg.before(cabeceraWizard);
 const pasos=[1,2,3].map(n=>{const p=node('section',undefined,'mgk-wizard-paso');p.id='reservaPaso'+n;p.dataset.paso=String(n);p.setAttribute('aria-labelledby','pasoReservaTitulo');return p;});
 const campo=n=>fg.elements.namedItem(n);
 const etiqueta=n=>campo(n).closest('label');
 const rotular=(nombre,t)=>{const label=etiqueta(nombre),control=campo(nombre);label.replaceChildren(document.createTextNode(t),control);};
 const fila=(...elementos)=>{const f=node('div',undefined,'mgk-form-row');f.append(...elementos);return f;};
 rotular('nombre','Nombre del evento');rotular('personas','Personas');rotular('inicio','Inicio');rotular('fin','Fin');
 pasos[0].append(etiqueta('nombre'),fila(etiqueta('fecha'),etiqueta('personas')),fila(etiqueta('inicio'),etiqueta('fin')),node('p','Si termina después de medianoche, indica la hora de salida.','mgk-ayuda'));
 const mezcla=el('mezclaReserva');
 rotular('mixto','Personas con copas');rotular('bebidasVisibles','Personas con otras bebidas');rotular('num_copas','Copas por persona');rotular('num_bebidas','Bebidas por persona');
 const ofertaCopas=node('div',undefined,'mgk-oferta'),ofertaBebidas=node('div',undefined,'mgk-oferta');
 ofertaCopas.append(node('h3','Copas'),fila(etiqueta('mixto'),etiqueta('num_copas')));
 ofertaBebidas.append(node('h3','Cerveza, tinto o refresco'),fila(etiqueta('bebidasVisibles'),etiqueta('num_bebidas')));
 const reparto=node('p',undefined,'mgk-ayuda');reparto.id='repartoTotalCompacto';
 const responsableLabel=node('label','Oferta del responsable (incluida)');const responsableSelect=document.createElement('select');responsableSelect.name='responsable_tipo';responsableSelect.append(new Option('Automática','auto'),new Option('Copas','copas'),new Option('Cerveza, tinto o refresco','bebidas'));responsableLabel.append(responsableSelect);
 mezcla.replaceChildren(node('legend','Reparto de personas'),ofertaCopas,ofertaBebidas,responsableLabel,reparto);pasos[1].append(mezcla);
 rotular('pc','Oferta de copas (€ / persona, sin IVA)');rotular('pr','Otras bebidas (€ / persona, sin IVA)');rotular('anticipo','Importe ya recibido (€)');
 const ivaLabel=node('label','IVA a añadir al precio');const ivaSelect=document.createElement('select');ivaSelect.name='iva_tipo';ivaSelect.required=true;ivaSelect.id='reservaIvaTipo';ivaSelect.append(new Option('Selecciona el IVA aplicable',''),new Option('10 % · IVA aparte','10'),new Option('21 % · IVA aparte','21'));ivaLabel.append(ivaSelect);
 const ivaAyuda=node('p','Los precios son sin IVA. El impuesto se suma al total. Elige el tipo que corresponda al servicio.','mgk-ayuda');
 const avisoImpresion=node('p','En «Imprimir» tendrás los vales y dos resguardos de ropero por persona, uno para el cliente y otro para el personal.','mgk-ayuda');
 pasos[2].append(fila(etiqueta('pc'),etiqueta('pr')),ivaLabel,ivaAyuda,etiqueta('anticipo'),el('totalGrupo'),avisoImpresion);
 ivaSelect.addEventListener('change',()=>resumenGrupo());
 const precioDetalles=fg.querySelector('details');precioDetalles?.remove();
 const controles=node('div',undefined,'mgk-wizard-actions');
 const anterior=node('button','‹ Atrás','secondary');anterior.id='reservaAnterior';anterior.type='button';anterior.onclick=()=>mostrarPaso(pasoActual-1);
 const siguiente=boton('reservaSiguiente','Siguiente ›',()=>{if(validarPaso(pasoActual))mostrarPaso(pasoActual+1);},'');
 const generar=el('generarReserva');controles.append(anterior,siguiente,generar);
 const estadoGeneracion=el('estadoGeneracion');
 fg.append(...pasos,controles,estadoGeneracion);
 let pasoActual=0,wizardAbierto=false;
 function actualizarReparto(){
  const a=Number(campo('mixto').value),b=Number(campo('bebidasVisibles').value);
  for(const [nombre,activa]of [['num_copas',a>0],['pc',a>0],['num_bebidas',b>0],['pr',b>0]]){
   campo(nombre).disabled=!activa;hidden(etiqueta(nombre),!activa);
  }
  responsableSelect.options[1].disabled=a===0;responsableSelect.options[2].disabled=b===0;
  if(responsableSelect.selectedOptions[0]?.disabled)responsableSelect.value='auto';
  texto(reparto,(campo('personas').value||'0')+' personas en total, responsable incluido.');
 }
 function mostrarPaso(n){
  pasoActual=Math.max(0,Math.min(2,n));fg.dataset.paso=String(pasoActual+1);
  pasos.forEach((p,i)=>hidden(p,i!==pasoActual));
  anterior.disabled=pasoActual===0;hidden(siguiente,pasoActual===2);hidden(generar,pasoActual!==2);
  texto(pasoTitulo,['Datos del evento','Consumiciones','Precio y confirmación'][pasoActual]);texto(progreso,'Paso '+(pasoActual+1)+' de 3');actualizarReparto();resumenGrupo();
  estadoGeneracion.textContent='';arriba();
 }
 function validarPaso(n){
  const inputs=[...pasos[n].querySelectorAll('input,select')];
  for(const input of inputs){if(!input.checkValidity()||(input.name==='nombre'&&!input.value.trim())){estadoGeneracion.textContent=input.name==='nombre'?'Escribe el nombre del evento.':'Revisa el campo «'+input.closest('label').childNodes[0].textContent+'».';estadoGeneracion.setAttribute('role','alert');input.focus();return false;}}
  if(n===2){const base=Number(campo('mixto').value)*Math.round(Number(campo('pc').value)*100)+Number(campo('bebidasVisibles').value)*Math.round(Number(campo('pr').value)*100),total=totalReservaIvaMGK(base,campo('iva_tipo').value)/100;if(Number(campo('anticipo').value)>total){estadoGeneracion.textContent='El importe recibido no puede superar el total.';estadoGeneracion.setAttribute('role','alert');campo('anticipo').focus();return false;}}
  return true;
 }
 function abrirWizard(){
  if(rolActual!=='admin'||menu.hidden||esPersonalMGK())return;
  wizardAbierto=true;hidden(grupo,false);hidden(fg,false);hidden(cabeceraWizard,false);hidden(el('v15Reservas'),true);hidden(el('reservaResultado'),true);hidden(crear,true);mostrarPaso(0);
 }
 function cerrarWizard(){
  wizardAbierto=false;hidden(fg,true);hidden(cabeceraWizard,true);hidden(crear,false);
  if(typeof mostrarListaReservasV15==='function')mostrarListaReservasV15();else{hidden(el('reservaResultado'),true);hidden(el('v15Reservas'),false);}
  arriba();
 }
 fg.addEventListener('input',actualizarReparto);
 fg.addEventListener('submit',e=>{
  if(pasoActual<2){e.preventDefault();e.stopImmediatePropagation();if(validarPaso(pasoActual))mostrarPaso(pasoActual+1);return;}
  for(let i=0;i<3;i++){if(!validarPaso(i)){e.preventDefault();e.stopImmediatePropagation();const mensaje=estadoGeneracion.textContent;mostrarPaso(i);estadoGeneracion.textContent=mensaje;return;}}
 },true);
 document.addEventListener('mgk:admin-vista',e=>{
  if(wizardAbierto&&e.detail.vista==='lista')return;
  wizardAbierto=false;hidden(fg,true);hidden(cabeceraWizard,true);hidden(crear,e.detail.vista!=='lista');
  if(e.detail.vista==='resultado')pasoActual=0;
 });
 hidden(fg,true);mostrarPaso(0);

 // Escanear siempre está arriba; la cámara ocupa una vista temporal y vuelve al resultado.
 const puerta=el('puerta'),camara=el('camara'),parar=el('parar'),lectorPanel=el('lector');
 const camControls=node('div',undefined,'mgk-scan-actions');camControls.id='puertaCamaraCompacta';
 texto(camara,'Escanear siguiente QR');texto(parar,'Detener cámara');camControls.append(camara,parar);
 puerta.prepend(camControls,lectorPanel);
 el('codigo').placeholder='Código manual';el('codigo').setAttribute('aria-label','Código de entrada');
 el('validar').classList.add('mgk-manual');el('validar').querySelector('button').textContent='Validar';
 puerta.append(el('validar'));
 el('v15Aforo').classList.add('mgk-ayuda');puerta.append(el('v15Aforo'));
 const syncCam=()=>{puerta.classList.toggle('mgk-camera-open',!!lectorPanel.querySelector('video')||!parar.hidden);};
 new MutationObserver(syncCam).observe(lectorPanel,{childList:true,subtree:true});
 new MutationObserver(syncCam).observe(parar,{attributes:true,attributeFilter:['hidden']});

 // La salida protegida de cada puesto conserva su comprobación de contraseña.
 const controlSalida=el('controlSalida');controlSalida.setAttribute('role','dialog');controlSalida.setAttribute('aria-modal','true');controlSalida.setAttribute('aria-label','Configuración del responsable');
 controlSalida.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();el('cancelarSalida').click();}
  if(e.key==='Tab'){const f=[...controlSalida.querySelectorAll('input,button')].filter(n=>!n.disabled),first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
 });
 function actualizarShell(){
  const conectado=!window.mgkTransicionSesion&&!menu.hidden,publico=!!document.querySelector('main.panel');
  if(!conectado||rolActual!=='admin')configuracionAbierta=false;
  const vista=publico?'publico':!conectado?'login':configuracionAbierta?'config':!el('roperoReal').hidden?'ropero':!puerta.hidden?'puerta':'reservas';
  if(document.body.dataset.mgkView==='puerta'&&vista!=='puerta'){
   const resultado=el('v15Puerta');resultado.replaceChildren();resultado.dataset.state='esperando';
  }
  if(document.body.dataset.mgkView!==vista)document.body.dataset.mgkView=vista;
  const staff=typeof puestoMGK==='string'?puestoMGK:'';document.body.dataset.mgkPuesto=staff||'';
  hidden(config,!conectado||!configuracionAbierta);hidden(abrirConfig,!conectado||rolActual!=='admin'||esPersonalMGK());
  const destino=rolActual==='admin'&&!esPersonalMGK()?salirAdmin:acciones;
  if(el('salir').parentElement!==destino)destino.append(el('salir'));
  hidden(el('salir'),!conectado);texto(el('salir'),staff?'Responsable':'Cerrar sesión');
  if(conectado){const puesto=rolActual==='admin'?'JEFE':vista==='ropero'?'ROPERO':'PUERTA',local=window.localActualMGK?.nombre;texto(el('versionMGK'),puesto+(local?' · '+local:'')+' · V257');el('versionMGK').title=(local||puesto)+' · V257';}
  else if(publico)texto(el('versionMGK'),'ENTRADAS');
 }
 const observer=new MutationObserver(actualizarShell);
 observer.observe(menu,{attributes:true,attributeFilter:['hidden'],subtree:true});
 observer.observe(login,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('mgk:rop-view',actualizarShell);
 document.addEventListener('mgk:local-ready',actualizarShell);
 for(const b of [el('modoEmitir'),el('modoPuerta'),el('modoRopero')])b.addEventListener('click',()=>{configuracionAbierta=false;actualizarShell();arriba();});
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented)return;
  const tab=e.target.closest?.('[role="tab"]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const tabs=[...tab.parentElement.querySelectorAll('[role="tab"]')].filter(t=>!t.hidden&&!t.disabled);if(tabs.length<2)return;
  const pos=tabs.indexOf(tab),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(pos+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
  e.preventDefault();tabs[next].click();tabs[next].focus();
 });
 actualizarShell();
})();
