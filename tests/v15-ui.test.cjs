const {JSDOM}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'..');
const html=fs.readFileSync(root+'/index.html','utf8'),js=fs.readFileSync(root+'/v15.js','utf8');
const inline=html.split('<script>')[1].split('</script>')[0];
const E='00000000-0000-4000-8000-000000000010',G='00000000-0000-4000-8000-000000000011',T='00000000-0000-4000-8000-000000000012',I='00000000-0000-4000-8000-000000000013';
const delay=()=>new Promise(r=>setTimeout(r,30));
let entrada={id:I,cliente:'Prueba · 001',precio:25,pagada:false,consumiciones:2,ropero:false,invitacion:T,envio:'pendiente',utilizada:false,anulada:false};
let grupo={id:G,token:G,nombre:'Prueba',total:50,abonado:25,pendiente:25,evento:{id:E,nombre:'Evento aislado',fecha:'2026-12-12T19:00:00Z'},entradas:[entrada]};
function setup(hash=''){
 const dom=new JSDOM(html,{url:'https://example.test/'+hash,runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 w.confirm=()=>true;
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
 w.qrcode=()=>({addData(){},make(){},getModuleCount(){return 21},isDark(){return false}});
 w.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{}}}),onAuthStateChange:()=>{},signOut:async()=>({})},rpc:async(n,p)=>{
  let data;
  if(n==='mgk_v15_admin'){
   if(p.p_accion==='pagar'){grupo.pendiente=0;grupo.abonado=50;entrada.pagada=true;data=grupo;}else data=[grupo];
  }else if(n==='mgk_v15_reparto'){
   if(p.p_accion==='asignar'){entrada.envio='preparado';entrada.invitado=p.p_datos.nombre;entrada.telefono=p.p_datos.telefono;}
   if(p.p_accion==='confirmar')entrada.envio='confirmado';
   data=grupo;
  }else data=n==='mgk_rol'?'admin':n==='mgk_eventos_puerta'?[{id:E,nombre:'Evento aislado',fecha:'2026-12-12T19:00:00Z'}]:n==='mgk_v15_aforo'?{aforo:50,emitidas:2,accesos:0}:n==='mgk_validar'?{estado:grupo.pendiente?'PENDIENTE_PAGO':'VALIDA',cliente:'Prueba',grupo:'Prueba',pendiente:grupo.pendiente}:n==='mgk_v15_ticket'?{...entrada,codigo:I,evento:grupo.evento}:null;
  return {data,error:null};
 }} )};
 w.eval(inline+'\n'+js);
 return dom;
}
(async()=>{
 const d=setup();const w=d.window,doc=w.document;await delay();
 assert.equal(doc.querySelector('#menu').hidden,false);
 doc.querySelector('#abrirGrupo').click();await delay();
 assert.match(doc.querySelector('#v15Reservas').textContent,/PENDIENTE/);
 assert.match(doc.querySelector('#v15Reservas').textContent,/Confirmar pago recibido/);
 doc.querySelector('#modoPuerta').click();
 doc.querySelector('#codigo').value=I;
 doc.querySelector('#validar').dispatchEvent(new w.Event('submit',{cancelable:true}));await delay();
 assert.match(doc.querySelector('#v15Puerta').textContent,/NO DEJAR PASAR/);
 d.window.close();
 const d2=setup('#grupo='+G);await delay();
 const p=d2.window.document.querySelector('main.panel');
 assert.match(p.textContent,/0 de 1 envíos confirmados/);
 p.querySelector('input[placeholder="Nombre del invitado"]').value='Invitado';
 p.querySelector('input[type=tel]').value='600000000';
 [...p.querySelectorAll('button')].find(b=>b.textContent==='Guardar asignación').click();await delay();
 assert.match(p.textContent,/ENVÍO PREPARADO/);
 [...p.querySelectorAll('button')].find(b=>b.textContent==='Confirmar que ya la he enviado').click();await delay();
 assert.match(p.textContent,/1 de 1 envíos confirmados/);
 d2.window.close();
 const d3=setup('#entrada='+T);await delay();
 assert.match(d3.window.document.querySelector('main.panel').textContent,/PAGO PENDIENTE/);
 assert.ok(d3.window.document.querySelector('main.panel img'));
 d3.window.close();
 console.log('OK: interfaz DOM de administración, puerta, reparto y tarjeta QR (API y canvas de prueba)');
})().catch(e=>{console.error(e);process.exit(1)});
