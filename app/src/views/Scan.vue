<template>
  <div class="scan-page">
    <div class="scan-card">
      <div class="icon" :class="state">
        <span v-if="state === 'working'">…</span>
        <span v-else-if="state === 'ok'">✓</span>
        <span v-else>!</span>
      </div>
      <h2>{{ title }}</h2>
      <p class="muted">{{ message }}</p>
      <el-button v-if="state !== 'working'" type="primary" class="w-full" @click="goHome">
        {{ isParent ? '回到孩子页面' : '进入工作台' }}
      </el-button>
      <el-button v-if="state === 'fail'" class="w-full" @click="retry">重试确认</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getToken } from '@/api/http'
import { authApi } from '@/api'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const router = useRouter()
const store = useUserStore()
const state = ref<'working' | 'ok' | 'fail'>('working')
const message = ref('正在确认登录…')

const isParent = computed(() => store.user?.role === 'parent')
const title = computed(() => state.value === 'ok' ? '电脑端已登录' : state.value === 'fail' ? '确认失败' : '正在确认')

function ticket() {
  return String(route.query.t || '')
}

async function approve() {
  const t = ticket()
  if (!t) {
    state.value = 'fail'
    message.value = '二维码参数缺失，请在电脑上刷新二维码后重新扫'
    return
  }
  state.value = 'working'
  message.value = '正在确认登录…'
  try {
    const r: any = await authApi.qrApprove(t)
    state.value = 'ok'
    message.value = `${r?.name || '你'}，这台手机已确认电脑登录。可以关掉本页了。`
  } catch (e: any) {
    state.value = 'fail'
    message.value = e?.message || '二维码已失效，请回到电脑刷新二维码'
  }
}

function goHome() {
  router.push(isParent.value ? '/parent' : '/workspace')
}

function retry() {
  approve()
}

onMounted(async () => {
  if (!getToken()) {
    router.replace({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (!store.user) {
    try { await store.fetchMe() } catch (e) { /* token 失效时 http 会跳回登录 */ }
  }
  if (!getToken()) return
  await approve()
})
</script>

<style scoped>
.scan-page { min-height: 100vh; display: grid; place-items: center; background: var(--app-bg); padding: 20px; }
.scan-card { width: 340px; background: var(--app-card); border: 1px solid var(--app-border); border-radius: 16px; padding: 28px 24px; text-align: center; }
.icon { width: 64px; height: 64px; border-radius: 50%; margin: 0 auto 14px; display: grid; place-items: center; font-size: 30px; font-weight: 700; }
.icon.working { background: rgba(47,107,255,.12); color: var(--app-primary); }
.icon.ok { background: rgba(24,160,88,.14); color: #18a058; }
.icon.fail { background: rgba(208,48,80,.12); color: #d03050; }
h2 { margin: 0 0 8px; font-size: 19px; }
p { margin: 0 0 18px; font-size: 13px; line-height: 1.6; }
.w-full + .w-full { margin-top: 8px; }
</style>
