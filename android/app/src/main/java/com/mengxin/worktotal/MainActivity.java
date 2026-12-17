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

import java.util.HashMap;
import java.util.Map;

/**
 * 作业统计大师 · 安卓端
 * 内置公网地址，打开即用；如需切换，右上角菜单可改服务器地址。
 */
public class MainActivity extends Activity {

    private static final String PREFS = "teacherskit";
    private static final String KEY_URL = "server_url";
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
                if (u.startsWith("http://") || u.startsWith("https://")) {
                    v.loadUrl(u, ngrokHeaders());
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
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
                if (r.isForMainFrame()) {
                    Toast.makeText(MainActivity.this,
                            "连不上服务器：网络不通或隧道已关闭；点右上角「服务器地址」可改成局域网地址",
                            Toast.LENGTH_LONG).show();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient());

        String url = prefs().getString(KEY_URL, DEFAULT_URL);
        if (url == null || url.isEmpty()) url = DEFAULT_URL;
        web.loadUrl(url, ngrokHeaders());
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
