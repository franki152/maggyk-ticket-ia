// Formulario real con sesión y llamadas de red simuladas.
const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const html=read('index.html'),inline=html.split('<script>')[1].split('</script>')[0];
const scripts=[inline,...['locales','negocios','v15','mobile','compact'].map(name=>read(name+'.js'))].join('\n');
const wait=()=>new Promise(resolve=>setTimeout(resolve,35));

(async()=>{
 const errors=[],virtualConsole=new VirtualConsole();
 virtualConsole.on('jsdomError',e=>errors.push(e.message));
 const {window:w}=new JSDOM(html,{url:'https://example.test/?configurar=jefe',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
 try{
  Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true});
  w.URL.createObjectURL=()=>'blob:fixture';
  w.eval('('+installFixtures.toString()+')()');
  const create=w.supabase.createClient,requests=[];
  w.supabase.createClient=(...args)=>{
   const client=create(...args),rpc=client.rpc;
   client.rpc=async(name,p)=>{
    if(name!=='mgk_v15_admin'||p.p_accion!=='crear_barra')return rpc(name,p);
    const d=p.p_datos;
    requests.push(d);
    const g=JSON.parse(JSON.stringify(w.__fixture.groups[0]));
    g.nombre=g.evento.nombre=d.nombre;g.barra_libre_minutos=d.barra_libre_minutos;
    g.total=Number((d.personas*d.precio_barra_libre*(1+(d.iva_tipo||0)/100)).toFixed(2));
    g.abonado=d.anticipo;g.pendiente=g.total-g.abonado;
    g.entradas=g.entradas.slice(0,d.personas).map(t=>({...t,tipo_consumo:'barra_libre',consumiciones:0,precio:d.precio_barra_libre,barra_libre_minutos:d.barra_libre_minutos}));
    return {data:g,error:null};
   };
   return client;
  };
  w.eval(scripts);await wait();
  const el=id=>w.document.getElementById(id),form=el('formGrupo'),f=form.elements;
  const enter=(name,val)=>{
   const control=f[name];
   control.value=String(val);
   for(const event of ['input','change'])control.dispatchEvent(new w.Event(event,{bubbles:true}));
  };
  const next=()=>el('reservaSiguiente').onclick();
  const data=()=>new w.FormData(form);
  const submit=async()=>{el('generarReserva').click();await wait();};
  el('crearReservaCompacta').click();
  enter('nombre','Noche de prueba');enter('personas',3);enter('fecha','2099-12-26');enter('inicio','22:30');enter('fin','01:30');
  await next();assert.equal(form.dataset.paso,'2');
  enter('mixto',1);enter('num_copas',2);
  assert.ok(!data().has('barra_libre_minutos')&&!data().has('precio_barra_libre'));
  f.barra_libre.click();
  assert.equal(data().get('barra_libre_minutos'),'180');
  assert.equal(Number(data().get('precio_barra_libre')),55);
  for(const name of ['pc','pr','num_copas','num_bebidas','mixto','bebidasVisibles','responsable_tipo'])assert.equal(data().has(name),false,name);
  await next();assert.equal(form.dataset.paso,'3',el('estadoGeneracion').textContent);
  assert.match(el('totalGrupo').textContent,/Barra libre · 3 horas.*3 personas × 55,00.*Total: 165,00/s);
  el('reservaAnterior').click();f.barra_libre.click();
  assert.equal(data().get('mixto'),'1');assert.equal(data().get('num_copas'),'2');
  assert.equal(data().get('bebidasVisibles'),'2');
  assert.match(el('totalGrupo').textContent,/Total: 60,00/);
  f.barra_libre.click();
  enter('barra_libre_minutos',210);await next();assert.equal(form.dataset.paso,'2');
  assert.match(el('estadoGeneracion').textContent,/duración/);
  enter('barra_libre_minutos','otra');
  for(const value of ['',0,1.5,181]){
   enter('barra_libre_minutos',value);await next();assert.equal(form.dataset.paso,'2');
  }
  enter('barra_libre_minutos',135);
  for(const value of ['','-1','1.001','10000.01']){
   enter('precio_barra_libre',value);await next();assert.equal(form.dataset.paso,'2');
  }
  enter('precio_barra_libre','47.25');await next();assert.equal(form.dataset.paso,'3',el('estadoGeneracion').textContent);
  enter('iva_tipo',21);enter('anticipo',100);
  assert.match(el('totalGrupo').textContent,/2 h 15 min.*141,75.*29,77.*171,52.*Pendiente: 71,52/s);
  enter('anticipo','171.53');await submit();
  assert.equal(requests.length,0);assert.match(el('estadoGeneracion').textContent,/superar el total/);
  enter('anticipo',100);await submit();
  assert.equal(requests.length,1,el('estadoGeneracion').textContent);
  const d=requests[0];
  assert.equal(d.personas,3);assert.equal(d.barra_libre_minutos,135);assert.equal(d.precio_barra_libre,47.25);
  assert.equal(d.iva_tipo,21);assert.equal(d.anticipo,100);assert.ok(d.solicitud);
  assert.equal(w.__fixture.created.length,0,'No se ha creado una segunda oferta de consumiciones');
  assert.equal(f.barra_libre.checked,false);assert.equal(f.barra_libre_minutos.value,'180');
  assert.equal(f.precio_barra_libre.disabled,true);assert.equal(f.mixto.disabled,false);
  assert.equal(f.iva_tipo.value,'');assert.equal(f.personas.value,'1');
  assert.deepEqual(errors,[]);
  console.log('OK: barra libre, cambio de oferta, horario nocturno, IVA, anticipo y reinicio');
 }finally{w.close();}
})().catch(err=>{console.error(err);process.exit(1);});
