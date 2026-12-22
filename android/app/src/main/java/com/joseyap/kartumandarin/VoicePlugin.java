package com.joseyap.kartumandarin;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginHandle;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.reflect.Method;
import java.util.Objects;

// Suara perangkat, untuk web/app.js:
// - Plugins.KartuVoice.settings() membuka Setelan ponsel → Text-to-speech, tempat memilih mesin suara dan
//   mengunduh suara bahasa Mandarin; ditolak bila ponsel tidak punya halaman itu.
// - Plugins.KartuVoice.reconnect() menyambungkan plugin TextToSpeech ke mesin suara yang sedang dipilih.
//   Plugin itu memakai mesin yang dipilih saat aplikasi dibuka dan tidak berpindah sendiri.
@CapacitorPlugin(name = "KartuVoice")
public class VoicePlugin extends Plugin {

    private String engine;

    @Override
    public void load() {
        engine = chosenEngine();
    }

    @PluginMethod
    public void settings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent("com.android.settings.TTS_SETTINGS"));
            call.resolve();
        } catch (ActivityNotFoundException | SecurityException e) {
            call.reject("Halaman setelan suara tidak ada di ponsel ini.", e);
        }
    }

    @PluginMethod
    public void reconnect(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            try {
                String now = chosenEngine();
                PluginHandle tts = getBridge().getPlugin("TextToSpeech");
                if (tts != null && !Objects.equals(now, engine)) {
                    engine = now;
                    close(tts.getInstance());
                    tts.getInstance().load();
                }
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("Mesin suara tidak dapat disambungkan.", e);
            }
        });
    }

    private String chosenEngine() {
        try {
            return Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.TTS_DEFAULT_SYNTH);
        } catch (RuntimeException e) {
            return null;
        }
    }

    // Melepas mesin yang lama. handleOnDestroy() milik plugin lain tidak bisa dipanggil langsung (protected).
    private static void close(Plugin plugin) {
        try {
            Method destroy = Plugin.class.getDeclaredMethod("handleOnDestroy");
            destroy.setAccessible(true);
            destroy.invoke(plugin);
        } catch (ReflectiveOperationException e) {
            // Sambungan lama tetap terbuka sampai aplikasi ditutup; mesin yang baru tetap dipakai.
        }
    }
}
