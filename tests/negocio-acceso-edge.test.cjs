const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {stripTypeScriptTypes} = require('node:module');
const {webcrypto} = require('node:crypto');

const code = 'MGK-1234-ABCD-5678-EF90';
const owner = '11111111-2222-4333-8444-555555555555';
const session = {access_token:'test-access',refresh_token:'test-refresh',expires_at:123456,expires_in:3600,token_type:'bearer',user:{email:'private@example.invalid'}};
const source = stripTypeScriptTypes(fs.readFileSync('supabase/functions/mgk-acceso-negocio/index.ts','utf8').replace(/^import .*;\s*/m,''));

function fixture(settings={}){
 let handler;
 const calls=[];
 const env={SUPABASE_URL:'https://example.invalid',SUPABASE_ANON_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'server-secret-test'};
 const service={rpc:async(name,args)=>{
  calls.push({type:'rpc',name,args});
  if(name==='mgk_negocio_resolver_codigo')return settings.lookupError?{error:{message:'private db error'}}:{data:settings.unknown?[]:[{usuario:owner,correo:'private@example.invalid'}]};
  return {data:true};
 }};
 const auth={auth:{signInWithPassword:async args=>{
  calls.push({type:'auth',args});
  if(settings.authError)return {error:{message:'private auth error'}};
  return {data:{session,user:{id:settings.wrongUser?'someone-else':owner,email_confirmed_at:settings.unconfirmed?null:'2026-12-10'}}};
 }}};
 vm.runInNewContext(source,{Response,TextEncoder,crypto:webcrypto,Deno:{serve:fn=>{handler=fn;},env:{get:k=>env[k]}},createClient:(_url,key)=>key===env.SUPABASE_SERVICE_ROLE_KEY?service:auth});
 return {calls,send:async(body,method='POST')=>handler(new Request('https://example.invalid/functions/v1/mgk-acceso-negocio',{method,headers:{'x-forwarded-for':'192.0.2.1','content-type':'application/json'},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}))};
}
(async()=>{
 for(const bad of [{codigo:code,password:''},{codigo:'123456',password:'password'},null,'broken json',{codigo:code,password:'x'.repeat(4097)}]){
  const f=fixture(),r=await f.send(bad);assert.equal(r.status,401);assert.equal(f.calls.length,0);
 }
 const preflight=fixture();assert.equal((await preflight.send(null,'OPTIONS')).status,204);assert.equal(preflight.calls.length,0);
 assert.equal((await fixture().send(null,'GET')).status,405);
 for(const options of [{unknown:true},{lookupError:true},{authError:true},{unconfirmed:true},{wrongUser:true}]){
  const f=fixture(options),r=await f.send({codigo:code,password:'original-password'});
  assert.equal(r.status,401);const body=await r.text();assert(!body.includes('private@'));assert(!body.includes('test-access'));
  assert(!f.calls.some(c=>c.name==='mgk_negocio_acceso_resultado'));
  if(options.unknown||options.lookupError)assert(!f.calls.some(c=>c.type==='auth'));
 }
 const ok=fixture(),r=await ok.send({codigo:code.toLowerCase(),password:'original-password'});
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
 const body=await r.json();assert.deepEqual(Object.keys(body),['session']);assert.equal(body.session.access_token,'test-access');assert(!('user' in body.session));
 const lookup=ok.calls.find(c=>c.name==='mgk_negocio_resolver_codigo');assert.equal(lookup.args.p_codigo,code);assert.match(lookup.args.p_origen,/^[a-f0-9]{64}$/);assert(!lookup.args.p_origen.includes('192.0.2.1'));
 const login=ok.calls.find(c=>c.type==='auth');assert.equal(login.args.email,'private@example.invalid');assert.equal(login.args.password,'original-password');
 const success=ok.calls.find(c=>c.name==='mgk_negocio_acceso_resultado');assert.equal(success.args.p_usuario,owner);assert.equal(success.args.p_exito,true);
 assert(ok.calls.indexOf(success)>ok.calls.indexOf(login));
 console.log('OK: code login requires the original password and verified owner session; uniform denial, rate-limit contract, no email or private lookup disclosure');
})().catch(e=>{console.error(e);process.exitCode=1;});
