import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"https://franki152.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-mgk-local","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,message:string)=>new Response(JSON.stringify({message}),{status,headers});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"Método no permitido");
 try{
  const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"");
  if(!token)return reply(401,"Inicia sesión como jefe");
  const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_ANON_KEY")!;
  const expected=req.headers.get("x-mgk-local");
  const scoped=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token,...(expected?{"x-mgk-local":expected}:{})}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await scoped.auth.getUser(token);
  const {data:role,error:roleError}=await scoped.rpc("mgk_rol");
  if(authError||roleError||!user||role!=="admin")return reply(403,"Solo el jefe puede configurar personal");
  const {puesto,password}=await req.json();
  if(!["puerta","ropero"].includes(puesto)||typeof password!=="string"||password.length<12||new TextEncoder().encode(password).length>72)return reply(400,"Usa al menos 12 caracteres. Si es demasiado larga, reduce la contraseña.");
  const {data,error}=await scoped.rpc("mgk_clave_puesto",{p_accion:"establecer",p_puesto:puesto,p_clave:password});
  if(error)return reply(409,"No se pudo guardar. Comprueba el local seleccionado y vuelve a intentarlo.");
  return reply(200,data.message);
 }catch{return reply(500,"No se pudo completar la configuración");}
});
