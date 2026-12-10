package com.maggyk.ticket.personal;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
/** Private callback invoked by Android's chooser through an explicit PendingIntent. */
public final class ShareResultReceiver extends BroadcastReceiver {
    static MainActivity listener;
    @Override public void onReceive(Context context, Intent intent) {
        MainActivity active = listener;
        if (active != null && intent != null) active.shareSelected(intent);
    }
}
