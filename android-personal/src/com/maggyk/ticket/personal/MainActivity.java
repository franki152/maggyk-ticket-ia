package com.maggyk.ticket.personal;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.view.ViewGroup;
import android.widget.*;

public final class MainActivity extends Activity {
    private static final String HOST = "franki152.github.io";
    private static final String PATH = "/maggyk-ticket-ia/";
    private static final String HOME = "https://" + HOST + PATH + "?configurar=personal";
    private WebView web;
    private PermissionRequest pending;
    private boolean trusted(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost())
            && (u.getPort() == -1 || u.getPort() == 443) && u.getUserInfo() == null
            && (PATH.equals(u.getPath()) || (PATH + "index.html").equals(u.getPath()));
    }
    private boolean cameraOrigin(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost())
            && (u.getPort() == -1 || u.getPort() == 443) && u.getUserInfo() == null;
    }
    private boolean videoOnly(PermissionRequest r) {
        String[] resources = r.getResources();
        return resources.length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]);
    }
    private void resolveCamera() {
        PermissionRequest r = pending; pending = null;
        if (r == null) return;
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                && cameraOrigin(r.getOrigin()) && trusted(Uri.parse(web.getUrl() == null ? "" : web.getUrl())) && videoOnly(r))
            r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else r.deny();
    }
    private void outside(Uri u) {
        if (!"https".equals(u.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
        catch (Exception ex) { Toast.makeText(this, "No hay aplicación para abrir el enlace", Toast.LENGTH_LONG).show(); }
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(Color.rgb(21,16,32));
        getWindow().setNavigationBarColor(Color.rgb(21,16,32));
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(21,16,32));
        web = new WebView(this); web.setBackgroundColor(Color.rgb(21,16,32));
        root.addView(web,new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,0,1));
        setContentView(root);
        WebSettings s = web.getSettings();
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri u = request.getUrl();
                if (trusted(u) && !"jefe".equals(u.getQueryParameter("configurar"))) return false;
                outside(u); return true;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError e) {
                if (req.isForMainFrame()) new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Sin conexión").setMessage("Conecta el móvil a Wi-Fi. No autorices entradas ni prendas sin validación.")
                    .setPositiveButton("Reintentar", (d,w)->web.loadUrl(HOME)).setNegativeButton("Cerrar", (d,w)->finish()).show();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!cameraOrigin(request.getOrigin()) || !videoOnly(request)
                        || !trusted(Uri.parse(web.getUrl()==null?"":web.getUrl()))) {request.deny(); return;}
                    if (pending != null) pending.deny();
                    pending=request;
                    if (checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED) resolveCamera();
                    else requestPermissions(new String[]{Manifest.permission.CAMERA}, 101);
                });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {if(pending==request)pending=null;}
        });
        web.loadUrl(HOME);
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] p,int[] g) {
        super.onRequestPermissionsResult(requestCode,p,g); if(requestCode==101)resolveCamera();
    }
    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else new AlertDialog.Builder(this).setMessage("¿Cerrar MAGGYK Personal?")
            .setPositiveButton("Cerrar",(d,w)->finish()).setNegativeButton("Continuar",null).show();
    }
    @Override protected void onDestroy() {
        if(pending!=null){pending.deny();pending=null;}
        if(web!=null){web.stopLoading();web.destroy();}
        super.onDestroy();
    }
}
