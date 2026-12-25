package com.joseyap.kartumandarin;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

// Masuk dengan Google yang meminta izin Google Drive (sinkronisasi) membuka layar izin Google.
// Hasilnya kembali ke sini dan diteruskan ke plugin SocialLogin (@capgo/capacitor-social-login).
public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin milik aplikasi ini sendiri (widget "Kata hari ini", teks yang dibagikan, berkas cadangan,
        // setelan suara, layar pembuka); harus didaftarkan sebelum super.onCreate.
        registerPlugin(WidgetPlugin.class);
        registerPlugin(SharePlugin.class);
        registerPlugin(FilePlugin.class);
        registerPlugin(VoicePlugin.class);
        registerPlugin(ScreenPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN || requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            return;
        }
        PluginHandle handle = getBridge().getPlugin("SocialLogin");
        if (handle == null) return;
        Plugin plugin = handle.getInstance();
        if (plugin instanceof SocialLoginPlugin) {
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    // Penanda yang diminta plugin: MainActivity ini sudah meneruskan hasil izin Google.
    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
}
