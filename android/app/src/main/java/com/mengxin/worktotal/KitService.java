package com.mengxin.worktotal;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * 常驻前台服务：把内嵌 Node 服务（server + web）跑在手机上。
 * 开启应用即启动服务；服务在后台时其他设备（电脑/手机）都能通过局域网或地址访问这台设备的数据，
 * 多台设备之间由同步引擎（默认同步码）自动合并。
 */
public class KitService extends Service {
    private static final String TAG = "KitService";
    private static final String CHANNEL = "teacherskit";
    private static final String PREFS = "teacherskit";
    private static final int NOTIFY_ID = 8899;
    private static final Object LOCK = new Object();
    private static volatile boolean started = false;
    private static volatile boolean booted = false;

    public static void start(Context ctx) {
        Intent i = new Intent(ctx, KitService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception e) {
            Log.e(TAG, "启动服务失败", e);
        }
    }

    public static void stop(Context ctx) {
        try { ctx.stopService(new Intent(ctx, KitService.class)); } catch (Exception e) { /* 忽略 */ }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(CHANNEL, "本机服务", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("保持教师工作台服务在后台运行，供本机与局域网设备访问");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
            Notification n = new Notification.Builder(this, CHANNEL)
                    .setSmallIcon(android.R.drawable.stat_notify_sync)
                    .setContentTitle("教师工作台服务运行中")
                    .setContentText("局域网与同步可用，点此进入应用")
                    .setOngoing(true)
                    .build();
            startForeground(NOTIFY_ID, n);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureNode();
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    private void ensureNode() {
        if (started || booted) return;
        synchronized (LOCK) {
            if (started) return;
            started = true;
            new Thread(() -> {
                try {
                    File files = getFilesDir();
                    File dir = new File(files, "nodejs-project");
                    boolean updated = wasAPKUpdated();
                    if (updated || !new File(dir, "main.js").exists()) {
                        deleteRec(dir);
                        copyAssetFolder(getAssets(), "nodejs-project", dir.getAbsolutePath());
                        if (updated) saveUpdateTime();
                    }
                    File data = new File(files, "tkdata");
                    if (!data.exists()) data.mkdirs();

                    // 等一会儿看本机是否已有人在跑（防止重复启动占用端口）
                    if (alive("http://127.0.0.1:8899")) {
                        booted = true;
                        return;
                    }
                    NodeBridge.startNodeWithArguments(new String[]{
                            "node", new File(dir, "main.js").getAbsolutePath(), data.getAbsolutePath()
                    });
                } catch (Throwable t) {
                    Log.e(TAG, "内嵌 Node 启动失败", t);
                } finally {
                    started = false;
                }
            }, "tk-node").start();
        }
    }

    private static boolean alive(String base) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/api/health").openConnection();
            c.setConnectTimeout(800);
            c.setReadTimeout(800);
            return c.getResponseCode() == 200;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private boolean wasAPKUpdated() {
        SharedPreferences prefs = getSharedPreferences("NODEJS_MOBILE_PREFS", MODE_PRIVATE);
        long previous = prefs.getLong("LastUpdateTime", 0);
        long last = 1;
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            last = pi.lastUpdateTime;
        } catch (PackageManager.NameNotFoundException e) { /* 忽略 */ }
        return last != previous;
    }

    private void saveUpdateTime() {
        long last = 1;
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            last = pi.lastUpdateTime;
        } catch (PackageManager.NameNotFoundException e) { /* 忽略 */ }
        getSharedPreferences("NODEJS_MOBILE_PREFS", MODE_PRIVATE).edit().putLong("LastUpdateTime", last).apply();
    }

    private static void deleteRec(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) for (File k : kids) deleteRec(k);
        }
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    private static void copyAssetFolder(AssetManager am, String from, String to) throws IOException {
        String[] files = am.list(from);
        if (files == null) files = new String[0];
        if (files.length == 0) {
            File out = new File(to);
            File parent = out.getParentFile();
            if (parent != null && !parent.exists()) parent.mkdirs();
            InputStream in = am.open(from);
            OutputStream os = new FileOutputStream(out);
            try {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                os.flush();
            } finally {
                try { in.close(); } catch (Exception e) { /* 忽略 */ }
                try { os.close(); } catch (Exception e) { /* 忽略 */ }
            }
            return;
        }
        File dir = new File(to);
        if (!dir.exists()) dir.mkdirs();
        for (String name : files) copyAssetFolder(am, from + "/" + name, to + "/" + name);
    }
}
