package com.mengxin.worktotal;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.view.Menu;
import android.view.MenuItem;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.Toast;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * 作业统计大师 · 安卓端
 * 1) 启动即拉起前台服务，把内嵌 Node 服务跑在本机（127.0.0.1:8899），
 *    本机与其他设备的「教师工作台」数据自动同步（默认同步码）；
 * 2) 本机服务未就绪时，自动回退到上次可用地址 / 内置公网地址；
 * 3) 右上角菜单可手动改服务器地址，也能切到别的设备开的服务。
 */
public class MainActivity extends Activity {

    private static final String PREFS = "teacherskit";
    private static final String KEY_URL = "server_url";
    private static final String KEY_LAST_GOOD = "last_good";
    private static final String KEY_BATTERY = "battery_asked";
    /** 本机服务地址（手机自己跑的 Node 服务） */
    private static final String LOCAL_URL = "http://127.0.0.1:8899";
    /** 内置公网兜底地址（改域名时与桌面端一起发版） */
    private static final String DEFAULT_URL = "https://lent-stays-knapsack.ngrok-free.dev";

    private WebView web;
    private long lastBack = 0;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if ("tk://retry".equals(u)) { probeAndLoad(); return true; }
                if ("tk://settings".equals(u)) { askServer("修改服务器地址"); return true; }
                if (u.startsWith("http://") || u.startsWith("https://")) {
                    v.loadUrl(u, ngrokHeaders());
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                if (url != null && url.startsWith("http")) {
                    prefs().edit().putString(KEY_LAST_GOOD, trim(url)).apply();
                }
                v.evaluateJavascript(
                        "(function(){try{" +
                        "var t=document.body?document.body.innerText:'';" +
                        "if(!/You are about to visit|ERR_NGROK/i.test(t))return 'skip';" +
                        "var a=document.querySelectorAll('a,button');" +
                        "for(var i=0;i<a.length;i++){if(/Visit Site/i.test(a[i].textContent||'')){a[i].click();return 'clicked'}}" +
                        "return 'none'}catch(e){return 'err'}})()", null);
                // 旧版 WebView 不支持新语法时页面会白屏：检测空 body 并给出提示
                v.evaluateJavascript(
                        "(function(){setTimeout(function(){try{" +
                        "var b=document.body;if(b&&b.innerText.trim()===''){" +
                        "var d=document.createElement('div');d.style='position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;background:#f5f7fb;padding:24px;font:14px/1.7 sans-serif;color:#1f2d3d';" +
                        "d.innerHTML='<b>页面脚本未能运行</b><br/><br/>可能是系统 WebView 版本过旧。请在应用商店更新「Android System WebView」，或用 Chrome 浏览器打开本地址。';" +
                        "b.appendChild(d);}}catch(e){}},2500)})()", null);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) showOffline();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage msg) {
                android.util.Log.d("TKWEB", msg.message() + " @" + msg.sourceId() + ":" + msg.lineNumber());
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        WebView.setWebContentsDebuggingEnabled(true);

        askPermissionsOnce();
        // 开启应用即启动内嵌服务（前台服务 + 常驻通知）
        KitService.start(this);
        probeAndLoad();
    }

    /** 通知权限 + 忽略电池优化（一次），尽量让后台服务活久一点 */
    private void askPermissionsOnce() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            try { requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 9); } catch (Exception e) { /* 忽略 */ }
        }
        if (!prefs().getBoolean(KEY_BATTERY, false)) {
            prefs().edit().putBoolean(KEY_BATTERY, true).apply();
            try {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                    Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    i.setData(Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                }
            } catch (Exception e) { /* 部分机型无此页面，忽略 */ }
        }
    }

    /** 先等本机服务就绪（最多 20 秒），再依次探测手填/上次可用/内置公网地址 */
    private void probeAndLoad() {
        new Thread(() -> {
            for (int i = 0; i < 40; i++) {
                if (alive(LOCAL_URL)) {
                    runOnUiThread(() -> open(LOCAL_URL));
                    return;
                }
                try { Thread.sleep(500); } catch (InterruptedException e) { return; }
            }
            for (String base : remoteCandidates()) {
                if (alive(base)) {
                    runOnUiThread(() -> open(base));
                    return;
                }
            }
            runOnUiThread(this::showOffline);
        }).start();
    }

    private String[] remoteCandidates() {
        Set<String> set = new LinkedHashSet<>();
        String saved = prefs().getString(KEY_URL, "");
        if (saved != null && !saved.isEmpty() && !saved.startsWith(LOCAL_URL)) set.add(trim(saved));
        String last = prefs().getString(KEY_LAST_GOOD, "");
        if (last != null && !last.isEmpty() && !last.startsWith(LOCAL_URL)) set.add(trim(last));
        set.add(DEFAULT_URL);
        return set.toArray(new String[0]);
    }

    private boolean alive(String base) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/api/health").openConnection();
            c.setConnectTimeout(2500);
            c.setReadTimeout(2500);
            c.setRequestProperty("ngrok-skip-browser-warning", "1");
            return c.getResponseCode() == 200;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void open(String base) {
        prefs().edit().putString(KEY_LAST_GOOD, trim(base)).apply();
        web.loadUrl(trim(base), ngrokHeaders());
    }

    private static String trim(String u) { while (u.endsWith("/")) u = u.substring(0, u.length() - 1); return u; }

    /** 本机服务还没起来且远端不通：显示等待页，每 6 秒自动重试 */
    private void showOffline() {
        String html = "<!doctype html><html><head><meta charset='utf-8'>" +
                "<meta name='viewport' content='width=device-width,initial-scale=1'>" +
                "<style>body{font-family:system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;" +
                "display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f5f7fb;color:#1f2d3d}" +
                ".box{max-width:340px;padding:28px;text-align:center}" +
                "h2{font-size:20px;margin:0 0 10px}p{color:#64748b;font-size:14px;line-height:1.7}" +
                "button{margin-top:16px;width:100%;padding:12px;border:0;border-radius:10px;background:#2f6bff;color:#fff;font-size:15px}" +
                "a{display:block;margin-top:10px;color:#2f6bff;font-size:13px;text-decoration:none}" +
                ".dot{font-size:12px;color:#94a3b8;margin-top:12px}</style></head><body><div class='box'>" +
                "<h2>正在启动本机服务…</h2>" +
                "<p>手机正在准备内嵌服务（首次启动需要几秒）。<br/>也可以点下方按钮重试，或切换到电脑/其他设备的地址。</p>" +
                "<p style='font-size:12px'>连电脑：先在下方设置里填写电脑地址 <b>http://电脑IP:8899</b>（同一 Wi-Fi，电脑端「我的」页可看到局域网地址）。</p>" +
                "<button onclick=\"location='tk://retry'\">立即重试</button>" +
                "<a href=\"tk://settings\">修改服务器地址</a>" +
                "<div class='dot'>每 6 秒自动重试一次…</div></div>" +
                "<script>setTimeout(function(){location='tk://retry'},6000)</script></body></html>";
        web.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
    }

    private Map<String, String> ngrokHeaders() {
        Map<String, String> h = new HashMap<>();
        h.put("ngrok-skip-browser-warning", "1");
        return h;
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private void askServer(String hint) {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("http://192.168.1.100:8899 或 https://你的域名");
        String saved = prefs().getString(KEY_URL, LOCAL_URL);
        input.setText(saved == null || saved.isEmpty() ? LOCAL_URL : saved);
        input.setSelectAllOnFocus(true);

        new AlertDialog.Builder(this)
                .setTitle(hint == null ? "服务器地址" : hint)
                .setMessage("默认用本机内嵌服务（http://127.0.0.1:8899）；填局域网地址可连电脑上的服务，改回本机地址即可恢复。")
                .setView(input)
                .setCancelable(false)
                .setPositiveButton("连接", (d, w) -> {
                    String u = input.getText().toString().trim();
                    if (!u.startsWith("http://") && !u.startsWith("https://")) u = "http://" + u;
                    while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
                    prefs().edit().putString(KEY_URL, u).apply();
                    web.loadUrl(u, ngrokHeaders());
                })
                .setNegativeButton("恢复本机", (d, w) -> {
                    prefs().edit().remove(KEY_URL).apply();
                    probeAndLoad();
                })
                .setNeutralButton("取消", null)
                .show();
    }

    /** 供网页「我的 → 手机端连接设置」调用，不再用右上角菜单弹窗 */
    public class Bridge {
        @JavascriptInterface
        public String getServerUrl() {
            String u = prefs().getString(KEY_URL, "");
            return u == null || u.isEmpty() ? LOCAL_URL : u;
        }

        @JavascriptInterface
        public boolean isLocal() {
            String u = prefs().getString(KEY_URL, "");
            return u == null || u.isEmpty() || u.startsWith(LOCAL_URL);
        }

        @JavascriptInterface
        public void setServerUrl(String url) {
            if (url == null) return;
            String u = url.trim();
            if (u.isEmpty()) { resetServer(); return; }
            if (!u.startsWith("http://") && !u.startsWith("https://")) u = "http://" + u;
            while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
            final String target = u;
            prefs().edit().putString(KEY_URL, target).apply();
            runOnUiThread(() -> {
                Toast.makeText(MainActivity.this, "已保存服务器地址", Toast.LENGTH_SHORT).show();
                if (target.startsWith(LOCAL_URL)) probeAndLoad(); else open(target);
            });
        }

        @JavascriptInterface
        public void resetServer() {
            prefs().edit().remove(KEY_URL).apply();
            runOnUiThread(() -> {
                Toast.makeText(MainActivity.this, "已恢复本机服务", Toast.LENGTH_SHORT).show();
                probeAndLoad();
            });
        }
    }

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(0, 2, 0, "刷新");
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        if (item.getItemId() == 2) {
            web.reload();
            return true;
        }
        return super.onOptionsItemSelected(item);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBack < 2000) {
            super.onBackPressed();
        } else {
            lastBack = now;
            Toast.makeText(this, "再按一次退出", Toast.LENGTH_SHORT).show();
        }
    }
}
