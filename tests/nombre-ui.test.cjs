/* Local staff and guest browsers. No external API or messaging service. */
const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs'),{installEnviosFixtures}=require('./envios-fixtures.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scripts=html.split('<script>')[1].split('</script>')[0]+'\n'+['locales','negocios','recepcion','v15','mobile','compact','reservas-editar','envios','grupo-link'].map(f=>fs.readFileSync(path.join(root,f+'.js'),'utf8')).join('\n');
const wait=()=>new Promise(r=>setTimeout(r,45));
function installNombre(){
 const s=window.__fixture,g=s.groups[0],token='30000000-0000-4000-8000-000000000022';
 const original=Number(new URLSearchParams(location.search).get('movil'));
 const pin=n=>String(8000+n);
 g.seguimiento_version=240;
 while(g.entradas.length<40)g.entradas.push({...g.entradas[12],id:crypto.randomUUID(),codigo:crypto.randomUUID(),invitacion:crypto.randomUUID(),envio_revision:crypto.randomUUID()});
 g.entradas.forEach((t,i)=>{t.numero_paquete=i+1;t.recepcion_aceptada_en='2099-12-10T12:00:00Z';t.invitado='Prueba original';});
 const turns=g.entradas.map(()=>crypto.randomUUID());
 s.nombreCalls=[];s.activos=new Set(location.hash?[13,37]:[]);s.guardado=null;
 const create=window.supabase.createClient;
 window.supabase.createClient=(...args)=>{
  const client=create(...args),prev=client.rpc;
  client.rpc=async(name,p)=>{
   if(name==='mgk_reserva_envios'&&p.p_accion==='ver'){
    const r=await prev(name,p);
    for(const t of r.data.entradas)t.puede_reactivar=!t.anulada&&!t.utilizada&&!!t.recepcion_aceptada_en;
    return r;
   }
   if(name==='mgk_nombre_panel_v260'){
    s.nombreCalls.push(p);
    for(const d of p.p_datos){
     const t=g.entradas[d.numero-1];
     if(!t||t.id!==d.entrada||t.envio_revision!==d.revision||p.p_grupo!==g.id)return {error:{message:'Número incorrecto'}};
     if(p.p_accion==='abrir')s.activos.add(d.numero);
     if(p.p_accion==='cerrar'&&turns[d.numero-1]===d.turno)s.activos.delete(d.numero);
    }
    return {data:p.p_datos.map(({entrada,numero})=>({entrada,numero,grupo:true,turno:s.activos.has(numero)?turns[numero-1]:null,pin:s.activos.has(numero)?pin(numero):null,vence:g.evento.fecha})).reverse()};
   }
   if(name==='mgk_grupo253_publico'){
    const data={fecha:g.evento.fecha,local_nombre:'MAGGYK',nombre:'Grupo de prueba',cupo:40,disponibles:0,abierto:true,estado:'completo'};
    if(location.search.includes('libres')){data.estado='disponible';data.disponibles=2;}
    const numero=s.guardado?.numero||original;
    if(numero){
     data.estado='aceptada';
     data.ticket={numero,nombre:s.guardado?.nombre||'Prueba original',codigo:g.entradas[numero-1].codigo,consumiciones:2,tipo:'bebidas'};
    }
    return {data};
   }
   if(name==='mgk_nombre_original_v260'){
    s.nombreCalls.push(p);
    const none={data:{estado:'sin_cambio'}};
    if(p.p_modo!=='grupo'||p.p_token!==token||p.p_clave!==localStorage.getItem('mgk_grupo250_'+token)||s.guardado)return none;
    const numero=original||p.p_numero;
    if(!numero)return {data:{estado:'buscar'}};
    if(!s.activos.has(numero)||(!original&&p.p_pin!==pin(numero)))return none;
    const turno=turns[numero-1];
    if(p.p_accion==='ver')return {data:{estado:'pendiente',numero,turno,nueva:!original}};
    if(p.p_numero!==numero||p.p_turno!==turno||!p.p_solicitud)return none;
    s.activos.delete(numero);
    if(!original)g.entradas[numero-1].codigo=crypto.randomUUID();
    s.guardado={estado:'guardado',numero,nombre:p.p_nombre};
    return {data:s.guardado};
   }
   return prev(name,p);
  };
  return client;
 };
}
async function setup(url){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});
 const dom=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window;
 Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true,alert(){}});
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;
 for(const fn of [installFixtures,installEnviosFixtures,installNombre])w.eval('('+fn.toString()+')()');
 w.eval(scripts);await wait();
 const find=selector=>w.document.querySelector(selector);
 const click=async selector=>{const el=find(selector);assert.ok(el,selector);el.click();await wait();};
 const close=()=>{w.close();assert.deepEqual(errors,[]);};
 return {w,s:w.__fixture,find,click,close};
}
(async()=>{
 const owner=await setup('https://example.test/club/?configurar=jefe');
 const {find,click,w,s}=owner;
 await click('[data-action="abrir-reserva"]');await click('[data-action="estado-envios"]');
 const fill=(selector,value)=>{const input=find(selector);input.value=value;input.dispatchEvent(new w.Event('input'));};
 await click('#enviosNombres');
 fill('#enviosNumerosNombre','013, 45');assert.ok(find('#enviosActivarSeleccion').disabled);
 fill('#enviosNumerosNombre','013,37,13');assert.match(find('#estadoEnviosMGK').textContent,/Entrada 013.*Entrada 037/s);
 await click('#enviosActivarSeleccion');assert.deepEqual([...s.activos],[13,37]);
 assert.match(find('#estadoEnviosMGK').textContent,/Entrada 013 · PIN 8013.*Entrada 037 · PIN 8037/s);
 assert.equal(find('#estadoEnviosMGK a'),null);assert.equal(s.clipboard,'');
 await click('#enviosVolver');
 fill('#enviosNumero','13');await click('[data-envio-id] button');
 assert.match(find('#enviosNombre').textContent,/Ver estado/);
 await click('#enviosNombre');await click('#enviosCancelarNombre');
 assert.deepEqual([...s.activos],[37]);
 await click('#enviosNombre');assert.deepEqual([...s.activos],[37,13]);
 await click('#enviosVolver');assert.ok(s.enviosCalls.every(x=>x.action==='ver'));
 s.groups[0].entradas[12].utilizada=true;await click('#enviosActualizarEntrada');
 assert.equal(find('#enviosNombre'),null);owner.close();
 const hash='#grupo-link=30000000-0000-4000-8000-000000000022&r=30000000-0000-4000-8000-000000000023';
 const url='https://example.test/club/',panel='#mgkGrupoInvitado250',form=panel+' .mgk-cambio-nombre';
 const target=await setup(url+hash);
 assert.equal(target.find('#login').hidden,true);
 assert.match(target.find(form).textContent,/PIN de 4 cifras/);
 assert.doesNotMatch(target.find(form).textContent,/Prueba original|013|037|8013|8037/);
 assert.equal(target.find(panel+' canvas'),null);
 const submit=form+' button[type=submit]';
 const findTicket=async(n,pin)=>{
  target.find(form+' input').value=n;
  target.find(form+' input[type=password]').value=pin;
  await target.click(submit);
 };
 await findTicket('003','8003');assert.match(target.find(form).textContent,/Revisa el número/);
 await findTicket('013','0000');assert.match(target.find(form).textContent,/Revisa el número/);
 await findTicket('013','8013');assert.match(target.find(form).textContent,/Entrada 013/);
 assert.equal(target.find(form+' input[type=password]'),null);
 target.find(form+' input').value='  Ángela   Díaz  ';
 target.w.confirm=()=>false;await target.click(submit);
 assert.equal(target.s.guardado,null);
 target.w.confirm=()=>true;await target.click(submit);
 assert.equal(target.s.guardado.nombre,'Ángela Díaz');
 assert.equal(target.w.location.href,url+hash);
 assert.deepEqual([...target.s.activos],[37]);
 assert.match(target.find(panel).textContent,/Nombre guardado.*Ángela Díaz.*Descargar mi entrada QR/s);
 assert.ok(target.find(panel+' canvas'));assert.equal(target.find(panel+' form'),null);
 target.close();
 const own=await setup(url+'?movil=37'+hash);
 assert.equal(own.find(form+' input[type=password]'),null);
 assert.match(own.find(form).textContent,/Entrada 037.*Mantendrás tu mismo QR/s);
 const qr=own.s.groups[0].entradas[36].codigo;
 own.find(form+' input').value='Nombre corregido';await own.click(submit);
 assert.equal(own.s.guardado.nombre,'Nombre corregido');assert.deepEqual([...own.s.activos],[13]);
 assert.equal(own.s.groups[0].entradas[36].codigo,qr);
 assert.ok(own.find(panel+' canvas'));assert.equal(own.find(panel+' form'),null);own.close();
 const untouched=await setup(url+'?movil=3'+hash);
 assert.ok(untouched.find(panel+' canvas'));assert.equal(untouched.find(panel+' form'),null);untouched.close();
 const partial=await setup(url+'?libres=2'+hash);
 const normal=partial.find(panel+' input[autocomplete=name]').closest('form').parentElement;
 assert.ok(partial.find(form).hidden&&!normal.hidden);
 partial.find(form).previousElementSibling.click();assert.ok(!partial.find(form).hidden&&normal.hidden);
 partial.find(form).nextElementSibling.click();await wait();
 assert.ok(partial.find(form).hidden);assert.ok(!partial.find(panel+' input[autocomplete=name]').closest('[hidden]'));partial.close();
 console.log('OK: mismo enlace, selección, PIN personal, corrección en el móvil original y QR sin cambios para el resto');
})().catch(err=>{console.error(err);process.exit(1);});
