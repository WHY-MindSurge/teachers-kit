<template>
  <div class="login-page">
    <div class="login-card">
      <div class="brand">
        <div class="brand-mark">师</div>
        <h1>教师工作台</h1>
        <p class="muted">让每位同学的每份作业都有迹可循</p>
      </div>

      <el-tabs v-model="tab" class="tabs">
        <el-tab-pane label="扫码登录" name="qr" />
        <el-tab-pane label="密码登录" name="pwd" />
        <el-tab-pane label="家长激活" name="invite" />
        <el-tab-pane label="短信" name="code" />
      </el-tabs>

      <!-- 扫码登录：手机已登录后扫一扫，电脑直接登录 -->
      <div v-if="tab === 'qr'" class="qr-pane">
        <div class="qr-box">
          <img v-if="qr.img" :src="qr.img" alt="登录二维码" class="qr-img" />
          <div v-else class="qr-placeholder">生成中…</div>
          <div v-if="qr.status === 'expired'" class="qr-mask">二维码已过期</div>
        </div>
        <p class="qr-tip" :class="qr.status">
          <template v-if="qr.status === 'approved'">已确认，正在登录…</template>
          <template v-else-if="qr.status === 'expired'">二维码已过期，点下方按钮刷新</template>
          <template v-else>用手机（已登录的家长端/老师端）扫一扫，确认登录</template>
        </p>
        <el-button class="w-full" :loading="qrBusy" @click="refreshQr">刷新二维码</el-button>
        <p v-if="qrBase && qrBase !== origin" class="muted tiny center">手机扫码地址：{{ qrBase }}</p>
        <p class="muted tiny center">手机第一次用？点「家长激活」，输入邀请码 + 孩子学生码即可</p>
      </div>

      <el-form v-else-if="tab === 'pwd'" :model="form" label-position="top" @submit.prevent="submit">
        <el-form-item label="账号">
          <el-input v-model="form.account" placeholder="请输入账号" size="large" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="form.password" type="password" show-password placeholder="请输入密码" size="large" @keyup.enter="submit" />
        </el-form-item>
        <el-form-item v-if="mode === 'register'" label="姓名">
          <el-input v-model="form.name" placeholder="请输入姓名" size="large" />
        </el-form-item>
        <el-button type="primary" size="large" class="w-full" :loading="loading" @click="submit">
          {{ mode === 'login' ? '登录' : '注册并登录' }}
        </el-button>
      </el-form>

      <!-- 家长激活：邀请码 + 学生码，不需要短信 -->
      <el-form v-else-if="tab === 'invite'" :model="inviteForm" label-position="top" @submit.prevent="submitInvite">
        <el-form-item label="班级家长邀请码（可留空）">
          <el-input v-model="inviteForm.inviteCode" maxlength="8" placeholder="老师给的家长邀请码" size="large" />
        </el-form-item>
        <el-form-item label="孩子的学生码">
          <el-input v-model="inviteForm.studentCode" maxlength="16" placeholder="学生码（学生码贴纸/家长码页上）" size="large" @keyup.enter="submitInvite" />
        </el-form-item>
        <el-button type="primary" size="large" class="w-full" :loading="loading" @click="submitInvite">
          激活并登录
        </el-button>
        <p class="muted tiny center">激活后手机端保持登录，以后电脑端扫二维码即可</p>
      </el-form>

      <!-- 短信验证码（可选，配置短信通道后可用） -->
      <el-form v-else :model="codeForm" label-position="top" @submit.prevent="submitCode">
        <el-form-item label="我是">
          <el-radio-group v-model="role">
            <el-radio-button value="teacher">老师</el-radio-button>
            <el-radio-button value="parent">家长</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="手机号">
          <el-input v-model="codeForm.phone" maxlength="11" placeholder="请输入 11 位手机号" size="large" />
        </el-form-item>
        <el-form-item label="验证码">
          <div class="code-row">
            <el-input v-model="codeForm.code" maxlength="6" placeholder="6 位验证码" size="large" @keyup.enter="submitCode" />
            <el-button size="large" :disabled="counting > 0" :loading="sending" @click="sendCode">
              {{ counting > 0 ? `${counting}s` : '获取验证码' }}
            </el-button>
          </div>
        </el-form-item>
        <el-button type="primary" size="large" class="w-full" :loading="loading" @click="submitCode">
          登录
        </el-button>
        <div v-if="devCode" class="dev-code">
          演示验证码：<b>{{ devCode }}</b>（未接入短信通道，验证码直接显示）
        </div>
        <div v-else-if="smsMode === 'live'" class="dev-code live">
          短信通道：{{ smsLabel }} · 验证码将发送到手机
        </div>
      </el-form>

      <div class="row-between mt16">
        <el-button v-if="tab === 'pwd'" link type="primary" @click="toggle">{{ mode === 'login' ? '还没有账号？创建账号' : '已有账号？去登录' }}</el-button>
        <span v-else-if="tab === 'code'" class="muted tiny">没有账号？验证码登录会自动创建</span>
        <span v-else class="muted tiny">演示账号 demo / 123456</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import QRCode from 'qrcode'
import { useUserStore } from '@/stores/user'
import { authApi, systemApi } from '@/api'

const router = useRouter()
const route = useRoute()
const store = useUserStore()
const tab = ref<'qr' | 'pwd' | 'invite' | 'code'>('qr')
const mode = ref<'login' | 'register'>('login')
const role = ref<'teacher' | 'parent'>('teacher')
const loading = ref(false)
const sending = ref(false)
const counting = ref(0)
const devCode = ref('')
const smsMode = ref<'demo' | 'live'>('demo')
const smsLabel = ref('')
const form = reactive({ account: '', password: '', name: '' })
const codeForm = reactive({ phone: '', code: '' })
const inviteForm = reactive({ inviteCode: '', studentCode: '' })

const qr = reactive({ ticket: '', img: '', status: 'pending' as 'pending' | 'approved' | 'expired' })
const qrBusy = ref(false)
const origin = location.origin
const qrBase = ref('')
let qrTimer: any = null

async function loadAddresses() {
  try {
    const r: any = await systemApi.addresses()
    const pub = String(r?.publicUrl || '').replace(/\/+$/, '')
    const lan: string[] = Array.isArray(r?.lan) ? r.lan : []
    qrBase.value = pub || lan[0] || origin
  } catch (e) {
    qrBase.value = origin
  }
}

function landing() {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  if (redirect) return redirect
  return store.user?.role === 'parent' ? '/parent' : '/workspace'
}

async function refreshQr() {
  if (qrBusy.value) return
  qrBusy.value = true
  clearInterval(qrTimer)
  try {
    qr.status = 'pending'
    const r: any = await authApi.qrCreate()
    qr.ticket = r.ticket
    const base = (qrBase.value || origin).replace(/\/+$/, '')
    qr.img = await QRCode.toDataURL(`${base}/#/scan?t=${r.ticket}`, {
      width: 240, margin: 1, errorCorrectionLevel: 'M'
    })
    qrTimer = setInterval(pollQr, 2000)
  } catch (e: any) {
    ElMessage.error(e?.message || '二维码生成失败')
  } finally {
    qrBusy.value = false
  }
}

async function pollQr() {
  if (!qr.ticket || qr.status !== 'pending') return
  try {
    const r: any = await authApi.qrPoll(qr.ticket)
    if (r?.status === 'approved' && r.token) {
      clearInterval(qrTimer)
      qr.status = 'approved'
      await store.adopt(r)
      ElMessage.success('扫码成功，欢迎回来')
      router.push(landing())
    } else if (r?.status === 'expired') {
      qr.status = 'expired'
      clearInterval(qrTimer)
    }
  } catch (e) { /* 轮询失败忽略，继续等 */ }
}

watch(tab, (t) => {
  if (t !== 'qr') clearInterval(qrTimer)
  if (t === 'qr' && (!qr.ticket || qr.status === 'expired')) refreshQr()
})

onMounted(async () => {
  await loadAddresses()
  refreshQr()
  try {
    const s: any = await authApi.smsStatus()
    if (s?.mode === 'live') { smsMode.value = 'live'; smsLabel.value = s.label || '' }
  } catch (e) { /* 查询失败按演示模式处理 */ }
})

onBeforeUnmount(() => clearInterval(qrTimer))

function toggle() {
  mode.value = mode.value === 'login' ? 'register' : 'login'
}

function startCountdown() {
  counting.value = 60
  const t = setInterval(() => {
    counting.value--
    if (counting.value <= 0) clearInterval(t)
  }, 1000)
}

async function sendCode() {
  if (!/^1[3-9]\d{9}$/.test(codeForm.phone)) return ElMessage.warning('请输入正确的 11 位手机号')
  sending.value = true
  try {
    devCode.value = ''
    const r: any = await authApi.sendCode(codeForm.phone.trim())
    startCountdown()
    if (r?.devCode) {
      devCode.value = r.devCode
      codeForm.code = r.devCode
      ElMessage.success('演示验证码已填入')
    } else {
      ElMessage.success('验证码已发送，请查看手机短信')
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '发送失败')
  } finally {
    sending.value = false
  }
}

async function submitCode() {
  if (!/^1[3-9]\d{9}$/.test(codeForm.phone)) return ElMessage.warning('请输入正确的手机号')
  if (!/^\d{6}$/.test(codeForm.code)) return ElMessage.warning('请输入 6 位验证码')
  loading.value = true
  try {
    const data: any = await store.loginCode(codeForm.phone.trim(), codeForm.code.trim(), role.value)
    ElMessage.success('欢迎回来')
    if (role.value === 'parent' || data?.user?.role === 'parent') router.push(landing() || '/parent')
    else router.push('/workspace')
  } catch (e: any) {
    ElMessage.error(e?.message || '登录失败')
  } finally {
    loading.value = false
  }
}

async function submitInvite() {
  if (!inviteForm.studentCode.trim()) return ElMessage.warning('请输入孩子的学生码')
  loading.value = true
  try {
    const data: any = await store.adopt(await authApi.loginInvite(inviteForm.inviteCode.trim(), inviteForm.studentCode.trim()))
    ElMessage.success(`已激活：${data?.student?.name || ''}`)
    router.push(landing())
  } catch (e: any) {
    ElMessage.error(e?.message || '激活失败')
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!form.account || !form.password) return ElMessage.warning('请输入账号和密码')
  loading.value = true
  try {
    if (mode.value === 'login') await store.login(form.account.trim(), form.password)
    else await store.register(form.account.trim(), form.password, form.name || form.account)
    ElMessage.success('欢迎回来')
    router.push(landing())
  } catch (e: any) {
    if (e?.message && !e.message.includes('服务器')) ElMessage.error(e.message)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  height: 100vh; display: grid; place-items: center;
  background: radial-gradient(1200px 600px at 30% 20%, rgba(47,107,255,.12), transparent 60%), var(--app-bg);
}
.login-card { width: 380px; background: var(--app-card); border: 1px solid var(--app-border); border-radius: 16px; padding: 26px 28px; }
.brand { text-align: center; margin-bottom: 10px; }
.brand-mark {
  width: 44px; height: 44px; border-radius: 12px; background: var(--app-primary); color: #fff;
  display: grid; place-items: center; font-size: 20px; font-weight: 700; margin: 0 auto 10px;
}
.brand h1 { font-size: 22px; margin: 0 0 6px; }
.brand p { margin: 0 0 12px; font-size: 13px; }
.tabs { margin-bottom: 8px; }
.qr-pane { text-align: center; }
.qr-box { position: relative; width: 240px; height: 240px; margin: 6px auto 10px; border-radius: 12px; background: #fff; display: grid; place-items: center; overflow: hidden; }
.qr-img { width: 240px; height: 240px; display: block; }
.qr-placeholder { color: #999; font-size: 13px; }
.qr-mask { position: absolute; inset: 0; background: rgba(255,255,255,.92); display: grid; place-items: center; color: #666; font-size: 14px; }
.qr-tip { font-size: 13px; color: var(--app-text); margin: 0 0 12px; }
.qr-tip.expired { color: #d03050; }
.qr-tip.approved { color: #18a058; }
.code-row { display: flex; gap: 8px; width: 100%; }
.code-row .el-input { flex: 1; }
.dev-code { margin-top: 12px; padding: 8px 10px; border-radius: 8px; background: rgba(47,107,255,.08); font-size: 13px; color: var(--app-text); }
.dev-code.live { background: rgba(0,180,90,.10); }
.tiny { font-size: 12px; }
.center { text-align: center; margin-top: 10px; }
</style>
