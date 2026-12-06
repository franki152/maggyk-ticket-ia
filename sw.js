// No se almacenan sesiones, datos de clientes ni respuestas de la base de datos.
// Las operaciones reales siempre necesitan una respuesta del servidor.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.mode==='navigate'&&new URL(e.request.url).origin===self.location.origin){
  e.respondWith(fetch(e.request).catch(()=>new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAGGYK</title><body style="font:18px Arial;padding:24px;background:#151020;color:white"><h1>MAGGYK</h1><p>Sin conexión. Conecta el móvil a Wi-Fi y vuelve a abrir la aplicación. No autorices entradas ni entregues prendas sin validación.</p><button onclick="location.reload()">Reintentar</button></body></html>',{headers:{'Content-Type':'text/html; charset=utf-8'},status:503})));
 }
});
