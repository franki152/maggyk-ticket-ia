import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"https://franki152.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-mgk-local","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:Record<string,unknown>)=>new Response(JSON.stringify(data),{status,headers});
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{message:"Método no permitido"});
 try{
 const {accion,puesto,codigo,solicitud}=await req.json();
 if(!["puerta","ropero"].includes(puesto))return reply(400,{message:"Puesto inválido"});
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const options={auth:{persistSession:false,autoRefreshToken:false}};
 const service=createClient(url,secret,options);
 if(accion==="directo"){
  if(typeof codigo!=="string"||!/^\d{6}$/.test(codigo))return reply(400,{message:"Introduce los seis números"});
  const ip=req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||req.headers.get("x-real-ip")||"origen-desconocido";
  const origen=await hash("activacion:"+secret+":"+ip);
  const {data:codes,error}=await service.rpc("mgk_canjear_directo_local",{p_puesto:puesto,p_hash:await hash(puesto+":"+codigo),p_origen:origen});
  const code=codes?.[0];
  if(error)return reply(500,{message:"No se pudo comprobar el código"});
  if(!code?.local_id)return reply(403,{message:"Código incorrecto, caducado o agotado"});
  const email="mgk-"+random()+"@example.invalid",password=random()+random().slice(0,16);
  const {data,error:creation}=await service.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{mgk_puesto:puesto,mgk_responsable:code.responsable,mgk_local:code.local_id}});
  if(creation||!data.user)return reply(500,{message:"No se pudo activar; genera otro código"});
  const id=data.user.id;
  const {error:record}=await service.from("mgk_equipos").insert({id,responsable:code.responsable,puesto,local_id:code.local_id});
  if(record){await service.auth.admin.deleteUser(id);return reply(500,{message:"No se pudo activar"});}
  const {error:emp}=await service.from("empleados").insert({id,nombre:"MAGGYK "+puesto,rol:"puerta",activo:true,local_id:code.local_id});
  if(emp){await service.from("mgk_equipos").delete().eq("id",id);await service.auth.admin.deleteUser(id);return reply(500,{message:"No se pudo activar"});}
  return reply(200,{email,password});
 }
 const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"");
 if(!token)return reply(401,{message:"Acceso de jefe necesario"});
 const expected=req.headers.get("x-mgk-local");
 const scoped=createClient(url,anon,{...options,global:{headers:{Authorization:"Bearer "+token,...(expected?{"x-mgk-local":expected}:{})}}});
 const {data:{user},error:auth}=await scoped.auth.getUser(token);
 const {data:role,error:rerr}=await scoped.rpc("mgk_rol");
 if(auth||rerr||!user||role!=="admin")return reply(403,{message:"Solo el jefe"});
 const {data:context,error:localError}=await scoped.rpc("mgk_locales",{p_accion:"listar",p_datos:{}});
 const local=context?.actual?.id;
 if(localError||!local||(expected&&expected!==local))return reply(403,{message:"El local ha cambiado. Actualiza la aplicación."});
 if(accion==="generar"){
 await service.from("mgk_codigos_equipo").delete().eq("local_id",local).lt("caduca",new Date().toISOString());
 await service.from("mgk_solicitudes_equipo").delete().eq("local_id",local).lt("caduca",new Date().toISOString());
 for(let i=0;i<100;i++){
 const codigo=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
 const {error}=await service.from("mgk_codigos_equipo").insert({hash:await hash(puesto+":"+codigo),responsable:user.id,puesto,local_id:local,caduca:new Date(Date.now()+120000).toISOString()});
 if(!error)return reply(200,{codigo});
 if(error.code!=="23505")return reply(500,{message:"No se pudo generar"});
 }
 return reply(409,{message:"No hay números disponibles"});
 }
 if(accion==="pendientes"){
 const {data,error}=await service.from("mgk_solicitudes_equipo").select("comprobacion,caduca").eq("responsable",user.id).eq("local_id",local).eq("puesto",puesto).eq("aprobada",false).gt("caduca",new Date().toISOString());
 return error?reply(500,{message:"No se pudo consultar"}):reply(200,{solicitudes:data});
 }
 if(accion==="aprobar"){
 if(typeof solicitud!=="string"||!/^[A-F0-9]{6}$/.test(solicitud))return reply(400,{message:"Verificación inválida"});
 const {data,error}=await service.from("mgk_solicitudes_equipo").update({aprobada:true}).eq("responsable",user.id).eq("local_id",local).eq("puesto",puesto).eq("comprobacion",solicitud).eq("aprobada",false).gt("caduca",new Date().toISOString()).select("comprobacion");
 return error||data?.length!==1?reply(409,{message:"Solicitud no disponible"}):reply(200,{message:"Móvil autorizado"});
 }
 if(accion==="revocar"){
 await service.from("mgk_solicitudes_equipo").delete().eq("responsable",user.id).eq("local_id",local).eq("puesto",puesto);
 const {error:codes}=await service.from("mgk_codigos_equipo").delete().eq("responsable",user.id).eq("local_id",local).eq("puesto",puesto);
 const {data:devices,error}=await service.from("mgk_equipos").select("id").eq("responsable",user.id).eq("local_id",local).eq("puesto",puesto);
 if(codes||error)return reply(500,{message:"No se pudo revocar"});
 if(devices?.length){const {error:disabled}=await service.from("empleados").update({activo:false}).eq("local_id",local).in("id",devices.map(d=>d.id));if(disabled)return reply(500,{message:"No se pudo revocar"});}
 return reply(200,{message:"Equipos de este local desactivados"});
 }
 return reply(400,{message:"Acción no válida"});
 }catch{return reply(500,{message:"No se pudo completar la operación"});}
});
