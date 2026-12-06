package org.juktoborno.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.widget.ImageView;

import androidx.core.app.NotificationManagerCompat;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Opens the member app (Trusted Web Activity) after it has made sure this phone has a Firebase
 * token. The token, the phone maker and the notification/battery state go to the web app in the
 * address (?jbapp=…&fcm=…), which saves the token for the signed-in member and removes the
 * details from the address again.
 */
public class Launcher extends LauncherActivity {
    private boolean started;

    @Override
    protected boolean shouldLaunchImmediately() {
        return false;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (isFinishing()) return;
        ImageView splash = new ImageView(this);
        splash.setImageResource(R.drawable.splash);
        splash.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        splash.setBackgroundColor(0xFF0B0B0A);
        setContentView(splash);
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !Push.prefs(this).getBoolean("asked_permission", false)) {
            Push.prefs(this).edit().putBoolean("asked_permission", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
        } else {
            prepareThenLaunch();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        prepareThenLaunch();
    }

    private void prepareThenLaunch() {
        final android.content.Context app = getApplicationContext();
        new Thread(() -> {
            Push.prepare(app, Push.token(app) == null ? 5000 : 1500);
            runOnUiThread(() -> {
                if (started || isFinishing() || isDestroyed()) return;
                started = true;
                launchTwa();
            });
        }).start();
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri.Builder b = super.getLaunchingUrl().buildUpon();
        b.appendQueryParameter("jbapp", String.valueOf(BuildConfig.VERSION_CODE));
        String t = Push.token(this);
        if (t != null) b.appendQueryParameter("fcm", t);
        b.appendQueryParameter("dev", Build.MANUFACTURER + " " + Build.MODEL);
        b.appendQueryParameter("np", NotificationManagerCompat.from(this).areNotificationsEnabled() ? "1" : "0");
        boolean battery = true;
        if (Build.VERSION.SDK_INT >= 23) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            battery = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
        }
        b.appendQueryParameter("bo", battery ? "1" : "0");
        return b.build();
    }
}
