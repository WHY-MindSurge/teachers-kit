<template>
  <div class="page">
    <div class="grid" style="grid-template-columns: 320px 1fr">
      <div class="card">
        <div class="profile">
          <el-avatar :size="64" class="avatar">{{ (store.user?.name || '师')[0] }}</el-avatar>
          <div class="pname">{{ store.user?.name }}</div>
          <div class="muted tiny">账号 {{ store.user?.account }}</div>
        </div>
        <el-divider />
        <el-form label-position="top">
          <el-form-item label="姓名"><el-input v-model="form.name" /></el-form-item>
          <el-form-item label="邮箱"><el-input v-model="form.email" /></el-form-item>
          <el-form-item label="学校"><el-input v-model="form.school" /></el-form-item>
          <el-button type="primary" class="w-full" @click="saveProfile">保存资料</el-button>
        </el-form>
      </div>

      <div>
        <div class="card">
          <div class="card-title">修改密码</div>
          <el-form label-position="top" style="max-width: 420px">
            <el-form-item label="原密码"><el-input v-model="pwd.oldPassword" type="password" show-password /></el-form-item>
            <el-form-item label="新密码"><el-input v-model="pwd.newPassword" type="password" show-password /></el-form-item>
            <el-button @click="changePwd">确认修改</el-button>
          </el-form>
        </div>

        <div class="card mt16">
          <div class="card-title">外观</div>
          <div class="row">
            <span class="muted">主题</span>
            <el-radio-group :model-value="store.theme" @change="(v: any) => store.setTheme(v)">
              <el-radio-button value="light">浅色</el-radio-button>
              <el-radio-button value="dark">深色</el-radio-button>
            </el-radio-group>
          </div>
        </div>

        <div v-if="hasAndroid" class="card mt16">
          <div class="card-title">手机端连接设置</div>
          <div class="muted tiny" style="line-height: 1.8; margin-bottom: 10px">
            默认使用手机里内置的教师工作台服务（本机数据）。如果需要改为连接电脑端服务，填电脑的局域网地址或公网地址即可。
          </div>
          <div class="row" style="gap: 8px">
            <el-input v-model="serverUrl" placeholder="http://192.168.3.x:8899" style="max-width: 320px" />
            <el-button type="primary" :icon="'Connection'" @click="saveServer">保存并连接</el-button>
            <el-button :icon="'RefreshLeft'" @click="resetServer">恢复本机服务</el-button>
          </div>
          <div class="muted tiny" style="margin-top: 8px">
            当前：{{ serverIsLocal ? '本机内置服务' : '外部服务器 ' + serverUrl }}
          </div>
        </div>

        <div class="card mt16">
          <div class="card-title">多设备同步（电脑 / 手机自动接管）</div>
          <div v-if="sync.status.keySet" class="sync-on">
            <div class="row">
              <span class="muted">同步码</span>
              <b class="sync-key">{{ sync.status.key }}</b>
              <el-button size="small" @click="copyKey">复制</el-button>
            </div>
            <div class="muted tiny" style="line-height: 1.8; margin-top: 6px">
              在其他设备（另一台电脑）的「我的 → 多设备同步」里点「用同步码加入」，输完这个码即可自动同步；
              数据保存在每台设备本地，任何一台开着服务都能接管，本机数据版本 {{ sync.status.rev }}。
            </div>
            <div v-if="sync.status.peers.length" class="peer-list">
              <div v-for="p in sync.status.peers" :key="p.deviceId" class="peer">
                <span :class="['dot', p.online ? 'on' : 'off']"></span>
                {{ p.deviceId.slice(0, 8) }} · {{ p.ip }}:{{ p.port }} · {{ p.online ? '在线' : '离线' }} · 版本 {{ p.rev }}
              </div>
            </div>
            <div v-else class="muted tiny" style="margin-top: 6px">暂未发现其他设备（同一 Wi-Fi 下打开本应用即会自动发现）</div>
            <div class="row" style="margin-top: 10px">
              <el-button size="small" @click="runSync">立即同步</el-button>
              <el-button size="small" @click="rotateKey">重新生成同步码</el-button>
              <el-button size="small" @click="offSync">关闭同步</el-button>
            </div>
          </div>
          <div v-else>
            <div class="muted tiny" style="line-height: 1.8">
              开启后，本机数据会与同一 Wi-Fi 下使用同一同步码的其他设备自动互相同步；
              某台设备关闭服务后，另一台开着服务的设备可以直接接管。
            </div>
            <div class="row" style="margin-top: 10px">
              <el-button type="primary" size="small" @click="setupSync">开启同步（本机生成同步码）</el-button>
              <el-input v-model="joinKey" size="small" placeholder="已在其他设备开启？输入同步码" style="width: 190px" />
              <el-button size="small" @click="joinSync">用同步码加入</el-button>
            </div>
          </div>
        </div>

        <div class="card mt16">
          <div class="card-title">访问地址（同一 Wi-Fi 直接访问，无需内网穿透）</div>
          <div v-if="addr.lan.length">
            <div v-for="u in addr.lan" :key="u" class="row addr-line">
              <span class="muted tiny">局域网</span>
              <code class="addr">{{ u }}</code>
              <el-button size="small" @click="copy(u)">复制</el-button>
            </div>
            <div class="muted tiny" style="line-height: 1.8; margin-top: 6px">
              手机/平板连接同一个 Wi-Fi 后，浏览器打开上面的地址即可；手机端在「手机端连接设置」里填它也能直连电脑。
            </div>
          </div>
          <div v-else class="muted tiny">未检测到局域网地址：请确认电脑已连接 Wi-Fi 或网线。</div>
          <div v-if="addr.publicUrl" class="row addr-line" style="margin-top: 8px">
            <span class="muted tiny">公网</span>
            <code class="addr">{{ addr.publicUrl }}</code>
            <el-button size="small" @click="copy(addr.publicUrl)">复制</el-button>
          </div>
          <div class="muted tiny" style="line-height: 1.8; margin-top: 6px">
            跨网络（不同 Wi-Fi/4G）才需要公网地址或内网穿透；同一 Wi-Fi 下不需要 ngrok。
          </div>
        </div>

        <div class="card mt16">
          <div class="card-title">数据与部署</div>
          <div class="muted" style="line-height: 1.9; font-size: 13px">
            所有数据保存在本机 <code>data/teachers-kit.db</code>（SQLite），不依赖任何云端服务。<br />
            备份：直接复制该文件即可；恢复：覆盖回原路径后重启服务。<br />
            前端源码在 <code>app/</code>，后端源码在 <code>server/</code>，可自由修改。
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { authApi, syncApi, systemApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const form = reactive({ name: '', email: '', school: '' })
const pwd = reactive({ oldPassword: '', newPassword: '' })
const joinKey = ref('')
const addr = reactive({ lan: [] as string[], publicUrl: '' })
const androidBridge = (window as any).AndroidApp
const hasAndroid = !!androidBridge
const serverUrl = ref('')
const serverIsLocal = ref(true)
const sync = reactive({ status: { keySet: false, key: '', fp: '', rev: 0, device: '', peers: [] as any[] } })
let syncTimer: any = null

async function loadAddresses() {
  try {
    const r: any = await systemApi.addresses()
    addr.lan = Array.isArray(r?.lan) ? r.lan : []
    addr.publicUrl = String(r?.publicUrl || '')
  } catch (e) { /* 忽略 */ }
}
function loadServerUrl() {
  if (!hasAndroid) return
  try {
    const u = String(androidBridge.getServerUrl() || '')
    serverIsLocal.value = Boolean(androidBridge.isLocal())
    serverUrl.value = serverIsLocal.value ? '' : u
  } catch (e) { /* 忽略 */ }
}
function saveServer() {
  if (!hasAndroid) return
  const u = serverUrl.value.trim()
  if (!u) return ElMessage.warning('请输入服务器地址')
  if (!/^https?:\/\//i.test(u)) serverUrl.value = 'http://' + u
  androidBridge.setServerUrl(serverUrl.value)
  ElMessage.success('已保存，正在连接…')
}
function resetServer() {
  if (!hasAndroid) return
  androidBridge.resetServer()
  serverIsLocal.value = true
  serverUrl.value = ''
  ElMessage.success('已恢复本机服务')
}
function copy(text: string) {
  navigator.clipboard?.writeText(text)
  ElMessage.success('已复制：' + text)
}

async function loadSync() {
  try { sync.status = await syncApi.status() } catch (e) { /* 老版本服务无此接口时忽略 */ }
}
async function setupSync() {
  const r: any = await syncApi.setup({})
  ElMessage.success(`同步已开启，同步码：${r.key}（其他设备用它加入）`)
  await loadSync()
}
async function rotateKey() {
  await ElMessageBox.confirm('重新生成后，其他设备需要用新同步码重新加入，确定？', '重新生成同步码', { type: 'warning' })
  const r: any = await syncApi.setup({ force: true })
  ElMessage.success(`新同步码：${r.key}`)
  await loadSync()
}
async function offSync() {
  await ElMessageBox.confirm('关闭后本机不再与其他设备同步（本机数据保留），确定？', '关闭同步', { type: 'warning' })
  await syncApi.off()
  ElMessage.success('已关闭同步')
  await loadSync()
}
async function joinSync() {
  const k = joinKey.value.trim()
  if (k.length < 4) return ElMessage.warning('请输入其他设备上的同步码')
  await ElMessageBox.confirm('加入后会清空本机现有数据，并用同步码从其他设备拉取全量数据，确定？', '用同步码加入', { type: 'warning' })
  await syncApi.join(k)
  ElMessage.success('已加入同步，正在拉取数据…')
  joinKey.value = ''
  setTimeout(() => location.reload(), 1500)
}
async function runSync() {
  await syncApi.run()
  await loadSync()
  ElMessage.success('已同步')
}
function copyKey() {
  navigator.clipboard?.writeText(sync.status.key)
  ElMessage.success('同步码已复制')
}

async function saveProfile() {
  const u = await authApi.profile(form)
  store.user = { ...store.user, ...u }
  ElMessage.success('已保存')
}
async function changePwd() {
  if (!pwd.oldPassword || !pwd.newPassword) return ElMessage.warning('请填写原密码与新密码')
  await authApi.password(pwd)
  pwd.oldPassword = ''; pwd.newPassword = ''
  ElMessage.success('密码已修改')
}

onMounted(async () => {
  const u = await authApi.me()
  store.user = u
  form.name = u.name || ''; form.email = u.email || ''; form.school = u.school || ''
  await loadAddresses()
  loadServerUrl()
  await loadSync()
  syncTimer = setInterval(loadSync, 4000)
})
onBeforeUnmount(() => clearInterval(syncTimer))
</script>

<style scoped>
.profile { text-align: center; padding: 10px 0; }
.avatar { background: var(--app-primary); font-size: 24px; }
.pname { font-size: 17px; font-weight: 700; margin-top: 8px; }
.tiny { font-size: 12px; }
.sync-key { font-family: ui-monospace, Consolas, monospace; letter-spacing: 2px; font-size: 18px; color: var(--app-primary); }
.addr-line { gap: 8px; margin: 4px 0; }
.addr { font-family: ui-monospace, Consolas, monospace; font-size: 13px; color: var(--app-primary); }
.peer-list { margin-top: 8px; border-top: 1px dashed var(--app-border); padding-top: 8px; }
.peer { font-size: 12px; color: var(--app-muted); padding: 3px 0; display: flex; align-items: center; gap: 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; background: #c0c4cc; }
.dot.on { background: #18a058; }
.dot.off { background: #c0c4cc; }
</style>
