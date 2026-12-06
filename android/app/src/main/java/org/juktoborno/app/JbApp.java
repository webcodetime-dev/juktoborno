package org.juktoborno.app;

import android.app.Application;

public class JbApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        Push.channels(this);
        Push.startFirebase(this);
    }
}
