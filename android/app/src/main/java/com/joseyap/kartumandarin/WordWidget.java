package com.joseyap.kartumandarin;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

// Widget layar utama: satu kata dari set pengguna yang berganti setiap hari, dan jumlah kartu
// yang perlu diulas. Datanya dikirim aplikasi lewat WidgetPlugin setiap kali aplikasi ditutup.
public class WordWidget extends AppWidgetProvider {

    static final String PREFS = "kartu_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, WordWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_word);
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String h = "学";
        String py = "xué";
        String m = ctx.getString(R.string.widget_empty);
        int due = 0;
        try {
            JSONArray words = new JSONArray(p.getString("words", "[]"));
            if (words.length() > 0) {
                Calendar c = Calendar.getInstance();
                int day = c.get(Calendar.YEAR) * 366 + c.get(Calendar.DAY_OF_YEAR);
                JSONObject w = words.getJSONObject(day % words.length());
                h = w.optString("h", h);
                py = w.optString("p", "");
                m = w.optString("m", "");
            }
            // Due times of studied cards: counted now, so the number is right even days later.
            JSONArray dues = new JSONArray(p.getString("dues", "[]"));
            long now = System.currentTimeMillis();
            for (int i = 0; i < dues.length(); i++) if (dues.optLong(i, Long.MAX_VALUE) <= now) due++;
        } catch (Exception e) {
            // Keep the placeholder text.
        }
        v.setTextViewText(R.id.w_hanzi, h);
        v.setTextViewText(R.id.w_pinyin, py);
        v.setTextViewText(R.id.w_meaning, m);
        v.setTextViewText(R.id.w_due, due > 0 ? ctx.getString(R.string.widget_due, due) : ctx.getString(R.string.widget_open));
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        return v;
    }
}
