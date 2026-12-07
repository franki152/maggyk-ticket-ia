import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"https://franki152.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,data:Record<string,unknown>)=>new Response(JSON.stringify(data),{status,headers});
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{message:"Método no permitido"});
 try{
 const {accion,puesto,codigo}=await req.json();
 if(!["puerta","ropero"].includes(puesto))return reply(400,{message:"Puesto inválido"});
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const options={auth:{persistSession:false,autoRefreshToken:false}};
 const service=createClient(url,secret,options);
 if(accion==="activar"){
  if(typeof codigo!=="string"||!/^[a-f0-9]{48}$/.test(codigo))return reply(400,{message:"Código inválido"});
  const {data:code,error}=await service.from("mgk_codigos_equipo").delete().eq("hash",await hash(codigo)).eq("puesto",puesto).gt("caduca",new Date().toISOString()).select("responsable").maybeSingle();
  if(error||!code)return reply(403,{message:"Código caducado o ya utilizado"});
  const email="mgk-"+random()+"@example.invalid",password=random()+random().slice(0,16);
  const {data,error:creation}=await service.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{mgk_puesto:puesto,mgk_responsable:code.responsable}});
  if(creation||!data.user)return reply(500,{message:"No se pudo activar; genera otro código"});
  const id=data.user.id;
  const {error:record}=await service.from("mgk_equipos").insert({id,responsable:code.responsable,puesto});
  if(record){await service.auth.admin.deleteUser(id);return reply(500,{message:"No se pudo activar"});}
  const {error:emp}=await service.from("empleados").insert({id,nombre:"MAGGYK "+puesto,rol:"puerta",activo:true});
  if(emp){await service.from("mgk_equipos").delete().eq("id",id);await service.auth.admin.deleteUser(id);return reply(500,{message:"No se pudo activar"});}
  return reply(200,{email,password});
 }
 const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"");
 if(!token)return reply(401,{message:"Acceso de jefe necesario"});
 const scoped=createClient(url,anon,{...options,global:{headers:{Authorization:"Bearer "+token}}});
 const {data:{user},error:auth}=await scoped.auth.getUser(token);
 const {data:role,error:rerr}=await scoped.rpc("mgk_rol");
 if(auth||rerr||!user||role!=="admin")return reply(403,{message:"Solo el jefe"});
 if(accion==="generar"){
 const codigo=random();
 const {error}=await service.from("mgk_codigos_equipo").insert({hash:await hash(codigo),responsable:user.id,puesto,caduca:new Date(Date.now()+15*60*1000).toISOString()});
 return error?reply(500,{message:"No se pudo generar"}):reply(200,{codigo});
 }
 if(accion==="revocar"){
 const {error:codes}=await service.from("mgk_codigos_equipo").delete().eq("responsable",user.id).eq("puesto",puesto);
 const {data:devices,error}=await service.from("mgk_equipos").select("id").eq("responsable",user.id).eq("puesto",puesto);
 if(codes||error)return reply(500,{message:"No se pudo revocar"});
 if(devices?.length){const {error:disabled}=await service.from("empleados").update({activo:false}).in("id",devices.map(d=>d.id));if(disabled)return reply(500,{message:"No se pudo revocar"});}
 return reply(200,{message:"Equipos desactivados"});
 }
 return reply(400,{message:"Acción no válida"});
 }catch{return reply(500,{message:"No se pudo completar la operación"});}
});
