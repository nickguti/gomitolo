package app.gomitolo.planner;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Aggiornamento dell'app: scarica l'APK di una nuova versione (solo da GitHub) e apre
 * l'installazione di Android. Android controlla comunque la firma: un APK firmato con un'altra
 * chiave non si installa sopra questa app.
 */
@CapacitorPlugin(name = "AppInstaller")
public class AppInstallerPlugin extends Plugin {

    private static final String FILE_NAME = "Gomitolo-update.apk";
    private volatile boolean busy = false;

    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final String url = call.getString("url");
        final String sha256 = call.getString("sha256");
        if (!allowed(url)) {
            call.reject("Indirizzo non valido");
            return;
        }
        final Context ctx = getContext();
        if (!ctx.getPackageManager().canRequestPackageInstalls()) {
            // Android deve prima concedere a Gomitolo il permesso di installare app
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(settings);
            JSObject r = new JSObject();
            r.put("status", "needsPermission");
            call.resolve(r);
            return;
        }
        if (busy) {
            call.reject("Download già in corso");
            return;
        }
        busy = true;
        new Thread(() -> {
            try {
                File apk = download(ctx, url, sha256);
                install(ctx, apk);
                JSObject r = new JSObject();
                r.put("status", "installing");
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Download non riuscito");
            } finally {
                busy = false;
            }
        }).start();
    }

    /** Solo indirizzi https di GitHub. */
    private static boolean allowed(String url) {
        if (url == null) return false;
        Uri u = Uri.parse(url);
        String host = u.getHost();
        if (!"https".equals(u.getScheme()) || host == null) return false;
        return host.equals("github.com") || host.endsWith(".github.com") || host.endsWith(".githubusercontent.com");
    }

    private File download(Context ctx, String url, String expectedSha256) throws Exception {
        File dir = new File(ctx.getCacheDir(), "updates");
        if (!dir.exists() && !dir.mkdirs()) throw new Exception("Cartella non disponibile");
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        File part = new File(dir, FILE_NAME + ".part");
        File out = new File(dir, FILE_NAME);

        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        try {
            if (c.getResponseCode() != 200) throw new Exception("Server: " + c.getResponseCode());
            long total = c.getContentLengthLong();
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            long loaded = 0, lastNotified = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream fo = new FileOutputStream(part)) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) {
                    fo.write(buf, 0, n);
                    md.update(buf, 0, n);
                    loaded += n;
                    if (loaded - lastNotified > 128 * 1024 || loaded == total) {
                        lastNotified = loaded;
                        JSObject p = new JSObject();
                        p.put("loaded", loaded);
                        p.put("total", total);
                        notifyListeners("progress", p);
                    }
                }
            }
            if (total > 0 && loaded != total) throw new Exception("Download incompleto");
            if (expectedSha256 != null && !expectedSha256.isEmpty()) {
                StringBuilder hex = new StringBuilder();
                for (byte b : md.digest()) hex.append(String.format(Locale.ROOT, "%02x", b));
                if (!hex.toString().equalsIgnoreCase(expectedSha256)) {
                    part.delete();
                    throw new Exception("Controllo di integrità non superato");
                }
            }
            if (!part.renameTo(out)) throw new Exception("Impossibile salvare il file");
            return out;
        } finally {
            c.disconnect();
        }
    }

    private void install(Context ctx, File apk) {
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
    }
}
