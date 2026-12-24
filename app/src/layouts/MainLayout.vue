<template>
  <div class="layout">
    <aside class="sidebar" :class="{ collapsed }">
      <div class="logo" @click="$router.push('/workspace')">
        <div class="logo-mark">师</div>
        <div v-show="!collapsed" class="logo-body">
          <span class="logo-text">教师工作台</span>
          <span class="logo-sub">作业 · 课堂 · 班级</span>
        </div>
      </div>

      <nav class="nav">
        <template v-for="group in menuGroups" :key="group.label">
          <div v-show="!collapsed" class="nav-label">{{ group.label }}</div>
          <router-link
            v-for="m in group.items" :key="m.path" :to="m.path"
            class="nav-item" :class="{ active: active === m.path }"
          >
            <el-icon :size="17"><component :is="m.icon" /></el-icon>
            <span v-show="!collapsed" class="nav-text">{{ m.title }}</span>
          </router-link>
        </template>
      </nav>

      <div class="sidebar-foot" v-show="!collapsed">
        <div class="foot-line">{{ store.classes.length }} 个班级</div>
        <div class="foot-sub">{{ store.user?.role === 'admin' ? '全局管理视图' : '按班级管理学生与作业' }}</div>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="row" style="gap: 10px">
          <button class="icon-btn" :title="collapsed ? '展开菜单' : '收起菜单'" @click="collapsed = !collapsed">
            <el-icon><component :is="collapsed ? 'Expand' : 'Fold'" /></el-icon>
          </button>
          <div class="crumb">
            <span class="crumb-home" @click="$router.push('/workspace')">首页</span>
            <span v-if="route.meta.title" class="crumb-sep">/</span>
            <span v-if="route.meta.title" class="crumb-now">{{ route.meta.title }}</span>
          </div>
        </div>
        <div class="row" style="gap: 10px">
          <el-select v-if="store.classes.length" v-model="classId" size="default" style="width: 172px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <span v-if="roleText" class="role-chip">{{ roleText }}</span>
          <button class="icon-btn" :title="store.theme === 'dark' ? '浅色模式' : '深色模式'" @click="store.toggleTheme()">
            <el-icon><component :is="store.theme === 'dark' ? 'Sunny' : 'Moon'" /></el-icon>
          </button>
          <el-dropdown @command="onCommand">
            <span class="user">
              <el-avatar :size="30" class="user-avatar">{{ (store.user?.name || '师')[0] }}</el-avatar>
              <span class="uname">{{ store.user?.name || '未登录' }}</span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="my">个人设置</el-dropdown-item>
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

const teaching = [
  { path: '/workspace', title: '首页', icon: 'HomeFilled' },
  { path: '/classes', title: '班级', icon: 'School' },
  { path: '/students', title: '学生', icon: 'User' },
  { path: '/classroom', title: '课堂', icon: 'Reading' },
  { path: '/works', title: '作业', icon: 'Notebook' },
  { path: '/behavior', title: '行为', icon: 'Star' },
  { path: '/report', title: '分析中心', icon: 'DataAnalysis' }
]
const tools = [
  { path: '/stucode', title: '学生码', icon: 'Postcard' },
  { path: '/readbook', title: '使用教程', icon: 'Reading' },
  { path: '/my', title: '我的设置', icon: 'Setting' }
]

const menuGroups = computed(() => {
  const groups: any[] = [{ label: '教学', items: teaching }]
  if (store.user?.role === 'admin') {
    groups.push({ label: '管理', items: [{ path: '/admin', title: '管理后台', icon: 'Monitor' }] })
  }
  groups.push({ label: '工具', items: tools })
  return groups
})

const roleText = computed(() => {
  const r = store.user?.role
  if (r === 'admin') return '管理员'
  if (r === 'parent') return '家长'
  return '教师'
})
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
  if (store.user?.role !== 'parent' && !store.classes.length) {
    try { await store.loadClasses() } catch (e) { }
  }
  classId.value = store.currentClassId
})
</script>

<style scoped>
.layout { display: flex; height: 100vh; overflow: hidden; }
.sidebar {
  width: 224px; flex: 0 0 224px; background: var(--app-sidebar); color: var(--app-sidebar-text);
  display: flex; flex-direction: column; transition: width .18s ease, flex-basis .18s ease;
}
.sidebar.collapsed { width: 68px; flex-basis: 68px; }
.logo { display: flex; align-items: center; gap: 11px; padding: 20px 16px 16px; cursor: pointer; }
.logo-mark {
  width: 34px; height: 34px; border-radius: 8px; background: var(--app-sidebar-text); color: var(--app-sidebar);
  display: grid; place-items: center; font-family: "Songti SC", "STSong", serif; font-size: 19px; font-weight: 700; flex: 0 0 34px;
}
.logo-body { display: flex; flex-direction: column; line-height: 1.25; white-space: nowrap; }
.logo-text { font-family: "Songti SC", "STSong", "Noto Serif SC", serif; font-weight: 700; font-size: 17px; letter-spacing: .04em; }
.logo-sub { font-size: 11px; color: var(--app-sidebar-muted); margin-top: 3px; letter-spacing: .08em; }

.nav { flex: 1; overflow-y: auto; padding: 4px 10px 10px; }
.nav-label { font-size: 11px; letter-spacing: .16em; color: var(--app-sidebar-muted); padding: 14px 8px 6px; opacity: .8; }
.nav-item {
  display: flex; align-items: center; gap: 11px; padding: 9px 10px; margin: 2px 0; border-radius: 7px;
  color: var(--app-sidebar-muted); text-decoration: none; font-size: 14px; position: relative;
  transition: background .14s ease, color .14s ease;
}
.nav-item:hover { background: rgba(255, 255, 255, .055); color: var(--app-sidebar-text); }
.nav-item.active { background: rgba(255, 255, 255, .09); color: #fffaf0; font-weight: 600; }
.nav-item.active::before {
  content: ''; position: absolute; left: -10px; top: 8px; bottom: 8px; width: 3px; border-radius: 0 3px 3px 0;
  background: var(--app-sidebar-text);
}
.nav-text { white-space: nowrap; }
.sidebar-foot { padding: 14px 18px 18px; border-top: 1px solid rgba(255, 255, 255, .08); }
.foot-line { font-size: 13px; color: var(--app-sidebar-text); }
.foot-sub { font-size: 11px; color: var(--app-sidebar-muted); margin-top: 2px; }

.main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.topbar {
  height: 56px; flex: 0 0 56px; display: flex; align-items: center; justify-content: space-between;
  padding: 0 22px; background: var(--app-card); border-bottom: 1px solid var(--app-border);
}
.icon-btn {
  width: 32px; height: 32px; display: inline-grid; place-items: center; border: 1px solid transparent;
  background: transparent; color: var(--app-muted); border-radius: 7px; cursor: pointer;
}
.icon-btn:hover { background: var(--app-bg); color: var(--app-text); border-color: var(--app-border); }
.crumb { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--app-muted); }
.crumb-home { cursor: pointer; }
.crumb-home:hover { color: var(--app-text); }
.crumb-sep { opacity: .5; }
.crumb-now { color: var(--app-text); font-weight: 600; }
.role-chip {
  font-size: 12px; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--app-border);
  color: var(--app-muted); background: var(--app-bg); letter-spacing: .04em;
}
.user { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.user-avatar { background: var(--app-primary-soft); color: var(--app-primary); font-weight: 600; border: 1px solid var(--app-border); }
.uname { font-size: 13px; color: var(--app-text); }
.content { flex: 1; overflow: auto; background: var(--app-bg); }
</style>
