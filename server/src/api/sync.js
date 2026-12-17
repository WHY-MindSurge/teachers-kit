'use strict';
/** 多设备同步接口：状态 / 设置同步码 / 加入 / 拉取变更 */
const { all, get } = require('../db');
const sync = require('../sync');

function okKey(req) {
  return (req.headers['x-tk-sync'] || '') === sync.syncKey();
}

module.exports = (route) => {
  // Android 客户端探测「是否有设备在提供服务」
  route('GET', '/api/health', () => ({
    ok: true, app: 'teachers-kit', device: sync.deviceId(), rev: sync.rev()
  }));

  route('GET', '/api/sync/status', () => ({
    device: sync.deviceId(),
    keySet: !!sync.syncKey(),
    key: sync.syncKey(),
    fp: sync.syncKey() ? sync.fp(sync.syncKey()) : '',
    rev: sync.rev(),
    peers: sync.peersList(),
    discoveryPort: Number(process.env.TK_SYNC_PORT || 8898)
  }));

  /** 第一台设备：设置/查看同步码；force=1 时重新生成 */
  route('POST', '/api/sync/setup', ({ body }) => {
    const key = body?.force ? sync.newKey() : (String(body?.key || '').trim().toUpperCase() || sync.syncKey() || sync.newKey());
    const r = sync.setKey(key);
    return { key: r.key, fp: r.fp };
  });

  /** 新设备：用同步码加入（清空本机数据，从对端拉全量） */
  route('POST', '/api/sync/join', ({ body }) => {
    const key = String(body?.key || '').trim().toUpperCase();
    if (!key) throw new Error('请输入同步码');
    const r = sync.setKey(key, { wipeLocal: true });
    return { key: r.key, fp: r.fp };
  });

  route('POST', '/api/sync/off', () => {
    const { run } = require('../db');
    run("DELETE FROM sync_meta WHERE k = 'sync_key'");
    return { ok: true };
  });

  /** 供其他设备拉取变更（用同步码鉴权，无需登录令牌） */
  route('GET', '/api/sync/ops', ({ req, query }) => {
    if (!okKey(req)) throw new Error('同步码不匹配');
    const since = Math.max(0, Number(query.get('since') || 0));
    const limit = Math.min(1000, Math.max(1, Number(query.get('limit') || 500)));
    const ops = all('SELECT rev, origin, origin_rev, tbl, row_id, op, data, ts FROM sync_ops WHERE rev > ? ORDER BY rev LIMIT ?', since, limit);
    return { ops, rev: sync.rev(), device: sync.deviceId() };
  });

  /** 手动触发一次同步（界面按钮） */
  route('POST', '/api/sync/run', async () => {
    const key = sync.syncKey();
    if (!key) throw new Error('还没设置同步码');
    await sync.tick();
    return { peers: sync.peersList() };
  });
};
