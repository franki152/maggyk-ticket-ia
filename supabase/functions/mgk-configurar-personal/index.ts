import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const origin="https://franki152.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,message:string)=>new Response(JSON.stringify({message}),{status,headers});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"Método no permitido");
 try{
  const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"");
  if(!token)return reply(401,"Inicia sesión como jefe");
  const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_ANON_KEY")!,secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const scoped=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await scoped.auth.getUser(token);
  const {data:role,error:roleError}=await scoped.rpc("mgk_rol");
  if(authError||roleError||!user?.email||role!=="admin")return reply(403,"Solo el jefe puede configurar personal");
  const {puesto,password}=await req.json();
  if(!["puerta","ropero"].includes(puesto)||typeof password!=="string"||password.length<12||password.length>72)return reply(400,"Elige una contraseña de 12 a 72 caracteres");
  const email=user.email.trim().toLowerCase();
  const at=email.lastIndexOf("@");
  if(at<1||email.slice(at+1)!=="gmail.com")return reply(400,"Esta configuración requiere una cuenta Gmail");
  const alias=email.slice(0,at)+"+maggyk-"+puesto+email.slice(at);
  const service=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await service.auth.admin.createUser({email:alias,password,email_confirm:true,app_metadata:{mgk_puesto:puesto,mgk_responsable:user.id}});
  if(error||!data.user)return reply(409,"No se pudo crear la cuenta; puede estar ya configurada. No se ha cambiado ninguna contraseña existente.");
  const {error:employeeError}=await service.from("empleados").insert({id:data.user.id,nombre:"MAGGYK "+puesto,rol:"puerta",activo:true});
  if(employeeError){await service.auth.admin.deleteUser(data.user.id);return reply(500,"No se pudo activar el puesto");}
  return reply(200,"Puesto configurado. Usa tu correo habitual y la nueva contraseña en su APK.");
 }catch{return reply(500,"No se pudo completar la configuración");}
});
