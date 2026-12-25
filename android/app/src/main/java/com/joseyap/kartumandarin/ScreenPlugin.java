package com.joseyap.kartumandarin;

import android.app.UiModeManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewTreeObserver;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Yang terlihat saat aplikasi dibuka, untuk web/app.js:
// - Plugins.KartuScreen.theme({ theme: 'auto' | 'light' | 'dark' }) mewarnai layar pembuka Android, jendela, dan
//   WebView menurut tema di Pengaturan. Tanpa itu tema gelap menyala terang sekejap setiap kali aplikasi dibuka.
// - Plugins.KartuScreen.ready() memberi tahu bahwa layar pertama sudah tergambar. Sampai saat itu layar pembuka
//   Android (ikon aplikasi) ditahan, paling lama PATIENCE, supaya tidak ada halaman kosong di antaranya.
@CapacitorPlugin(name = "KartuScreen")
public class ScreenPlugin extends Plugin {

    private static final String THEME = "theme";
    private static final String AUTO = "auto";
    private static final String LIGHT = "light";
    private static final String DARK = "dark";
    private static final long PATIENCE = 1500; // milidetik

    private volatile boolean ready = false;

    @Override
    public void load() {
        paint(chosen());
        final View content = getActivity().findViewById(android.R.id.content);
        if (content == null) return;
        final long until = SystemClock.uptimeMillis() + PATIENCE;
        // Android menutup layar pembuka begitu aplikasi menggambar untuk pertama kali; false menunda gambar itu.
        content.getViewTreeObserver().addOnPreDrawListener(
            new ViewTreeObserver.OnPreDrawListener() {
                @Override
                public boolean onPreDraw() {
                    if (!ready && SystemClock.uptimeMillis() < until) return false;
                    content.getViewTreeObserver().removeOnPreDrawListener(this);
                    return true;
                }
            }
        );
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        paint(chosen()); // ponsel berganti antara terang dan gelap
    }

    @PluginMethod
    public void ready(PluginCall call) {
        ready = true;
        call.resolve();
    }

    @PluginMethod
    public void theme(PluginCall call) {
        String given = call.getString(THEME, AUTO);
        String theme = LIGHT.equals(given) || DARK.equals(given) ? given : AUTO;
        notes().edit().putString(THEME, theme).apply();
        // Android 12 ke atas mengingat tema aplikasi sendiri, jadi layar pembukanya pun memakainya.
        // MODE_NIGHT_AUTO di sini berarti mengikuti ponsel.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            UiModeManager modes = (UiModeManager) getContext().getSystemService(Context.UI_MODE_SERVICE);
            if (modes != null) {
                modes.setApplicationNightMode(
                    DARK.equals(theme)
                        ? UiModeManager.MODE_NIGHT_YES
                        : LIGHT.equals(theme) ? UiModeManager.MODE_NIGHT_NO : UiModeManager.MODE_NIGHT_AUTO
                );
            }
        }
        getBridge().executeOnMainThread(() -> {
            paint(theme);
            call.resolve();
        });
    }

    private SharedPreferences notes() {
        return getContext().getSharedPreferences("screen", Context.MODE_PRIVATE);
    }

    private String chosen() {
        return notes().getString(THEME, AUTO);
    }

    /** Warna di belakang halaman: sama dengan --page di web/style.css. */
    private void paint(String theme) {
        int id = DARK.equals(theme) ? R.color.page_dark : LIGHT.equals(theme) ? R.color.page_light : R.color.page;
        int color = ContextCompat.getColor(getContext(), id);
        getBridge().getWebView().setBackgroundColor(color);
        getActivity().getWindow().getDecorView().setBackgroundColor(color);
    }
}
