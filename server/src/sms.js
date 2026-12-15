'use strict';
/**
 * 短信通道（可选）。
 *
 * 本地默认不启短信：验证码直接返回给前端显示，方便自己/演示使用。
 * 想让家长收到真实短信，有两种做法：
 *   1) 自建短信网关 / 用中转服务：设置环境变量
 *        TK_SMS_PROVIDER=webhook
 *        TK_SMS_WEBHOOK_URL=https://你的网关/api/sms
 *      服务器会 POST {"phone":"138...","code":"123456"} 到该地址。
 *   2) 直接接阿里云/腾讯云短信：在 send() 里替换成官方 SDK 调用即可。
 */
function send(phone, code) {
  const provider = process.env.TK_SMS_PROVIDER || '';
  if (provider === 'webhook') {
    const url = process.env.TK_SMS_WEBHOOK_URL;
    if (!url) throw new Error('缺少 TK_SMS_WEBHOOK_URL');
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, code })
    }).catch(e => console.error('[sms] 发送失败', e.message));
    return true;
  }
  throw new Error('短信通道未配置（TK_SMS_PROVIDER=' + provider + '）');
}

module.exports = { send };
