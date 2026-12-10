package com.maggyk.ticket.personal;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Online shell. Admission, payments and venue permissions remain server-side. */
public final class MainActivity extends Activity {
    static final String HOST = "franki152.github.io", PATH = "/maggyk-ticket-ia/", ORIGIN = "https://" + HOST;
    static final int SAVE_FILE = 210, SHARE_FILE = 211, CAMERA = 212;
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private WebView web;
    private PermissionRequest pendingCamera;
    private WebMessagePort port, savePort, sharePort;
    private String saveId, shareId, shareNonce;
    private byte[] saveBytes;
    private AlertDialog connectionDialog;
    private int pageSerial;
    private String home() { return ORIGIN + PATH + AppConfig.QUERY; }
    static boolean trusted(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost())
            && (u.getPort() == -1 || u.getPort() == 443) && u.getUserInfo() == null
            && (PATH.equals(u.getPath()) || (PATH + "index.html").equals(u.getPath()));
    }
    private boolean currentTrusted() { return web != null && trusted(Uri.parse(web.getUrl() == null ? "" : web.getUrl())); }
    private boolean inside(Uri u) {
        if (!trusted(u)) return false;
        if ("full".equals(AppConfig.MODE)) return true;
        if ("personal".equals(AppConfig.MODE)) return !"jefe".equals(u.getQueryParameter("configurar")) && u.getFragment() == null;
        return "personal".equals(u.getQueryParameter("configurar")) && AppConfig.MODE.equals(u.getQueryParameter("puesto")) && u.getFragment() == null;
    }
    private boolean cameraOrigin(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost())
            && (u.getPort() == -1 || u.getPort() == 443) && u.getUserInfo() == null;
    }
    private boolean videoOnly(PermissionRequest r) {
        String[] resources = r.getResources();
        return resources.length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]);
    }
    private void resolveCamera() {
        PermissionRequest r = pendingCamera; pendingCamera = null;
        if (r == null) return;
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
            && cameraOrigin(r.getOrigin()) && currentTrusted() && videoOnly(r)) r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else r.deny();
    }
    private void toast(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }
    private void outside(Uri u) {
        if (u == null || !"https".equals(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); }
        catch (Exception ex) { toast("No hay aplicación para abrir el enlace."); }
    }
    private void closePort() { if (port != null) { try { port.close(); } catch (Exception ignored) {} port = null; } }
    private void connectionError() {
        if (isFinishing() || (connectionDialog != null && connectionDialog.isShowing())) return;
        connectionDialog = new AlertDialog.Builder(this).setTitle("No se pudo conectar")
            .setMessage("Comprueba los datos móviles o el Wi-Fi y vuelve a intentar. El acceso y el ropero necesitan conexión para comprobar cada QR.")
            .setPositiveButton("Reintentar", (d,w) -> { if(web != null) web.loadUrl(home()); })
            .setNegativeButton("Cerrar", (d,w) -> finish()).create(); connectionDialog.show();
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(Color.rgb(21,16,32)); getWindow().setNavigationBarColor(Color.rgb(21,16,32));
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(21,16,32)); root.setFitsSystemWindows(true);
        web = new WebView(this); web.setBackgroundColor(Color.rgb(21,16,32));
        root.addView(web,new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,0,1)); setContentView(root);
        WebSettings s = web.getSettings(); s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(false); s.setUserAgentString(s.getUserAgentString() + " MAGGYKAndroid/" + AppConfig.VERSION);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                if (inside(request.getUrl())) return false; outside(request.getUrl()); return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { Uri u = Uri.parse(url); if (inside(u)) return false; outside(u); return true; }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                pageSerial++; closePort(); if (pendingCamera != null) { pendingCamera.deny(); pendingCamera = null; }
            }
            @Override public void onPageFinished(WebView v, String url) { if (currentTrusted()) connectBridge(); }
            @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError e) { if (req.isForMainFrame()) connectionError(); }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest req, WebResourceResponse r) { if (req.isForMainFrame() && r.getStatusCode() >= 400) connectionError(); }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                closePort(); ((ViewGroup) view.getParent()).removeView(view); view.destroy(); web = null;
                new AlertDialog.Builder(MainActivity.this).setTitle("Volver a abrir MAGGYK")
                    .setMessage("La pantalla se ha cerrado. Puedes abrirla de nuevo; los datos confirmados siguen guardados.")
                    .setPositiveButton("Abrir", (d,w) -> recreate()).setNegativeButton("Cerrar", (d,w) -> finish()).show(); return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsAlert(WebView v, String url, String msg, JsResult result) {
                if (!trusted(Uri.parse(url))) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setTitle("MAGGYK").setMessage(msg)
                    .setPositiveButton("Aceptar", (d,w) -> result.confirm()).setOnCancelListener(d -> result.cancel()).show(); return true;
            }
            @Override public boolean onJsConfirm(WebView v, String url, String msg, JsResult result) {
                if (!trusted(Uri.parse(url))) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setTitle("MAGGYK").setMessage(msg)
                    .setPositiveButton("Confirmar", (d,w) -> result.confirm()).setNegativeButton("Cancelar", (d,w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel()).show(); return true;
            }
            @Override public boolean onJsPrompt(WebView v, String url, String msg, String value, JsPromptResult result) {
                if (!trusted(Uri.parse(url))) { result.cancel(); return true; }
                EditText input = new EditText(MainActivity.this); input.setText(value);
                new AlertDialog.Builder(MainActivity.this).setTitle("MAGGYK").setMessage(msg).setView(input)
                    .setPositiveButton("Aceptar", (d,w) -> result.confirm(input.getText().toString())).setNegativeButton("Cancelar", (d,w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel()).show(); return true;
            }
            @Override public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, android.os.Message resultMsg) {
                if (!userGesture || !currentTrusted()) return false;
                WebView popup = new WebView(MainActivity.this);
                popup.setWebViewClient(new WebViewClient() {
                    private boolean opened;
                    private void open(String url) { if (opened) return; opened = true; outside(Uri.parse(url)); popup.stopLoading(); popup.post(popup::destroy); }
                    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { open(r.getUrl().toString()); return true; }
                    @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { open(url); return true; }
                });
                ((WebView.WebViewTransport) resultMsg.obj).setWebView(popup); resultMsg.sendToTarget(); return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!cameraOrigin(request.getOrigin()) || !videoOnly(request) || !currentTrusted()) { request.deny(); return; }
                    if (pendingCamera != null) pendingCamera.deny(); pendingCamera = request;
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) resolveCamera();
                    else requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
                });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (pendingCamera == r) pendingCamera = null; }
        });
        web.setDownloadListener((url,ua,disposition,mime,length) -> {
            if (!currentTrusted()) return;
            if (url.startsWith("https://")) outside(Uri.parse(url));
            else web.evaluateJavascript("window.MaggykAndroid&&window.MaggykAndroid.saveFile(" + JSONObject.quote(url) + ", 'MAGGYK').catch(function(){})", null);
        });
        ShareFileProvider.cleanOldFiles(this); web.loadUrl(home());
    }
    private void connectBridge() {
        final int serial = pageSerial;
        try {
            String nonce = UUID.randomUUID().toString(); ByteArrayOutputStream data = new ByteArrayOutputStream();
            try (InputStream input = getAssets().open("native-bridge.js")) { byte[] b = new byte[4096]; for (int n; (n = input.read(b)) != -1;) data.write(b,0,n); }
            String script = new String(data.toByteArray(), StandardCharsets.UTF_8).replace("__MAGGYK_HANDSHAKE__",nonce);
            web.evaluateJavascript(script, ignored -> {
                if (!currentTrusted() || serial != pageSerial) return;
                closePort(); WebMessagePort[] channels = web.createWebMessageChannel(); port = channels[0];
                channels[0].setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort source, WebMessage message) { if (source == port && serial == pageSerial && currentTrusted()) handleMessage(source, message.getData()); }
                });
                web.postWebMessage(new WebMessage(nonce,new WebMessagePort[]{channels[1]}),Uri.parse(ORIGIN));
            });
        } catch (Exception e) { toast("No se pudo preparar guardar y compartir. Cierra y abre la aplicación."); }
    }
    private void reply(WebMessagePort p, String id, String error, String name) {
        if (p == null || id == null) return;
        try { JSONObject r = new JSONObject(); r.put("id",id); r.put("ok",error == null);
            if (error != null) { r.put("error",error); r.put("name",name == null ? "Error" : name); } p.postMessage(new WebMessage(r.toString()));
        } catch (Exception ignored) {}
    }
    private byte[] decodeFile(JSONObject request) throws Exception {
        String raw = request.getString("data"), mime = request.getString("mime");
        if (!("image/png".equals(mime) || "application/pdf".equals(mime))) throw new IOException("Solo se pueden guardar imágenes PNG y documentos PDF.");
        String prefix = "data:" + mime + ";base64,";
        if (!raw.startsWith(prefix) || raw.length() > MAX_BYTES * 4 / 3 + 1024) throw new IOException("El archivo no es válido o es demasiado grande.");
        byte[] bytes = Base64.decode(raw.substring(prefix.length()),Base64.DEFAULT);
        if (bytes.length == 0 || bytes.length > MAX_BYTES) throw new IOException("El archivo es demasiado grande.");
        if ("image/png".equals(mime)) {
            byte[] magic = {(byte)137,80,78,71,13,10,26,10}; if (bytes.length < 24) throw new IOException("La imagen no es válida.");
            for (int i=0;i<magic.length;i++) if (bytes[i] != magic[i]) throw new IOException("La imagen no es válida.");
        } else if (bytes.length < 5 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F' || bytes[4] != '-') throw new IOException("El PDF no es válido.");
        return bytes;
    }
    private String fileName(JSONObject request) {
        String name = request.optString("name","MAGGYK").replaceAll("[^A-Za-z0-9._-]","_");
        if (name.length() > 90) name = name.substring(0,90); if (name.isEmpty() || name.startsWith(".")) name = "MAGGYK";
        String ext = "application/pdf".equals(request.optString("mime")) ? ".pdf" : ".png";
        if (name.toLowerCase(java.util.Locale.ROOT).endsWith(ext)) name = name.substring(0,name.length()-ext.length());
        return name + ext;
    }
    private void handleMessage(WebMessagePort source, String raw) {
        String id = null;
        try {
            if (raw == null || raw.length() > MAX_BYTES * 4 / 3 + 65536) return;
            JSONObject request = new JSONObject(raw); id = request.getString("id"); if (!id.matches("[0-9]{1,10}")) return;
            String action = request.getString("action");
            if ("save".equals(action)) {
                if (saveId != null) throw new IOException("Termina de guardar el archivo anterior.");
                saveBytes = decodeFile(request); saveId = id; savePort = source;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(request.getString("mime")).putExtra(Intent.EXTRA_TITLE,fileName(request));
                try { startActivityForResult(intent,SAVE_FILE); } catch (Exception e) { saveId = null; saveBytes = null; savePort = null; throw e; }
            } else if ("share".equals(action)) {
                if (shareId != null) throw new IOException("Termina de compartir la entrada anterior.");
                String text = request.optString("text",""), url = request.optString("url","");
                if (text.length() + url.length() > 32768) throw new IOException("El mensaje es demasiado largo.");
                if (!url.isEmpty()) { Uri u = Uri.parse(url); if (!"https".equals(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null) throw new IOException("El enlace no es válido."); }
                Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain"); send.putExtra(Intent.EXTRA_TEXT,text + (text.isEmpty() || url.isEmpty() ? "" : "\n") + url);
                if (request.has("data")) {
                    byte[] data = decodeFile(request); Uri file = ShareFileProvider.createFile(this,fileName(request),data);
                    send.setType(request.getString("mime")).putExtra(Intent.EXTRA_STREAM,file).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    send.setClipData(ClipData.newRawUri("MAGGYK",file));
                }
                startShare(source,id,send,"Compartir entrada");
            } else if ("shareApp".equals(action)) {
                // This action never accepts file bytes, filenames, URLs or paths from JavaScript.
                java.util.Iterator<String> keys = request.keys();
                while (keys.hasNext()) {
                    String key = keys.next();
                    if (!("id".equals(key) || "action".equals(key) || "puesto".equals(key)))
                        throw new IOException("Solo se puede elegir el puesto del empleado.");
                }
                String puesto = request.optString("puesto","");
                if (request.has("puesto") && !("puerta".equals(puesto) || "ropero".equals(puesto)))
                    throw new IOException("Elige puerta o ropero.");
                if (("puerta".equals(AppConfig.MODE) || "ropero".equals(AppConfig.MODE)) && !puesto.isEmpty() && !AppConfig.MODE.equals(puesto))
                    throw new IOException("Este instalador abre " + AppConfig.MODE + ". Comparte el del puesto que necesitas.");
                Uri apk = ShareFileProvider.installedApkUri(this);
                String text = "Instala MAGGYK en este móvil. ";
                if ("full".equals(AppConfig.MODE)) text += "Al abrir, elige Empleado y después " + (puesto.isEmpty() ? "tu puesto" : puesto) + ". ";
                else if ("personal".equals(AppConfig.MODE)) text += "Al abrir, elige " + (puesto.isEmpty() ? "tu puesto" : puesto) + ". ";
                text += "Introduce el código que te dé tu responsable.";
                Intent send = new Intent(Intent.ACTION_SEND).setType(ShareFileProvider.APK_MIME)
                    .putExtra(Intent.EXTRA_STREAM,apk).putExtra(Intent.EXTRA_TEXT,text)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(ClipData.newRawUri("MAGGYK Android",apk));
                startShare(source,id,send,"Compartir aplicación MAGGYK");
            } else if ("print".equals(action)) {
                PrintManager manager = (PrintManager)getSystemService(PRINT_SERVICE); if (manager == null) throw new IOException("La impresión no está disponible en este móvil.");
                manager.print("MAGGYK",web.createPrintDocumentAdapter("MAGGYK"),new PrintAttributes.Builder().build()); reply(source,id,null,null);
            } else throw new IOException("Acción no disponible.");
        } catch (Exception e) { reply(source,id,e instanceof IOException ? e.getMessage() : "No se pudo completar. Inténtalo de nuevo.",null); }
    }
    private void startShare(WebMessagePort source,String id,Intent send,String title) throws IOException {
        if (shareId != null) throw new IOException("Termina de compartir el archivo anterior.");
        shareId = id; sharePort = source; shareNonce = UUID.randomUUID().toString();
        try {
            Intent chosen = new Intent(this,ShareResultReceiver.class).setAction(getPackageName()+".SHARED").setData(Uri.parse("maggyk-share:"+shareNonce));
            int flags = PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_ONE_SHOT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent callback = PendingIntent.getBroadcast(this,0,chosen,flags); ShareResultReceiver.listener = this;
            startActivityForResult(Intent.createChooser(send,title,callback.getIntentSender()),SHARE_FILE);
        }
        catch (Exception error) { clearShare(); throw new IOException("No se pudo abrir Compartir. Inténtalo de nuevo."); }
    }
    void shareSelected(Intent result) {
        if (shareId == null || result.getData() == null || !result.getData().equals(Uri.parse("maggyk-share:"+shareNonce))) return;
        if (result.getParcelableExtra(Intent.EXTRA_CHOSEN_COMPONENT) == null) return; finishShare(true);
    }
    private void finishShare(boolean success) {
        reply(sharePort,shareId,success ? null : "Envío cancelado.",success ? null : "AbortError");
        clearShare();
    }
    private void clearShare() {
        shareId = null; sharePort = null; shareNonce = null; if (ShareResultReceiver.listener == this) ShareResultReceiver.listener = null;
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent result) {
        super.onActivityResult(requestCode,resultCode,result);
        if (requestCode == SHARE_FILE && web != null) web.postDelayed(() -> { if (shareId != null) finishShare(false); },300);
        if (requestCode != SAVE_FILE || saveId == null) return;
        final byte[] bytes = saveBytes; final String id = saveId; final WebMessagePort p = savePort; saveBytes = null; saveId = null; savePort = null;
        if (resultCode != RESULT_OK || result == null || result.getData() == null) { reply(p,id,"Guardado cancelado.","AbortError"); return; }
        final Uri target = result.getData();
        io.execute(() -> {
            try {
                try (OutputStream output = getContentResolver().openOutputStream(target,"w")) {
                    if (output == null) throw new IOException(); output.write(bytes);
                }
                runOnUiThread(() -> { reply(p,id,null,null); toast("Archivo guardado."); });
            } catch (Exception e) { runOnUiThread(() -> { reply(p,id,"No se pudo guardar el archivo.",null); toast("No se pudo guardar el archivo. Vuelve a intentarlo."); }); }
        });
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants) { super.onRequestPermissionsResult(code,permissions,grants); if (code == CAMERA) resolveCamera(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onStop() {
        if (web != null) {
            if (currentTrusted()) web.evaluateJavascript("if(typeof detener==='function')detener();if(typeof pararRopero==='function')pararRopero();document.querySelectorAll('video').forEach(function(v){if(v.srcObject)v.srcObject.getTracks().forEach(function(t){t.stop()})});",null);
        }
        super.onStop();
    }
    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else new AlertDialog.Builder(this).setMessage("¿Cerrar " + AppConfig.TITLE + "?")
            .setPositiveButton("Cerrar",(d,w)->finish()).setNegativeButton("Continuar",null).show();
    }
    @Override protected void onDestroy() {
        closePort(); finishShare(false); saveBytes = null; if (pendingCamera != null) { pendingCamera.deny(); pendingCamera = null; }
        if (web != null) { web.stopLoading(); ((ViewGroup)web.getParent()).removeView(web); web.destroy(); web = null; }
        io.shutdown(); super.onDestroy();
    }
}
