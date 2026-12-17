/* Local staff and guest browsers. No external API or messaging service. */
const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs'),{installEnviosFixtures}=require('./envios-fixtures.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scripts=html.split('<script>')[1].split('</script>')[0]+'\n'+['locales','negocios','recepcion','v15','mobile','compact','reservas-editar','envios','grupo-link'].map(f=>fs.readFileSync(path.join(root,f+'.js'),'utf8')).join('\n');
const wait=()=>new Promise(r=>setTimeout(r,45));
function installNombre(){
 const s=window.__fixture,g=s.groups[0],ticket=g.entradas[12],token='30000000-0000-4000-8000-000000000022';
 g.seguimiento_version=240;
 g.entradas.forEach((t,i)=>{t.numero_paquete=i+1;t.recepcion_aceptada_en=i<20?'2099-12-10T12:00:00Z':null;t.invitado='Prueba original';});
 s.nombreCalls=[];s.activo=false;
 const create=window.supabase.createClient;
 window.supabase.createClient=(...args)=>{
  const client=create(...args),prev=client.rpc;
  client.rpc=async(name,p)=>{
   if(name==='mgk_reserva_envios'&&p.p_accion==='ver'){
    const r=await prev(name,p);
    for(const t of r.data.entradas)t.puede_reactivar=!t.anulada&&!t.utilizada&&!!t.recepcion_aceptada_en;
    return r;
   }
   if(name==='mgk_nombre_admin_v259'){
    s.nombreCalls.push(p);
    if(p.p_entrada!==ticket.id||p.p_revision!==ticket.envio_revision||p.p_grupo!==g.id)return {error:{message:'Número incorrecto'}};
    if(p.p_accion==='abrir')s.activo=true;
    if(p.p_accion==='cerrar'&&p.p_token===token)s.activo=false;
    return {data:{entrada:ticket.id,numero:13,token:s.activo?token:null,vence:g.evento.fecha}};
   }
   if(name==='mgk_nombre_invitado_v259'){
    s.nombreCalls.push(p);
    if(p.p_token!==token)return {error:{message:'Este enlace ya no está disponible.',code:'P0001'}};
    const base={numero:13,fecha:g.evento.fecha,local_nombre:'MAGGYK'};
    if(p.p_accion==='ver')return {data:{...base,estado:'pendiente'}};
    return {data:{...base,estado:'guardado',reserva:'Grupo de prueba',ticket:{nombre:p.p_nombre,codigo:ticket.codigo,consumiciones:2,tipo:'bebidas'}}};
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
 const search=find('#enviosNumero');search.value='13';search.dispatchEvent(new w.Event('input'));
 await click('[data-envio-id] button');await click('#enviosReactivar');
 assert.match(find('#estadoEnviosMGK').textContent,/Reactivar nombre/);
 await click('#enviosCancelar');await click('#enviosNombre');
 assert.ok(s.activo);await click('#enviosCopiarNombre');
 const url=s.clipboard;
 assert.ok(url.startsWith('https://example.test/club/?v=259#nombre='));
 assert.ok(!url.includes(s.groups[0].entradas[12].codigo));
 assert.ok(!url.includes(s.groups[0].token));
 assert.ok(decodeURIComponent(find('#estadoEnviosMGK a.whatsapp').href).includes(url));
 await click('#enviosVolver');assert.match(find('#enviosNombre').textContent,/Ver enlace/);
 await click('#enviosNombre');await click('#enviosCancelarNombre');
 assert.equal(s.activo,false);assert.ok(s.enviosCalls.every(x=>x.action==='ver'));
 s.groups[0].entradas[12].utilizada=true;await click('#enviosActualizarEntrada');
 assert.equal(find('#enviosNombre'),null);owner.close();
 const target=await setup(url),panel='#mgkGrupoInvitado250';
 assert.equal(target.find('#login').hidden,true);
 assert.match(target.find(panel).textContent,/Entrada 013/);assert.doesNotMatch(target.find(panel).textContent,/Prueba original/);
 assert.equal(target.find(panel+' canvas'),null);
 target.find(panel+' input').value='  Ángela   Díaz  ';
 target.w.confirm=()=>false;await target.click(panel+' button[type=submit]');
 assert.equal(target.s.nombreCalls.length,1);
 target.w.confirm=()=>true;await target.click(panel+' button[type=submit]');
 assert.equal(target.s.nombreCalls[1].p_nombre,'Ángela Díaz');
 assert.notEqual(target.s.nombreCalls[1].p_solicitud,target.s.nombreCalls[0].p_token);
 assert.match(target.find(panel).textContent,/Nombre guardado.*Ángela Díaz.*Descargar mi entrada QR/s);
 assert.ok(target.find(panel+' canvas'));assert.equal(target.find(panel+' form'),null);
 target.close();
 const expired=await setup(url.replace(/.$/,'3'));
 assert.equal(expired.find(panel+' input'),null);assert.match(expired.find(panel).textContent,/no está disponible/);expired.close();
 console.log('OK: enlace de nombre, cancelación, comprobación y descarga por invitado');
})().catch(err=>{console.error(err);process.exit(1);});
