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
import { onMounted, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { authApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const form = reactive({ name: '', email: '', school: '' })
const pwd = reactive({ oldPassword: '', newPassword: '' })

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
})
</script>

<style scoped>
.profile { text-align: center; padding: 10px 0; }
.avatar { background: var(--app-primary); font-size: 24px; }
.pname { font-size: 17px; font-weight: 700; margin-top: 8px; }
.tiny { font-size: 12px; }
</style>
