package com.joseyap.kartumandarin;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Teks yang dibagikan dari aplikasi lain ("Bagikan" → Kartu Mandarin). Capacitor meneruskan intent
// pembuka dan setiap intent baru ke handleOnNewIntent; teks disimpan sampai aplikasi web
// mengambilnya dengan Plugins.KartuShare.take(), lalu dibuang supaya tidak terbuka dua kali.
@CapacitorPlugin(name = "KartuShare")
public class SharePlugin extends Plugin {

    private String text;
    private String subject;

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String type = intent.getType();
        if (type == null || !type.startsWith("text/")) return;
        CharSequence t = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (t == null || t.length() == 0) return;
        text = t.toString();
        String s = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        subject = s == null ? "" : s;
        // Intent yang sama tidak diproses lagi bila activity dibuat ulang (misalnya rotasi).
        intent.setAction(null);
        notifyListeners("shared", new JSObject(), true);
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject out = new JSObject();
        if (text != null) {
            out.put("text", text);
            out.put("subject", subject);
        }
        text = null;
        subject = null;
        call.resolve(out);
    }
}
