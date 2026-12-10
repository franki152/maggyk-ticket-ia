package com.maggyk.ticket.qa;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import java.io.*;
import java.lang.reflect.Field;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Runs only in the separately signed test APK. Never packaged in the distributed application. */
public final class NativeSmokeInstrumentation extends Instrumentation {
    private Activity activity;
    private boolean control;
    private WebView web;
    private volatile Intent lastSave, lastShare;
    private volatile boolean chooseShare;
    private File savedFile;
    private String evaluate(String code) throws Exception {
        AtomicReference<String> result = new AtomicReference<>(); CountDownLatch latch = new CountDownLatch(1);
        runOnMainSync(() -> web.evaluateJavascript(code,v -> { result.set(v); latch.countDown(); }));
        if (!latch.await(90,TimeUnit.SECONDS)) throw new AssertionError("JS timed out: "+code); return result.get();
    }
    private void waitJS(String expression,String expected) throws Exception {
        long deadline=System.currentTimeMillis()+180000;
        while(System.currentTimeMillis()<deadline) { if(expected.equals(evaluate(expression)))return; Thread.sleep(150); }
        throw new AssertionError(expression+" expected "+expected+", got "+evaluate(expression));
    }
    private void check(boolean value,String message) { if(!value)throw new AssertionError(message); }
    @Override public void onCreate(Bundle arguments) { super.onCreate(arguments); control=arguments!=null&&"true".equals(arguments.getString("control")); start(); }
    @Override public void onStart() {
        Bundle report=new Bundle();
        try {
            savedFile=new File(getTargetContext().getCacheDir(),"native-smoke-output");
            addMonitor(new ActivityMonitor() {
                @Override public ActivityResult onStartActivity(Intent intent) {
                    if(Intent.ACTION_CREATE_DOCUMENT.equals(intent.getAction())) { lastSave=new Intent(intent); return new ActivityResult(Activity.RESULT_OK,new Intent().setData(Uri.fromFile(savedFile))); }
                    if(Intent.ACTION_CHOOSER.equals(intent.getAction())) {
                        lastShare=new Intent(intent);
                        if(chooseShare) {
                            android.content.IntentSender callback=intent.getParcelableExtra(Intent.EXTRA_CHOSEN_COMPONENT_INTENT_SENDER);
                            try { callback.sendIntent(getTargetContext(),0,new Intent().putExtra(Intent.EXTRA_CHOSEN_COMPONENT,new ComponentName("com.maggyk.ticket.qa","SyntheticReceiver")),null,null); }
                            catch(Exception e) { throw new RuntimeException(e); }
                        }
                        return new ActivityResult(Activity.RESULT_CANCELED,null);
                    }
                    return null;
                }
            });
            activity=startActivitySync(new Intent().setComponent(new ComponentName("com.maggyk.ticket","com.maggyk.ticket.personal.MainActivity")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            runOnMainSync(() -> {
                try { Field field=activity.getClass().getDeclaredField("web");field.setAccessible(true);web=(WebView)field.get(activity); }
                catch(Exception e) { throw new RuntimeException(e); }
                activity.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                if(android.os.Build.VERSION.SDK_INT>=27){activity.setShowWhenLocked(true);activity.setTurnScreenOn(true);}
                web.onResume();web.stopLoading();
                if(control)web.setWebViewClient(new android.webkit.WebViewClient(){@Override public boolean onRenderProcessGone(WebView view,android.webkit.RenderProcessGoneDetail detail){return true;}});
                web.loadDataWithBaseURL("https://franki152.github.io/maggyk-ticket-ia/","<!doctype html><meta name='viewport' content='width=device-width'><title>MAGGYK native QA</title><h1>Native QA</h1><canvas id='q' width='16' height='16'></canvas>","text/html","UTF-8","https://franki152.github.io/maggyk-ticket-ia/");
            });
            if(control){waitJS("1+1","2");report.putString("stream","PASS: plain WebView control without native bridge\n");finish(Activity.RESULT_OK,report);return;}
            waitJS("typeof window.MaggykAndroid","\"object\"");
            evaluate("window.result='pending';var c=document.querySelector('canvas');c.getContext('2d').fillRect(0,0,16,16);window.MaggykAndroid.saveFile(c.toDataURL(),'smoke.png').then(()=>window.result='saved',e=>window.result=e.name+':'+e.message)");
            waitJS("window.result","\"saved\"");
            check(lastSave!=null&&"image/png".equals(lastSave.getType()),"PNG save intent missing");
            check(savedFile.isFile()&&savedFile.length()>24,"PNG output missing");
            byte[] png=new byte[8];try(FileInputStream in=new FileInputStream(savedFile)){in.read(png);}check(png[0]==(byte)137&&png[1]==80,"PNG bytes wrong");
            evaluate("window.result='pending';var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['%PDF-1.4\\n%%EOF'],{type:'application/pdf'}));a.download='smoke.pdf';a.click();window.result='clicked'");
            long deadline=System.currentTimeMillis()+30000;while(!"application/pdf".equals(lastSave.getType())&&System.currentTimeMillis()<deadline)Thread.sleep(150);
            check("application/pdf".equals(lastSave.getType()),"Detached PDF download not intercepted");
            deadline=System.currentTimeMillis()+30000;boolean pdfSaved=false;
            while(System.currentTimeMillis()<deadline) { try(FileInputStream in=new FileInputStream(savedFile)){ if(in.read()=='%') {pdfSaved=true;break;} } Thread.sleep(100); }
            check(pdfSaved,"PDF output missing");
            evaluate("window.result='pending';window.MaggykAndroid.saveFile('data:image/png;base64,AAAA','invalid.png').then(()=>window.result='bad',e=>window.result='rejected')");
            waitJS("window.result","\"rejected\"");
            evaluate("window.result='pending';navigator.share({text:'QA only',url:'https://franki152.github.io/maggyk-ticket-ia/'}).then(()=>window.result='shared',e=>window.result=e.name)");
            waitJS("window.result","\"AbortError\"");check(lastShare!=null,"Android chooser missing");
            chooseShare=true;
            evaluate("window.result='pending';var blob=new Blob(['%PDF-1.4\\n%%EOF'],{type:'application/pdf'});navigator.share({files:[new File([blob],'test.pdf',{type:'application/pdf'})]}).then(()=>window.result='shared',e=>window.result=e.name)");
            waitJS("window.result","\"shared\"");
            Intent target=lastShare.getParcelableExtra(Intent.EXTRA_INTENT);Uri uri=target.getParcelableExtra(Intent.EXTRA_STREAM);
            check(uri!=null&&"content".equals(uri.getScheme()),"Share URI missing");
            try(InputStream input=getTargetContext().getContentResolver().openInputStream(uri)){check(input.read()=='%',"Shared PDF unreadable");}
            boolean writeRejected=false;try(OutputStream output=getTargetContext().getContentResolver().openOutputStream(uri)){ }catch(Exception e){writeRejected=true;}
            check(writeRejected,"Provider accepted write access");
            boolean traversalRejected=false;try(InputStream input=getTargetContext().getContentResolver().openInputStream(Uri.parse("content://com.maggyk.ticket.files/../private.png"))){ }catch(Exception e){traversalRejected=true;}
            check(traversalRejected,"Provider accepted traversal");
            runOnMainSync(() -> web.loadDataWithBaseURL("https://example.invalid/","<h1>untrusted</h1>","text/html","UTF-8","https://example.invalid/"));
            waitJS("typeof window.MaggykAndroid","\"undefined\"");
            report.putString("stream","PASS: native origin channel, PNG save, detached PDF save, invalid PNG rejection, share cancellation and chosen-target callback, file provider read-only and traversal protection, untrusted origin denied.\n");
            finish(Activity.RESULT_OK,report);
        }catch(Throwable failure){report.putString("stream","FAIL: "+failure.toString()+"\n");finish(Activity.RESULT_CANCELED,report);}
        finally { if(savedFile!=null)savedFile.delete(); }
    }
}
