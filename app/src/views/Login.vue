<template>
  <div class="login-page">
    <div class="login-card">
      <div class="brand">
        <div class="brand-mark">师</div>
        <h1>教师工作台</h1>
        <p class="muted">让每位同学的每份作业都有迹可循</p>
      </div>

      <el-tabs v-model="tab" class="tabs">
        <el-tab-pane label="账号登录" name="login" />
        <el-tab-pane label="家长激活" name="invite" />
        <el-tab-pane label="注册教师" name="register" />
        <el-tab-pane label="扫码登录" name="qr" />
        <el-tab-pane label="短信登录" name="code" />
      </el-tabs>

      <!-- 账号密码登录（老师 / 已激活家长通用，默认页签） -->
      <template v-if="tab === 'login'">
        <el-form :model="form" label-position="top" @submit.prevent="submit">
          <el-form-item label="手机号 / 账号">
            <el-input v-model="form.account" placeholder="老师账号或家长手机号" size="large" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input v-model="form.password" type="password" show-password placeholder="请输入密码" size="large" @keyup.enter="submit" />
          </el-form-item>
          <el-button type="primary" size="large" class="w-full" :loading="loading" @click="submit">
            登录
          </el-button>
          <p class="muted tiny center">老师账号直接登录，无需绑定孩子；演示账号 demo / 123456</p>
          <div class="switch-line">
            <span class="muted tiny">家长第一次使用？</span>
            <a class="link" @click="tab = 'invite'">用邀请码激活绑定孩子</a>
          </div>
        </el-form>
      </template>

      <!-- 家长首次激活：邀请码 + 学生码 + 手机号 + 自设密码 -->
      <template v-else-if="tab === 'invite'">
        <el-form :model="inviteForm" label-position="top" @submit.prevent="submitInvite">
          <p class="muted tiny center" style="margin: 0 0 10px">
            仅家长首次使用需要填写：老师会给「家长邀请码」，孩子有「学生码」。老师登录请回到「账号登录」。
          </p>
          <el-form-item label="班级家长邀请码">
            <el-input v-model="inviteForm.inviteCode" maxlength="8" placeholder="老师给的家长邀请码（一次性）" size="large" />
          </el-form-item>
          <el-form-item label="孩子的学生码">
            <el-input v-model="inviteForm.studentCode" maxlength="16" placeholder="学生码（学生码贴纸/家长码页上）" size="large" />
          </el-form-item>
          <el-form-item label="手机号（以后登录用）">
            <el-input v-model="inviteForm.phone" maxlength="11" placeholder="请输入 11 位手机号" size="large" />
          </el-form-item>
          <el-form-item label="设置登录密码（至少 6 位）">
            <el-input v-model="inviteForm.password" type="password" show-password maxlength="32" placeholder="请设置 6-32 位登录密码" size="large" @keyup.enter="submitInvite" />
          </el-form-item>
          <el-button type="primary" size="large" class="w-full" :loading="loading" @click="submitInvite">
            激活并登录
          </el-button>
          <p class="muted tiny center">邀请码只能用一次，激活后自动失效；家长请找班主任要新的邀请码</p>
          <div class="switch-line">
            <span class="muted tiny">已有账号？</span>
            <a class="link" @click="tab = 'login'">用手机号 / 账号 + 密码登录</a>
          </div>
        </el-form>
      </template>

      <!-- 教师账号注册：账号 + 密码 -->
      <el-form v-else-if="tab === 'register'" :model="regForm" label-position="top" @submit.prevent="submitRegister">
        <el-form-item label="姓名（选填）">
          <el-input v-model="regForm.name" maxlength="20" placeholder="如：王老师" size="large" />
        </el-form-item>
        <el-form-item label="账号">
          <el-input v-model="regForm.account" maxlength="20" placeholder="3-20 位字母、数字或下划线" size="large" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="regForm.password" type="password" show-password maxlength="32" placeholder="请设置 6-32 位登录密码" size="large" @keyup.enter="submitRegister" />
        </el-form-item>
        <el-form-item label="确认密码">
          <el-input v-model="regForm.password2" type="password" show-password maxlength="32" placeholder="再输入一次密码" size="large" @keyup.enter="submitRegister" />
        </el-form-item>
        <el-button type="primary" size="large" class="w-full" :loading="loading" @click="submitRegister">
          注册并登录
        </el-button>
        <p class="muted tiny center" style="line-height: 1.8">
          每位老师使用独立账号，只能管理自己的班级；需要一起管理同一班级时，让班主任把「老师邀请码」发给你，在「班级 → 加入班级」输入即可协作。<br />
          家长不在此注册，请用「家长激活」。
        </p>
      </el-form>

      <!-- 扫码登录：手机已登录后扫一扫，电脑直接登录 -->
      <div v-else-if="tab === 'qr'" class="qr-pane">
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
        <p class="muted tiny center">手机第一次用？点「家长激活」，输入邀请码 + 孩子学生码 + 手机号 + 密码即可</p>
      </div>

      <!-- 短信验证码（可选，配置短信通道后可用；不能新建账号） -->
      <el-form v-else :model="codeForm" label-position="top" @submit.prevent="submitCode">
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
        <span v-if="tab === 'code'" class="muted tiny">手机号需要先激活才能登录</span>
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
const tab = ref<'login' | 'invite' | 'register' | 'qr' | 'code'>('login')
const loading = ref(false)
const sending = ref(false)
const counting = ref(0)
const devCode = ref('')
const smsMode = ref<'demo' | 'live'>('demo')
const smsLabel = ref('')
const form = reactive({ account: '', password: '' })
const regForm = reactive({ name: '', account: '', password: '', password2: '' })
const codeForm = reactive({ phone: '', code: '' })
const inviteForm = reactive({ inviteCode: '', studentCode: '', phone: '', password: '' })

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
  try {
    const s: any = await authApi.smsStatus()
    if (s?.mode === 'live') { smsMode.value = 'live'; smsLabel.value = s.label || '' }
  } catch (e) { /* 查询失败按演示模式处理 */ }
})

onBeforeUnmount(() => clearInterval(qrTimer))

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
    const data: any = await store.loginCode(codeForm.phone.trim(), codeForm.code.trim(), 'parent')
    ElMessage.success('欢迎回来')
    router.push(data?.user?.role === 'parent' ? '/parent' : '/workspace')
  } catch (e: any) {
    ElMessage.error(e?.message || '登录失败')
  } finally {
    loading.value = false
  }
}

async function submitInvite() {
  if (!inviteForm.inviteCode.trim()) return ElMessage.warning('请输入老师给的家长邀请码')
  if (!inviteForm.studentCode.trim()) return ElMessage.warning('请输入孩子的学生码')
  if (!/^1[3-9]\d{9}$/.test(inviteForm.phone)) return ElMessage.warning('请输入正确的 11 位手机号')
  if (inviteForm.password.length < 6) return ElMessage.warning('请设置至少 6 位的登录密码')
  loading.value = true
  try {
    const data: any = await store.adopt(await authApi.loginInvite({
      inviteCode: inviteForm.inviteCode.trim(),
      studentCode: inviteForm.studentCode.trim(),
      phone: inviteForm.phone.trim(),
      password: inviteForm.password
    }))
    ElMessage.success(`已激活：${data?.student?.name || ''}，以后请用手机号 + 密码登录`)
    router.push(landing())
  } catch (e: any) {
    ElMessage.error(e?.message || '激活失败')
  } finally {
    loading.value = false
  }
}

async function submitRegister() {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(regForm.account.trim())) return ElMessage.warning('账号需为 3-20 位字母、数字或下划线')
  if (regForm.password.length < 6) return ElMessage.warning('密码至少 6 位')
  if (regForm.password !== regForm.password2) return ElMessage.warning('两次输入的密码不一致')
  loading.value = true
  try {
    const data: any = await authApi.registerTeacher(regForm.account.trim(), regForm.password, regForm.name.trim())
    await store.adopt(data)
    ElMessage.success('注册成功，已开启多设备同步')
    router.push(landing())
  } catch (e: any) {
    ElMessage.error(e?.message || '注册失败')
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!form.account || !form.password) return ElMessage.warning('请输入手机号/账号和密码')
  loading.value = true
  try {
    await store.login(form.account.trim(), form.password)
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
.switch-line { margin-top: 12px; text-align: center; }
.switch-line .link { color: var(--app-primary); font-size: 12px; cursor: pointer; }
.switch-line .link:hover { text-decoration: underline; }
</style>
