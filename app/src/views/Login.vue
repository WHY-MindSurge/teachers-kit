<template>
  <div class="login-page">
    <div class="login-card">
      <div class="brand">
        <div class="brand-mark">师</div>
        <h1>教师工作台</h1>
        <p class="muted">让每位同学的每份作业都有迹可循</p>
      </div>

      <el-form :model="form" label-position="top" @submit.prevent="submit">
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

      <div class="row-between mt16">
        <el-button link type="primary" @click="toggle">{{ mode === 'login' ? '还没有账号？创建账号' : '已有账号？去登录' }}</el-button>
        <span class="muted tiny">演示账号 demo / 123456</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const store = useUserStore()
const mode = ref<'login' | 'register'>('login')
const loading = ref(false)
const form = reactive({ account: '', password: '', name: '' })

function toggle() {
  mode.value = mode.value === 'login' ? 'register' : 'login'
}

async function submit() {
  if (!form.account || !form.password) return ElMessage.warning('请输入账号和密码')
  loading.value = true
  try {
    if (mode.value === 'login') await store.login(form.account.trim(), form.password)
    else await store.register(form.account.trim(), form.password, form.name || form.account)
    ElMessage.success('欢迎回来')
    router.push('/workspace')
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
.login-card { width: 380px; background: var(--app-card); border: 1px solid var(--app-border); border-radius: 16px; padding: 30px 28px; }
.brand { text-align: center; margin-bottom: 18px; }
.brand-mark {
  width: 44px; height: 44px; border-radius: 12px; background: var(--app-primary); color: #fff;
  display: grid; place-items: center; font-size: 20px; font-weight: 700; margin: 0 auto 10px;
}
.brand h1 { font-size: 22px; margin: 0 0 6px; }
.brand p { margin: 0 0 12px; font-size: 13px; }
.tiny { font-size: 12px; }
</style>
