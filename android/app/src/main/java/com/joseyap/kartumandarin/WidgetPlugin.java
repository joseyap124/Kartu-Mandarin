package com.joseyap.kartumandarin;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Menerima data widget "Kata hari ini" dari aplikasi web (Plugins.KartuWidget.update).
@CapacitorPlugin(name = "KartuWidget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        ctx.getSharedPreferences(WordWidget.PREFS, Context.MODE_PRIVATE).edit()
            .putString("words", call.getString("words", "[]"))
            .putString("dues", call.getString("dues", "[]"))
            .apply();
        WordWidget.refresh(ctx);
        call.resolve();
    }
}
