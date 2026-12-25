// Formulario real con sesión y llamadas de red simuladas.
const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {installFixtures}=require('./compact-browser-fixtures.cjs');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const html=read('index.html'),inline=html.split('<script>')[1].split('</script>')[0];
const scripts=[inline,...['locales','negocios','v15','mobile','compact','ventas'].map(name=>read(name+'.js'))].join('\n');
const wait=()=>new Promise(resolve=>setTimeout(resolve,35));

(async()=>{
 const errors=[],virtualConsole=new VirtualConsole();
 virtualConsole.on('jsdomError',e=>errors.push(e.message));
 const {window:w}=new JSDOM(html,{url:'https://example.test/?configurar=jefe',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
 try{
  Object.assign(w,{Headers,Request,Response,fetch:async()=>({ok:true,json:async()=>({})}),scrollTo(){},confirm:()=>true});
  w.URL.createObjectURL=()=>'blob:fixture';
  w.eval('('+installFixtures.toString()+')()');
  const create=w.supabase.createClient,requests=[],ventas=[];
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
   client.from=()=>({
    select(){return this},eq(){return this},order(){return this},
    async range(){return {data:[]}},
    async maybeSingle(){return {data:null}},
    async insert(row){ventas.push(row);return {error:{message:'Interrupción simulada'}}}
   });
   return client;
  };
  w.eval(scripts);await wait();
  // El navegador puede estar en cualquier zona. Madrid usa la segunda 02:30
  // en octubre y desplaza la 02:30 inexistente a las 03:30 en marzo.
  const {instanteMadridMGK:instante,minutosEventoMGK:minutos}=w;
  assert.equal(instante('2027-01-01','01:00').toISOString(),'2027-01-01T00:00:00.000Z');
  assert.equal(instante('2027-07-01','01:00:15').toISOString(),'2027-06-30T23:00:15.000Z');
  assert.equal(instante('2027-10-31','02:30').toISOString(),'2027-10-31T01:30:00.000Z');
  assert.equal(instante('2027-03-28','02:30').toISOString(),'2027-03-28T01:30:00.000Z');
  assert.ok(Number.isNaN(instante('2027-02-29','01:00').getTime()));
  assert.ok(Number.isNaN(minutos('24:00','01:00','2027-06-01')));
  assert.equal(minutos('01:00','04:00','2027-03-28'),120);
  assert.ok(Number.isNaN(minutos('02:30','04:00','2027-03-28')));
  assert.ok(Number.isNaN(minutos('23:30','02:30','2027-03-27')));
  assert.equal(minutos('01:00','04:00','2027-10-31'),240);
  assert.equal(minutos('23:30','04:00','2027-03-27'),210);
  assert.equal(minutos('23:30','04:00','2027-10-30'),330);
  assert.equal(minutos('01:00','01:00','2027-10-31'),1500);
  assert.equal(minutos('23:30','01:00','2027-12-31'),90);
  assert.equal(minutos('23:30','01:00'),90);
  assert.throws(()=>w.instanteFormularioMGK('2027-03-28T02:30'),/No existe en Madrid/);
  const primerInstante='2027-10-31T00:30:00.000Z';
  assert.equal(w.fechaFormularioMGK(primerInstante),'2027-10-31T02:30');
  assert.equal(w.instanteFormularioMGK('2027-10-31T02:30',primerInstante).toISOString(),primerInstante);
  assert.equal(w.instanteFormularioMGK('2027-10-31T02:30').toISOString(),'2027-10-31T01:30:00.000Z');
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
  const ayuda=form.querySelector('.mgk-barra-horario');
  assert.match(ayuda.textContent,/^Desde las 22:30 /);
  enter('inicio','01:30');enter('fin','05:00');
  assert.match(ayuda.textContent,/^Desde la 1:30 /);
  enter('fecha','2027-03-28');enter('inicio','01:00');enter('fin','04:00');
  assert.match(ayuda.textContent,/duración del evento \(2 horas\)/);
  await next();assert.equal(form.dataset.paso,'2');
  enter('fecha','2027-10-31');enter('barra_libre_minutos',240);
  assert.match(ayuda.textContent,/Desde la 1:00 durante 4 horas/);
  await next();assert.equal(form.dataset.paso,'3');
  el('reservaAnterior').click();
  enter('fecha','2099-12-26');enter('inicio','22:30');enter('fin','01:30');enter('barra_libre_minutos',180);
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
  // La venta directa y un reintento tras perder la conexión conservan la hora y el identificador.
  const tab=el('modoVentas249');
  tab.click();await wait();
  const venta=el('ventas249').querySelector('input[type=datetime-local]').form,campos=venta.elements;
  campos.nombre.value='Prueba Madrid';campos.inicio.value='2099-01-01T01:00';campos.fin.value='2099-01-01T05:30';
  await venta.onsubmit(new w.Event('submit'));
  assert.equal(ventas.length,1);
  assert.equal(ventas[0].fecha,'2099-01-01T00:00:00.000Z');
  assert.equal(ventas[0].fecha_fin,'2099-01-01T04:30:00.000Z');
  assert.equal(w.fechaEntradaMGK(ventas[0].fecha),'1 de enero de 2099 a la 1:00');
  campos.inicio.value='';campos.fin.value='';
  tab.click();await wait();
  assert.equal(campos.inicio.value,'2099-01-01T01:00');assert.equal(campos.fin.value,'2099-01-01T05:30');
  await venta.onsubmit(new w.Event('submit'));
  assert.equal(ventas.length,2);
  assert.deepEqual(ventas[0],ventas[1]);
  assert.deepEqual(errors,[]);
  console.log('OK: barra libre, cambio de oferta, horario nocturno, IVA, anticipo y reinicio');
 }finally{w.close();}
})().catch(err=>{console.error(err);process.exit(1);});
