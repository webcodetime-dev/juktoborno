package org.juktoborno.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import com.google.android.gms.tasks.Tasks;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

/**
 * Firebase Cloud Messaging set-up for the app. The Firebase project details are not baked into
 * the APK: the app reads them from our server (push_public_config), so the admin can connect or
 * change the Firebase project from the admin app without a new APK.
 */
final class Push {
    static final String SUPABASE = "https://onvvdaoovcprojjhsvgj.supabase.co";
    static final String PUBLISHABLE_KEY = "sb_publishable_-mQB_2rpKry1pxWiCnDWlA_6OhPGD-K";
    static final String SITE = "https://app.juktoborno.org";
    static final String CH_CHAT = "chat";
    static final String CH_GENERAL = "general";

    private Push() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("jb_push", Context.MODE_PRIVATE);
    }

    static String token(Context c) {
        return prefs(c).getString("token", null);
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel chat = new NotificationChannel(CH_CHAT, "চ্যাট মেসেজ", NotificationManager.IMPORTANCE_HIGH);
        chat.setDescription("গ্রুপ আর সরাসরি মেসেজ");
        NotificationChannel gen = new NotificationChannel(CH_GENERAL, "নোটিফিকেশন ও নোটিস", NotificationManager.IMPORTANCE_HIGH);
        gen.setDescription("টাস্ক, ফান্ড, নোটিস আর সংগঠনের খবর");
        nm.createNotificationChannel(chat);
        nm.createNotificationChannel(gen);
    }

    /** Starts Firebase from the saved project details. False until the admin has connected Firebase. */
    static synchronized boolean startFirebase(Context c) {
        if (!FirebaseApp.getApps(c).isEmpty()) return true;
        String saved = prefs(c).getString("cfg", null);
        if (saved == null) return false;
        try {
            JSONObject o = new JSONObject(saved);
            FirebaseOptions opt = new FirebaseOptions.Builder()
                    .setApiKey(o.getString("apiKey"))
                    .setApplicationId(o.getString("appId"))
                    .setProjectId(o.getString("projectId"))
                    .setGcmSenderId(o.getString("senderId"))
                    .build();
            FirebaseApp.initializeApp(c, opt);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Fetches the Firebase details (at most every 6 hours, or when missing) and makes sure we have a token. */
    static void prepare(Context c, long budgetMs) {
        long end = System.currentTimeMillis() + budgetMs;
        SharedPreferences p = prefs(c);
        boolean stale = System.currentTimeMillis() - p.getLong("cfg_at", 0) > 6 * 3600_000L;
        if (p.getString("cfg", null) == null || stale) {
            try {
                String res = post("/rest/v1/rpc/push_public_config", "{}", (int) Math.min(3500, budgetMs));
                JSONObject android = new JSONObject(res).optJSONObject("android");
                SharedPreferences.Editor e = p.edit().putLong("cfg_at", System.currentTimeMillis());
                if (android != null) e.putString("cfg", android.toString());
                e.apply();
            } catch (Exception ignored) {
                // offline: try again next time
            }
        }
        if (!startFirebase(c)) return;
        long left = end - System.currentTimeMillis();
        if (left < 300) left = 300;
        try {
            String t = Tasks.await(FirebaseMessaging.getInstance().getToken(), left, TimeUnit.MILLISECONDS);
            if (t != null) saveToken(c, t);
        } catch (Exception ignored) {
            // the saved token (if any) is used; Firebase keeps trying in the background
        }
    }

    /** Called when Firebase gives this phone a new token. Tells the server to swap the old one. */
    static void saveToken(Context c, String fresh) {
        SharedPreferences p = prefs(c);
        String old = p.getString("token", null);
        p.edit().putString("token", fresh).apply();
        if (old != null && !old.equals(fresh)) {
            new Thread(() -> {
                try {
                    JSONObject b = new JSONObject();
                    b.put("_old", old);
                    b.put("_new", fresh);
                    post("/rest/v1/rpc/swap_push_token", b.toString(), 8000);
                } catch (Exception ignored) {
                    // the new token reaches the server on the next app start instead
                }
            }).start();
        }
    }

    static String post(String path, String json, int timeoutMs) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(SUPABASE + path).openConnection();
        h.setRequestMethod("POST");
        h.setConnectTimeout(timeoutMs);
        h.setReadTimeout(timeoutMs);
        h.setDoOutput(true);
        h.setRequestProperty("apikey", PUBLISHABLE_KEY);
        h.setRequestProperty("Content-Type", "application/json");
        try (OutputStream o = h.getOutputStream()) { o.write(json.getBytes(StandardCharsets.UTF_8)); }
        int code = h.getResponseCode();
        InputStream in = code < 400 ? h.getInputStream() : h.getErrorStream();
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        if (in != null) {
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0; ) buf.write(b, 0, n);
            in.close();
        }
        h.disconnect();
        if (code >= 400) throw new Exception("HTTP " + code);
        return buf.toString("UTF-8");
    }
}
