package com.mengxin.worktotal;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.text.InputType;
import android.view.Menu;
import android.view.MenuItem;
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
 * 打开时先探测「哪台设备在提供服务」（保存的地址 → 上次可用地址 → 内置公网地址），
 * 有一台活着就直接用；全都连不上时显示等待页，每 6 秒自动重试（任一台电脑重新开启服务即可接管）。
 * 右上角菜单可改服务器地址。手机本身不跑服务端（需要完整 Node 运行时），只做客户端自动切换。
 */
public class MainActivity extends Activity {

    private static final String PREFS = "teacherskit";
    private static final String KEY_URL = "server_url";
    private static final String KEY_LAST_GOOD = "last_good";
    /** 内置公网地址（改域名时和桌面端一起发版即可） */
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
                // ngrok 免费版首次会拦一层「You are about to visit… / Visit Site」，
                // WebView 里自动点掉，家长不用手动操作。
                v.evaluateJavascript(
                        "(function(){try{" +
                        "var t=document.body?document.body.innerText:'';" +
                        "if(!/You are about to visit|ERR_NGROK/i.test(t))return 'skip';" +
                        "var a=document.querySelectorAll('a,button');" +
                        "for(var i=0;i<a.length;i++){if(/Visit Site/i.test(a[i].textContent||'')){a[i].click();return 'clicked'}}" +
                        "return 'none'}catch(e){return 'err'}})()", null);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) showOffline();
            }
        });
        web.setWebChromeClient(new WebChromeClient());

        probeAndLoad();
    }

    /** 依次探测候选地址，第一台活着的就用；全都不行则显示等待页 */
    private void probeAndLoad() {
        final String[] cands = candidates();
        new Thread(() -> {
            for (String base : cands) {
                if (alive(base)) {
                    runOnUiThread(() -> open(base));
                    return;
                }
            }
            runOnUiThread(this::showOffline);
        }).start();
    }

    private String[] candidates() {
        Set<String> set = new LinkedHashSet<>();
        String saved = prefs().getString(KEY_URL, "");
        if (saved != null && !saved.isEmpty()) set.add(trim(saved));
        String last = prefs().getString(KEY_LAST_GOOD, "");
        if (last != null && !last.isEmpty()) set.add(trim(last));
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

    /** 没有任何设备在提供服务：显示等待页，每 6 秒自动重试（任一设备重新开启服务即自动恢复） */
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
                "<h2>没有检测到可用的服务</h2>" +
                "<p>请在任意一台装了本应用的电脑上打开它（服务会自动运行并互相同步），<br/>或检查网络后重试。</p>" +
                "<button onclick=\"location='tk://retry'\">立即重试</button>" +
                "<a href=\"tk://settings\">修改服务器地址</a>" +
                "<div class='dot'>每 6 秒自动检测一次…</div></div>" +
                "<script>setTimeout(function(){location='tk://retry'},6000)</script></body></html>";
        web.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
    }

    /** 让请求带上 ngrok 跳过提醒页的头，避免免费版首次访问被拦 */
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
        String saved = prefs().getString(KEY_URL, DEFAULT_URL);
        input.setText(saved == null || saved.isEmpty() ? DEFAULT_URL : saved);
        input.setSelectAllOnFocus(true);

        new AlertDialog.Builder(this)
                .setTitle(hint == null ? "服务器地址" : hint)
                .setMessage("默认已内置公网地址；只有换电脑/换隧道时才需要改。老师电脑登录页会显示局域网地址。")
                .setView(input)
                .setCancelable(false)
                .setPositiveButton("连接", (d, w) -> {
                    String u = input.getText().toString().trim();
                    if (!u.startsWith("http://") && !u.startsWith("https://")) u = "http://" + u;
                    while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
                    prefs().edit().putString(KEY_URL, u).apply();
                    web.loadUrl(u, ngrokHeaders());
                })
                .setNegativeButton("取消", null)
                .show();
    }

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(0, 1, 0, "服务器地址");
        menu.add(0, 2, 1, "刷新");
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        if (item.getItemId() == 1) {
            askServer("修改服务器地址");
            return true;
        }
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
