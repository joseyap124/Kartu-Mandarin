package com.joseyap.kartumandarin;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ObjectAnimator;
import android.app.UiModeManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.WindowInsetsController;
import android.webkit.WebView;
import android.window.SplashScreenView;
import androidx.annotation.RequiresApi;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.time.Duration;
import java.time.Instant;

// Yang terlihat saat aplikasi dibuka, untuk web/app.js:
// - Plugins.KartuScreen.theme({ theme: 'auto' | 'light' | 'dark' }) mewarnai layar pembuka Android, jendela, dan
//   WebView menurut tema di Pengaturan. Tanpa itu tema gelap menyala terang sekejap setiap kali aplikasi dibuka.
// - Plugins.KartuScreen.start() menjawab { from, middle }: berapa milidetik gerak pembuka yang diputar oleh Android
//   sendiri (drawable/open_hong.xml, Android 12 ke atas), dan di mana tengah jendela terletak di halaman. Halaman
//   menyiapkan gambar yang sama persis di bawahnya, lalu meneruskannya (web/lib/opening.js).
// - Plugins.KartuScreen.ready({ plays }) memberi tahu bahwa layar pertama sudah tergambar, dan menjawab begitu layar
//   pembuka Android sudah diangkat. Sampai saat itu layar pembuka ditahan, paling lama LIMIT, supaya tidak ada halaman
//   kosong di antaranya. plays: halaman meneruskan geraknya.
@CapacitorPlugin(name = "KartuScreen")
public class ScreenPlugin extends Plugin {

    private static final String THEME = "theme";
    private static final String AUTO = "auto";
    private static final String LIGHT = "light";
    private static final String DARK = "dark";
    private static final long PLAYED = 600; // milidetik, sama dengan HAND di web/lib/opening.js
    private static final long PATIENCE = 1500; // aplikasi mulai digambar, walaupun halamannya belum siap
    private static final long LIMIT = 4000; // layar pembuka diangkat, apa pun yang terjadi
    private static final long HANDOVER = 500; // batas menunggu Android menyerahkan layar pembukanya kepada aplikasi

    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean ready = false;
    private boolean plays = false;
    private boolean lifted = Build.VERSION.SDK_INT < Build.VERSION_CODES.S; // Android 11 ke bawah mengangkatnya sendiri
    private Cover cover;
    private PluginCall waiting;

    @Override
    public void load() {
        paint(chosen());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Handover.ask(this);
            main.postDelayed(
                () -> {
                    ready = true;
                    lift();
                },
                LIMIT
            );
        }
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

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacksAndMessages(null);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void start(PluginCall call) {
        main.post(() -> {
            View window = getActivity().getWindow().getDecorView();
            int[] page = new int[2];
            getBridge().getWebView().getLocationInWindow(page);
            float density = getContext().getResources().getDisplayMetrics().density;
            JSObject answer = new JSObject();
            answer.put("from", Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PLAYED : 0);
            answer.put("middle", (window.getHeight() / 2.0 - page[1]) / density); // 0 sebelum jendelanya diukur
            call.resolve(answer);
        });
    }

    @PluginMethod
    public void ready(PluginCall call) {
        boolean goesOn = Boolean.TRUE.equals(call.getBoolean("plays", false));
        main.post(() -> {
            plays = goesOn;
            ready = true;
            waiting = call;
            lift();
            if (lifted) {
                answer();
            } else {
                main.postDelayed(this::answer, HANDOVER); // aplikasi dapat terbuka tanpa layar pembuka
            }
        });
    }

    /** Menjawab ready(): halaman terlihat. */
    private void answer() {
        if (waiting == null || cover != null) return;
        waiting.resolve();
        waiting = null;
    }

    /** Mengangkat layar pembuka dari atas halaman, bila sudah diserahkan dan halamannya siap. */
    private void lift() {
        if (cover == null || !ready || cover.leaving) return;
        cover.leaving = true;
        final Cover last = cover;
        last.whenSame(() ->
            last.leave(plays, () -> {
                cover = null;
                lifted = true;
                answer();
            })
        );
    }

    /** Meminta Android 12 ke atas menyerahkan layar pembukanya: tanpa ini Android memudarkannya sendiri dan geraknya terputus. */
    @RequiresApi(Build.VERSION_CODES.S)
    private static class Handover { // kelas sendiri: Android yang lebih lama tidak mengenal SplashScreenView

        static void ask(ScreenPlugin plugin) {
            plugin
                .getActivity()
                .getSplashScreen()
                .setOnExitAnimationListener((view) -> {
                    plugin.cover = plugin.new Cover(view);
                    plugin.lift();
                });
        }
    }

    /** Layar pembuka Android 12 ke atas, setelah diserahkan kepada aplikasi: ia terletak di atas halaman. */
    @RequiresApi(Build.VERSION_CODES.S)
    private class Cover {

        private final SplashScreenView view;
        private final boolean early = !ready; // diserahkan sebelum halamannya siap
        private boolean leaving = false;
        private boolean drawn = false;

        Cover(SplashScreenView view) {
            this.view = view;
        }

        /** Menunggu sampai halaman di bawahnya tergambar seperti keadaannya sekarang, dan ikonnya selesai bergerak. */
        void whenSame(Runnable then) {
            long gone = view.getIconAnimationStart() == null ? PLAYED : Duration.between(view.getIconAnimationStart(), Instant.now()).toMillis();
            final long at = SystemClock.uptimeMillis() + Math.max(0, Math.min(PLAYED, PLAYED - gone));
            final Runnable page = () -> {
                if (drawn) return;
                drawn = true;
                main.postAtTime(then, at);
            };
            getBridge()
                .getWebView()
                .postVisualStateCallback(
                    0,
                    new WebView.VisualStateCallback() {
                        @Override
                        public void onComplete(long id) {
                            page.run();
                        }
                    }
                );
            main.postDelayed(page, 250);
        }

        /** same: halaman menampilkan gambar yang sama, jadi langsung berganti; selain itu layar pembuka memudar. */
        void leave(boolean same, Runnable then) {
            if (same && view.getIconView() != null) {
                remove();
                then.run();
                return;
            }
            ObjectAnimator fade = ObjectAnimator.ofFloat(view, View.ALPHA, 1f, 0f);
            fade.setDuration(140);
            fade.addListener(
                new AnimatorListenerAdapter() {
                    @Override
                    public void onAnimationEnd(Animator animation) {
                        remove();
                        then.run();
                    }
                }
            );
            fade.start();
        }

        private void remove() {
            WindowInsetsController bars = getActivity().getWindow().getInsetsController();
            int look = bars == null ? 0 : bars.getSystemBarsAppearance();
            view.remove();
            // Android 12 mengembalikan warna ikon di bilah status ke keadaan saat layar pembuka diserahkan. Bila halaman
            // baru mewarnainya sesudah itu, warna dari halaman dipasang lagi.
            if (early && bars != null) {
                bars.setSystemBarsAppearance(
                    look,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                );
            }
        }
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
