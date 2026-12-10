import { createClient } from "npm:@supabase/supabase-js@2.89.0";

const headers = {
  "Access-Control-Allow-Origin": "https://franki152.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-mgk-local",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (status: number, data: Record<string, unknown>) =>
  new Response(JSON.stringify(data), { status, headers });
const denied = () => reply(401, { message: "No se pudo iniciar sesión. Revisa el código y la contraseña o espera un momento." });
const hash = async (value: string) => Array.from(
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
  x => x.toString(16).padStart(2, "0"),
).join("");

// The business code is an alternative account identifier, never a password.
// Auth verifies the original password and supplies the real session.
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { message: "Método no permitido" });
  try {
    const body = await req.text();
    if (body.length > 4096) return denied();
    let input: { codigo?: unknown; password?: unknown };
    try { input = JSON.parse(body); } catch { return denied(); }
    if (!input || typeof input.codigo !== "string" || typeof input.password !== "string") return denied();
    const codigo = input.codigo.trim().toUpperCase(), password = input.password;
    if (!/^MGK-[0-9A-F]{4}(?:-[0-9A-F]{4}){3}$/.test(codigo) || !password || new TextEncoder().encode(password).length > 1024) return denied();

    const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
    const service = createClient(url, secret, options);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "origen-desconocido";
    const origen = await hash("acceso-negocio:" + secret + ":" + ip.slice(0, 256));
    const { data: accounts, error: lookupError } = await service.rpc("mgk_negocio_resolver_codigo", { p_codigo: codigo, p_origen: origen });
    const account = accounts?.[0];
    if (lookupError || !account?.correo || !account?.usuario) return denied();

    const auth = createClient(url, anon, options);
    const { data, error } = await auth.auth.signInWithPassword({ email: account.correo, password });
    if (error || !data?.session || data.user?.id !== account.usuario || !data.user?.email_confirmed_at) return denied();
    await service.rpc("mgk_negocio_acceso_resultado", { p_origen: origen, p_exito: true, p_usuario: account.usuario });
    const { access_token, refresh_token, expires_at, expires_in, token_type } = data.session;
    return reply(200, { session: { access_token, refresh_token, expires_at, expires_in, token_type } });
  } catch {
    return reply(503, { message: "No se pudo comprobar el acceso. Inténtalo más tarde." });
  }
});
