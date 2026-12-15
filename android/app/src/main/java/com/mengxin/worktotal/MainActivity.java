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

/**
 * 作业统计大师 · 安卓端
 * 只是把老师的网页装进一个全屏浏览器：第一屏填一次服务器地址（局域网 http://192.168.x.x:8899
 * 或公网 https://xxx.ngrok-free.app），之后打开就是工作台/家长端。
 */
public class MainActivity extends Activity {

    private static final String PREFS = "teacherskit";
    private static final String KEY_URL = "server_url";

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
                v.loadUrl(r.getUrl().toString());
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) {
                    Toast.makeText(MainActivity.this,
                            "连不上服务器，请检查手机和电脑是否同一网络，或点右上角重新填地址",
                            Toast.LENGTH_LONG).show();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient());

        String url = prefs().getString(KEY_URL, "");
        if (url == null || url.isEmpty()) {
            askServer(null);
        } else {
            web.loadUrl(url);
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private void askServer(String hint) {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("http://192.168.1.100:8899");
        String saved = prefs().getString(KEY_URL, "");
        if (saved != null && !saved.isEmpty()) input.setText(saved);
        input.setSelectAllOnFocus(true);

        new AlertDialog.Builder(this)
                .setTitle(hint == null ? "连接老师电脑" : hint)
                .setMessage("在老师电脑上打开「作业统计大师」，登录页会显示局域网地址（192.168.x.x:8899）或公网地址，填到下面。")
                .setView(input)
                .setCancelable(false)
                .setPositiveButton("连接", (d, w) -> {
                    String u = input.getText().toString().trim();
                    if (!u.startsWith("http://") && !u.startsWith("https://")) u = "http://" + u;
                    while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
                    prefs().edit().putString(KEY_URL, u).apply();
                    web.loadUrl(u);
                })
                .setNegativeButton("退出", (d, w) -> finish())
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
