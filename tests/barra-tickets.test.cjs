// Simulación local de la inscripción, la descarga y la impresión. Sin reservas reales.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
const html=read('index.html');
const scripts=[html.split('<script>')[1].split('</script>')[0],...['locales','negocios','recepcion','v15','grupo-link'].map(f=>read(f+'.js'))].join('\n');
const token='00000000-0000-4000-8000-000000000022';
const ticket={id:'00000000-0000-4000-8000-000000000333',codigo:'00000000-0000-4000-8000-000000000222',
 numero_paquete:13,invitado:'Prueba',tipo_consumo:'barra_libre',consumiciones:0,barra_libre_minutos:180,precio:55};
const evento={nombre:'Grupo de prueba',fecha:'2099-12-30T22:00:00Z',local_nombre:'MAGGYK'};
const reserva={nombre:evento.nombre,evento,entradas:[{...ticket,numero_paquete:12,anulada:true},ticket]};
const wait=()=>new Promise(r=>setImmediate(r));

async function setup(t,hash='#grupo-link='+token,datosGrupo={}){
 const errors=[],virtualConsole=new VirtualConsole();
 virtualConsole.on('jsdomError',e=>errors.push(e.message));
 const {window:w}=new JSDOM(html,{url:'https://example.test/'+hash,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
 t.after(()=>{w.close();assert.deepEqual(errors,[]);});
 Object.assign(w,{Headers,Request,Response,scrollTo(){},confirm:()=>true});
 w.URL.createObjectURL=()=>'blob:fixture';w.URL.revokeObjectURL=()=>{};
 w.HTMLAnchorElement.prototype.click=()=>{};
 const words=[],codes=[],calls=[];
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),fillText:s=>words.push(s)},{get:(t,k)=>t[k]??(()=>{})});
 w.HTMLCanvasElement.prototype.getContext=()=>ctx;
 w.HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/png;base64,AA==';
 w.eval('('+installFixtures.toString()+')()');
 const qr=w.qrcode;
 w.qrcode=()=>({...qr(),addData:s=>codes.push(s)});
 const create=w.supabase.createClient;
 w.supabase.createClient=(...args)=>{
  const client=create(...args),prev=client.rpc;
  client.rpc=async(name,p)=>{
   if(name==='mgk_nombre_original_v260')return {data:{estado:'sin_cambio'}};
   if(name!=='mgk_grupo253_publico')return prev(name,p);
   calls.push(p);
   const data={...evento,estado:'disponible',cupo:20,disponibles:3,abierto:true,barra_libre_minutos:180,tipos:[{tipo:'bebidas',consumiciones:0}],...datosGrupo};
   if(p.p_accion==='aceptar'){
    data.estado='aceptada';
    data.ticket={tipo:'bebidas',tipo_consumo:'barra_libre',barra_libre_minutos:180,consumiciones:0,numero:13,nombre:p.p_nombre,codigo:ticket.codigo};
   }
   return {data};
  };
  return client;
 };
 w.eval(scripts);await wait();
 return {w,words,codes,calls,doc:w.document};
}

test('El enlace único muestra duración antes de aceptar y mantiene el QR asignado, sin importes',async t=>{
 const {w,words,codes,calls,doc}=await setup(t);
 const f=doc.querySelector('#mgkGrupoInvitado250 form');
 assert.match(f.textContent,/BARRA LIBRE · 3 horas/);
 assert.equal(f.querySelector('select'),null);
 f.querySelector('input').value='Invitada';f.querySelector('button').click();await wait();
 assert.equal(calls[1].p_tipo,'bebidas:0');
 assert.equal(calls[1].p_secreto,calls[0].p_secreto);
 assert.match(doc.querySelector('#mgkGrupoInvitado250 canvas').getAttribute('aria-label'),/BARRA LIBRE · 3 horas/);
 assert.deepEqual(codes,[ticket.codigo]);
 assert.ok(words.includes('BARRA LIBRE'));assert.ok(words.includes('Duración: 3 horas'));
 assert.ok(words.includes('Entrada 013 · Invitada'));
 assert.doesNotMatch(words.join(' '),/55|€|Sin consumición|0 CONSUMICIONES/);
 words.length=0;
 w.mgkPintarTicket250(doc.createElement('canvas'),{codigo:ticket.codigo,consumiciones:2,tipo:'copas'});
 assert.ok(words.includes('2 copas'));assert.ok(!words.includes('BARRA LIBRE'));
});

test('El QR individual muestra las horas y los minutos. Los datos del enlace heredado no acreditan barra libre',async t=>{
 const {w,words,codes}=await setup(t,'#entradas='+encodeURIComponent(JSON.stringify([{...ticket,evento}])));
 assert.ok(!words.includes('BARRA LIBRE'));words.length=codes.length=0;
 assert.deepEqual([0,60,30,90].map(w.duracionBarraMGK),['','1 hora','30 min','1 h 30 min']);
 w.dibujarEntrada({...ticket,barra_libre_minutos:90},evento);
 assert.ok(words.includes('Duración: 1 h 30 min'));assert.ok(words.includes('BARRA LIBRE'));
 assert.deepEqual(codes,[ticket.codigo]);assert.doesNotMatch(words.join(' '),/55|€|0 CONSUMICIONES/);
});

test('Una acreditación por persona, sin cupones, sin acceso impreso y con ropero opcional',async t=>{
 const {w,doc}=await setup(t,'?configurar=jefe');
 const items=w.consumosParaImprimirMGK(reserva);
 assert.equal(items.length,1);
 const tiras=w.valesV16(items);
 assert.equal(tiras[0].n,0);
 const pdf=w.pdfValesV16(tiras);
 assert.match(pdf,/ENTRADA 013\)/);assert.equal(pdf.match(/BARRA LIBRE/g).length,1);
 assert.match(pdf,/3 horas/);assert.match(pdf,/Inicio: 23:00/);
 assert.doesNotMatch(pdf,/ENTRADA 012|Entregar en barra|CONSUMICI|1 COPA|Infinity|NaN|000000000222/);
 assert.equal(pdf.match(/\(ROPERO\)/g).length,2);
 const ropa=w.pdfValesV16(w.valesV16(items,'ropero'));
 assert.doesNotMatch(ropa,/BARRA LIBRE/);assert.equal(ropa.match(/\(ROPERO\)/g).length,2);
 const solo=w.pdfValesV16(w.valesV16(items,'consumos'));
 assert.match(solo,/BARRA LIBRE/);assert.doesNotMatch(solo,/ROPERO/);
 assert.equal(w.pdfValesV16(Array(7).fill(tiras[0])).match(/\/Type \/Page /g).length,2);
 w.imprimirConsumosV15(reserva,'pdf',13,1,'completo');
 assert.match(doc.querySelector('#impresion .pase-barra').textContent,/BARRA LIBRE.*3 horas/);
 assert.equal(doc.querySelectorAll('#impresion .ropa').length,2);
 assert.equal(doc.querySelectorAll('#impresion .cupon,#impresion canvas,#impresion img').length,0);
});

test('Puerta muestra duración, horario y pago. Solo entrega el pase con pago confirmado y sin caducar',async t=>{
 const {w}=await setup(t,'?configurar=jefe');
 const info={tipo_consumo:'barra_libre',barra_libre_minutos:180,barra_horario:'23:00–02:00',barra_estado:'activa',pago_confirmado:true,pendiente:0,restantes:null};
 const valido=w.valesPuertaMGK(info);
 assert.equal(valido.dataset.estado,'entregar');
 assert.match(valido.textContent,/BARRA LIBRE · 3 horas.*23:00–02:00.*ENTREGAR PASE/);
 assert.doesNotMatch(valido.textContent,/SIN CONSUMICIONES|ENTREGAR VALES/);
 for(const cambio of [{pendiente:100},{pago_confirmado:false},{barra_estado:'finalizada'}]){
  const bloqueado=w.valesPuertaMGK({...info,...cambio});
  assert.equal(bloqueado.dataset.estado,'retener');
  assert.match(bloqueado.textContent,/NO ENTREGAR PASE|FINALIZADA/);
 }
});

test('El enlace, la etiqueta accesible y la imagen del QR indican la misma hora de Madrid',async t=>{
 const {doc,words,codes}=await setup(t,undefined,{fecha:'2027-01-01T00:00:00Z',disponibles:1});
 const panel=doc.querySelector('#mgkGrupoInvitado250');
 const fecha='1 de enero de 2027 a la 1:00';
 assert.ok(panel.textContent.includes(fecha));
 assert.ok(panel.textContent.includes('1 plaza pendiente de aceptar'));
 panel.querySelector('form input').value='Invitada';panel.querySelector('form button').click();await wait();
 assert.ok(panel.querySelector('canvas').getAttribute('aria-label').includes(fecha));
 assert.ok(words.includes(fecha));
 assert.deepEqual(codes,[ticket.codigo]);
});

test('El artículo de la hora solo cambia a la una, con las mismas claves de acceso',async t=>{
 const {w,doc,words,codes}=await setup(t,'?configurar=jefe');
 const canvas=doc.createElement('canvas');
 for(const [fecha,esperada] of [
  ['2026-12-31T23:00:00Z','1 de enero de 2027 a las 00:00'],
  ['2027-01-01T00:00:00Z','1 de enero de 2027 a la 1:00'],
  ['2027-01-01T00:30:00Z','1 de enero de 2027 a la 1:30'],
  ['2027-01-01T01:00:00Z','1 de enero de 2027 a las 02:00'],
  ['2027-01-01T10:00:00Z','1 de enero de 2027 a las 11:00'],
  ['2027-01-01T12:00:00Z','1 de enero de 2027 a las 13:00'],
  ['2027-06-30T23:15:00Z','1 de julio de 2027 a la 1:15']
 ]){
  for(const extra of [{barra_libre_minutos:180},{tipo:'copas',consumiciones:1},{venta:true,precio:15,consumiciones:1}]){
   words.length=codes.length=0;
   w.mgkPintarTicket250(canvas,{codigo:ticket.codigo,fecha,...extra});
   assert.ok(words.includes(esperada),words.join(' '));
   assert.deepEqual(codes,[ticket.codigo]);
  }
 }
 for(const [tipo_consumo,rotulo] of [['copas','1 COPA'],['bebidas','1 CONSUMICIÓN']]){
  words.length=codes.length=0;
  w.dibujarEntrada({...ticket,tipo_consumo,consumiciones:1,barra_libre_minutos:null},evento);
  assert.ok(words.includes('ENTRADA · '+rotulo),words.join(' '));
  assert.deepEqual(codes,[ticket.codigo]);
 }
});
