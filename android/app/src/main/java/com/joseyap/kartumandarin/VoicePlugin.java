package com.joseyap.kartumandarin;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Membuka Setelan ponsel → Text-to-speech, tempat memilih mesin suara dan mengunduh suara bahasa
// Mandarin. Dari web: Plugins.KartuVoice.settings(); ditolak bila ponsel tidak punya halaman itu.
@CapacitorPlugin(name = "KartuVoice")
public class VoicePlugin extends Plugin {

    @PluginMethod
    public void settings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent("com.android.settings.TTS_SETTINGS"));
            call.resolve();
        } catch (ActivityNotFoundException | SecurityException e) {
            call.reject("Halaman setelan suara tidak ada di ponsel ini.", e);
        }
    }
}
