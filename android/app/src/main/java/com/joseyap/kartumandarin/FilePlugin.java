package com.joseyap.kartumandarin;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

// Menyimpan cadangan sebagai berkas di tempat yang dipilih pengguna (Unduhan, Drive, kartu SD) lewat
// pemilih berkas Android, tanpa izin penyimpanan. Dari web: Plugins.KartuFile.save({ name, text }) →
// { saved: true }, atau { saved: false } bila pengguna membatalkan.
@CapacitorPlugin(name = "KartuFile")
public class FilePlugin extends Plugin {

    private File draft() {
        return new File(getContext().getCacheDir(), "cadangan.json");
    }

    @PluginMethod
    public void save(PluginCall call) {
        String text = call.getString("text");
        if (text == null) {
            call.reject("Isi berkas kosong.");
            return;
        }
        try (OutputStream out = new FileOutputStream(draft())) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            call.reject("Berkas sementara gagal ditulis.", e);
            return;
        }
        // Selama pemilih berkas terbuka, Android menyimpan keadaan aplikasi beserta isi panggilan ini.
        // Lebih dari sekitar 1 MB, aplikasi ditutup paksa; karena itu teksnya dibuang dari panggilan.
        call.getData().remove("text");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "cadangan.json"));
        try {
            startActivityForResult(call, intent, "saved");
        } catch (ActivityNotFoundException e) {
            call.reject("Tidak ada pemilih berkas di ponsel ini.", e);
        }
    }

    // `call` bisa null atau tidak tersambung lagi bila Android menutup aplikasi selagi pemilih terbuka;
    // berkasnya tetap ditulis.
    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        Intent data = result.getData();
        Uri uri = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
        if (uri == null) {
            draft().delete();
            answer(call, false);
            return;
        }
        // Di luar utas utama: tujuannya bisa berupa layanan daring.
        getBridge()
            .execute(() -> {
                try (InputStream in = new FileInputStream(draft()); OutputStream out = open(uri)) {
                    byte[] part = new byte[65536];
                    for (int n = in.read(part); n > 0; n = in.read(part)) out.write(part, 0, n);
                    out.flush();
                } catch (IOException | SecurityException | IllegalArgumentException e) {
                    if (call != null) call.reject("Berkas gagal ditulis.", new Exception(e));
                    return;
                } finally {
                    draft().delete();
                }
                answer(call, true);
            });
    }

    // "wt" mengosongkan berkas lama yang ditimpa; penyedia berkas yang tidak mengenalnya memakai "w".
    private OutputStream open(Uri uri) throws IOException {
        OutputStream out = null;
        try {
            out = getContext().getContentResolver().openOutputStream(uri, "wt");
        } catch (FileNotFoundException | IllegalArgumentException | UnsupportedOperationException e) {
            out = getContext().getContentResolver().openOutputStream(uri, "w");
        }
        if (out == null) throw new IOException("Tujuan tidak dapat dibuka.");
        return out;
    }

    private void answer(PluginCall call, boolean saved) {
        if (call == null) return;
        JSObject out = new JSObject();
        out.put("saved", saved);
        call.resolve(out);
    }
}
