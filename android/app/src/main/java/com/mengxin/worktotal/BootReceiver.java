package com.mengxin.worktotal;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 开机 / 应用更新后自动拉起本机服务 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try { KitService.start(context.getApplicationContext()); } catch (Exception e) { /* 忽略 */ }
    }
}
