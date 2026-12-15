<template>
  <div class="layout">
    <aside class="sidebar" :class="{ collapsed }">
      <div class="logo" @click="$router.push('/workspace')">
        <div class="logo-mark">师</div>
        <span v-show="!collapsed" class="logo-text">教师工作台</span>
      </div>
      <el-menu :default-active="active" :collapse="collapsed" class="menu" :collapse-transition="false" @select="go">
        <el-menu-item v-for="m in menus" :key="m.path" :index="m.path">
          <el-icon><component :is="m.icon" /></el-icon>
          <template #title>{{ m.title }}</template>
        </el-menu-item>
      </el-menu>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="row">
          <el-button text :icon="collapsed ? 'Expand' : 'Fold'" @click="collapsed = !collapsed" />
          <el-breadcrumb separator="/">
            <el-breadcrumb-item :to="{ path: '/workspace' }">首页</el-breadcrumb-item>
            <el-breadcrumb-item v-if="route.meta.title && route.path !== '/workspace'">{{ route.meta.title }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="row">
          <el-select v-model="classId" placeholder="选择班级" size="default" style="width: 160px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <el-button text :icon="store.theme === 'dark' ? 'Sunny' : 'Moon'" @click="store.toggleTheme()" />
          <el-dropdown @command="onCommand">
            <span class="user">
              <el-avatar :size="28">{{ (store.user?.name || '师')[0] }}</el-avatar>
              <span class="uname">{{ store.user?.name || '未登录' }}</span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="my">个人中心</el-dropdown-item>
                <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>
      <main class="content">
        <router-view v-slot="{ Component }">
          <component :is="Component" />
        </router-view>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { authApi } from '@/api'

const store = useUserStore()
const route = useRoute()
const router = useRouter()
const collapsed = ref(false)
const classId = ref(store.currentClassId)

const menus = [
  { path: '/workspace', title: '首页', icon: 'HomeFilled' },
  { path: '/classes', title: '班级', icon: 'School' },
  { path: '/students', title: '学生', icon: 'User' },
  { path: '/classroom', title: '课堂', icon: 'Reading' },
  { path: '/works', title: '作业', icon: 'Notebook' },
  { path: '/behavior', title: '行为', icon: 'Star' },
  { path: '/report', title: '分析中心', icon: 'DataAnalysis' },
  { path: '/stucode', title: '学生码', icon: 'Postcard' },
  { path: '/my', title: '我的', icon: 'UserFilled' },
  { path: '/readbook', title: '教程', icon: 'Reading' }
]

const active = computed(() => '/' + (route.path.split('/')[1] || 'workspace'))
const go = (p: string) => router.push(p)

function onClassChange(id: string) {
  store.setClass(id)
  window.dispatchEvent(new CustomEvent('tk-class-change', { detail: id }))
}

async function onCommand(cmd: string) {
  if (cmd === 'logout') {
    try { await authApi.logout?.() } catch (e) { }
    store.logout()
    router.push('/login')
  } else if (cmd === 'my') {
    router.push('/my')
  }
}

onMounted(async () => {
  if (!store.user) {
    try { await store.fetchMe() } catch (e) { }
  }
  if (!store.classes.length) {
    try { await store.loadClasses() } catch (e) { }
  }
  classId.value = store.currentClassId
})
</script>

<style scoped>
.layout { display: flex; height: 100vh; overflow: hidden; }
.sidebar {
  width: 210px; flex: 0 0 210px; background: var(--app-sidebar);
  border-right: 1px solid var(--app-border); display: flex; flex-direction: column;
  transition: width .18s ease, flex-basis .18s ease;
}
.sidebar.collapsed { width: 64px; flex-basis: 64px; }
.logo { display: flex; align-items: center; gap: 10px; padding: 16px 16px 12px; cursor: pointer; }
.logo-mark {
  width: 30px; height: 30px; border-radius: 8px; background: var(--app-primary);
  color: #fff; display: grid; place-items: center; font-weight: 700; flex: 0 0 30px;
}
.logo-text { font-weight: 700; font-size: 16px; white-space: nowrap; }
.menu { border-right: none; background: transparent; flex: 1; }
.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.topbar {
  height: 56px; flex: 0 0 56px; display: flex; align-items: center; justify-content: space-between;
  padding: 0 18px; background: var(--app-card); border-bottom: 1px solid var(--app-border);
}
.content { flex: 1; overflow: auto; }
.user { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.uname { font-size: 14px; }
</style>
