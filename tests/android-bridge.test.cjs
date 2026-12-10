/* Android JavaScript bridge contract; native signing/device tests run separately. */
const {JSDOM,VirtualConsole}=require('jsdom');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'..','android-personal/assets/native-bridge.js'),'utf8');
const nonce='isolated-native-handshake';
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
function setup(){
 const virtualConsole=new VirtualConsole();
 virtualConsole.on('jsdomError',e=>{if(!/navigation/.test(e.message))throw e;});
 const dom=new JSDOM('<body></body>',{url:'https://franki152.github.io/maggyk-ticket-ia/',runScripts:'outside-only',virtualConsole});
 const w=dom.window,packets=[],errors=[];
 const port={start(){this.started=true;},postMessage(raw){const packet=JSON.parse(raw);packets.push(packet);queueMicrotask(()=>this.onmessage({data:JSON.stringify({id:packet.id,ok:true})}));}};
 w.aviso=message=>errors.push('hidden-menu:'+message);w.alert=message=>errors.push(message);
 w.eval(source.replace('__MAGGYK_HANDSHAKE__',nonce));
 w.dispatchEvent(new w.MessageEvent('message',{data:'wrong-nonce',ports:[port]}));
 assert.equal(w.MaggykAndroid,undefined,'Unrelated messages cannot connect native bridge');
 w.dispatchEvent(new w.MessageEvent('message',{data:nonce,ports:[port]}));
 assert.equal(port.started,true);
 assert.equal(w.MaggykAndroid.version,'20.0');
 return {dom,w,packets,errors,port};
}
(async()=>{
 const {dom,w,packets,errors,port}=setup();
 const png='data:image/png;base64,iVBORw0KGgo=';
 await w.MaggykAndroid.saveFile(png,'entrada.png');
 assert.deepEqual({...packets.at(-1),id:undefined},{id:undefined,action:'save',data:png,mime:'image/png',name:'entrada.png'});
 const pdf=new w.File(['%PDF-1.4\n%%EOF'], 'tickets.pdf',{type:'application/pdf'});
 await w.MaggykAndroid.saveFile(pdf);
 assert.equal(packets.at(-1).name,'tickets.pdf');assert.equal(packets.at(-1).mime,'application/pdf');
 assert.match(packets.at(-1).data,/^data:application\/pdf;base64,/);
 assert.equal(w.navigator.canShare({text:'Tu entrada'}),true);
 assert.equal(w.navigator.canShare({files:[pdf]}),true);
 assert.equal(w.navigator.canShare({}),false);
 assert.equal(w.navigator.canShare({files:[pdf,pdf]}),false);
 assert.equal(w.navigator.canShare({files:[new w.File(['x'],'x.txt',{type:'text/plain'})]}),false);
 assert.equal(w.navigator.canShare({files:[new w.Blob([new Uint8Array(8*1024*1024+1)],{type:'image/png'})]}),false);
 await w.navigator.share({title:'MAGGYK',text:'Tu QR',url:'https://example.test/#entrada=fixture'});
 assert.equal(packets.at(-1).action,'share');assert.equal(packets.at(-1).text,'Tu QR');
 assert.equal(packets.at(-1).url,'https://example.test/#entrada=fixture');
 await w.navigator.share({files:[pdf]});assert.equal(packets.at(-1).name,'tickets.pdf');
 for(const [options,puesto] of [[undefined,undefined],[{},undefined],[{puesto:'puerta'},'puerta'],[{puesto:'ropero'},'ropero']]){
  await w.MaggykAndroid.shareApp(options);
  const expected={id:undefined,action:'shareApp'};if(puesto)expected.puesto=puesto;
  assert.deepEqual({...packets.at(-1),id:undefined},expected,'APK sharing sends only the selected staff role');
 }
 const beforeInvalid=packets.length;
 await assert.rejects(()=>w.MaggykAndroid.saveFile('data:text/html;base64,PHNjcmlwdD4=','bad.html'),/no se puede guardar/);
 await assert.rejects(()=>w.MaggykAndroid.saveFile('https://outside.test/file.png','file.png'),/no se puede guardar/);
 await assert.rejects(()=>w.MaggykAndroid.saveFile('blob:https://outside.test/id','file.png'),/no se puede guardar/);
 await assert.rejects(()=>w.MaggykAndroid.saveFile(new w.Blob(['x'],{type:'text/plain'})),/PNG o PDF/);
 const apk=new w.File(['PK\u0003\u0004'], 'untrusted.apk',{type:'application/vnd.android.package-archive'});
 assert.equal(w.navigator.canShare({files:[apk]}),false,'Generic sharing never accepts arbitrary APK files');
 await assert.rejects(()=>w.navigator.share({files:[apk]}),/no se puede compartir/);
 await assert.rejects(()=>w.MaggykAndroid.saveFile(apk),/PNG o PDF/);
 await assert.rejects(()=>w.MaggykAndroid.saveFile('data:application/vnd.android.package-archive;base64,UEsDBA==','untrusted.apk'),/no se puede guardar/);
 for(const invalid of [null,[],true,42,'puerta',{puesto:'admin'},{puesto:'jefe'},{puesto:'Puerta'},{puesto:null},{url:'https://outside.test/app.apk'},{path:'/private/file.apk'},{puesto:'puerta',data:'UEsDBA=='}]){
  await assert.rejects(()=>w.MaggykAndroid.shareApp(invalid),/Solo se puede elegir|Elige puerta o ropero/);
 }
 assert.equal(packets.length,beforeInvalid,'Unsupported files never reach native bridge');
 w.fetch=async url=>({blob:async()=>new w.Blob(['PNG'],{type:'image/png'})});
 await w.MaggykAndroid.saveFile('blob:https://franki152.github.io/fixture','blob.png');
 assert.equal(packets.at(-1).name,'blob.png');
 const detached=w.document.createElement('a');detached.href=png;detached.download='detached.png';detached.click();await tick();
 assert.equal(packets.at(-1).name,'detached.png','Detached app download links use native save');
 const anchor=w.document.createElement('a');anchor.href=png;anchor.download='public-ticket.png';anchor.innerHTML='<span>Guardar entrada</span>';w.document.body.append(anchor);
 const physical=new w.MouseEvent('click',{bubbles:true,cancelable:true});anchor.firstElementChild.dispatchEvent(physical);await tick();
 assert.equal(physical.defaultPrevented,true);assert.equal(packets.at(-1).name,'public-ticket.png');
 await w.MaggykAndroid.print();assert.equal(packets.at(-1).action,'print');
 w.print();await tick();assert.equal(packets.at(-1).action,'print');
 const originalPost=port.postMessage;
 port.postMessage=function(raw){const p=JSON.parse(raw);queueMicrotask(()=>this.onmessage({data:JSON.stringify({id:p.id,ok:false,error:'Cancelado',name:'AbortError'})}));};
 await assert.rejects(()=>w.navigator.share({text:'QR'}),e=>e.name==='AbortError');
 await assert.rejects(()=>w.MaggykAndroid.shareApp({puesto:'puerta'}),e=>e.name==='AbortError','APK chooser cancellation is preserved');
 detached.click();await tick();assert.deepEqual(errors,[],'User cancellation is not shown as failure');
 port.postMessage=function(raw){const p=JSON.parse(raw);queueMicrotask(()=>this.onmessage({data:JSON.stringify({id:p.id,ok:false,error:'No se pudo guardar',name:'Error'})}));};
 detached.click();await tick();
 assert.deepEqual(errors,['No se pudo guardar'],'Save failures are visible even when staff menu is hidden');errors.length=0;
 port.postMessage=function(){throw Error('Channel unavailable');};
 await assert.rejects(()=>w.MaggykAndroid.print(),/Channel unavailable/);
 port.postMessage=originalPost;
 assert.deepEqual(errors,[]);
 dom.window.close();
 console.log('OK: Android V20 bridge handshake, PNG/PDF save, download links, own-APK sharing, role restrictions, print and cancellation');
})().catch(error=>{console.error(error);process.exit(1);});
