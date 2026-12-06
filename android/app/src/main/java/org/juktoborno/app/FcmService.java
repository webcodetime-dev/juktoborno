package org.juktoborno.app;

import android.Manifest;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Shows the pushes our server sends (high-priority data messages) as normal Android notifications. */
public class FcmService extends FirebaseMessagingService {
    private static final Map<String, List<String>> chatLines = new HashMap<>();

    @Override
    public void onNewToken(String token) {
        Push.saveToken(getApplicationContext(), token);
    }

    @Override
    public void onMessageReceived(RemoteMessage msg) {
        Map<String, String> d = msg.getData();
        String title = val(d, "title", "Jukto Borno");
        String body = val(d, "body", "");
        String url = val(d, "url", "/");
        String tag = val(d, "tag", String.valueOf(System.currentTimeMillis()));
        String channel = "chat".equals(d.get("channel")) ? Push.CH_CHAT : Push.CH_GENERAL;
        if (!url.startsWith("/")) url = "/";
        Push.channels(this);

        int id = tag.hashCode();
        Intent open = new Intent(this, Launcher.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse(Push.SITE + url))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(this, id, open, flags);

        NotificationCompat.Builder n = new NotificationCompat.Builder(this, channel)
                .setSmallIcon(R.drawable.ic_stat_jb)
                .setColor(0xFFE2B33C)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true);

        if (Push.CH_CHAT.equals(channel)) {
            // several messages from the same chat stack in one notification
            List<String> lines;
            synchronized (chatLines) {
                lines = chatLines.get(tag);
                if (lines == null || !isShowing(id)) { lines = new ArrayList<>(); chatLines.put(tag, lines); }
                lines.add(body);
                while (lines.size() > 6) lines.remove(0);
                lines = new ArrayList<>(lines);
            }
            if (lines.size() > 1) {
                NotificationCompat.InboxStyle s = new NotificationCompat.InboxStyle().setBigContentTitle(title);
                for (String l : lines) s.addLine(l);
                s.setSummaryText(lines.size() + "টি নতুন মেসেজ");
                n.setStyle(s).setNumber(lines.size());
            } else {
                n.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
            }
            n.setCategory(NotificationCompat.CATEGORY_MESSAGE);
        } else {
            n.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
        }

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManagerCompat.from(this).notify(id, n.build());
    }

    private boolean isShowing(int id) {
        if (Build.VERSION.SDK_INT < 23) return true;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return false;
        for (StatusBarNotification s : nm.getActiveNotifications()) if (s.getId() == id) return true;
        return false;
    }

    private static String val(Map<String, String> d, String k, String def) {
        String v = d.get(k);
        return v == null || v.isEmpty() ? def : v;
    }
}
