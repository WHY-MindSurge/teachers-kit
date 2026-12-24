<template>
  <div class="parent-page">
    <header class="top">
      <div class="brand">
        <div class="brand-mark">师</div>
        <div>
          <div class="title">教师工作台 · 家长端</div>
          <div class="sub">{{ store.user?.name || '家长' }} · 只读查看自己孩子</div>
        </div>
      </div>
      <div class="ops">
        <el-button v-if="detail" size="small" text @click="detail = null">返回</el-button>
        <el-button size="small" text @click="logout">退出</el-button>
      </div>
    </header>

    <!-- 未选择孩子：孩子列表 -->
    <main v-if="!detail" class="main">
      <div v-if="loading" class="empty">加载中…</div>
      <div v-else-if="!children.length" class="card empty">
        <div class="empty-title">还没有绑定孩子</div>
        <div class="muted tiny" style="line-height: 1.8">
          请先在登录页点「家长激活」，用老师提供的班级家长邀请码 + 孩子学生码 + 手机号完成激活。<br />
          激活后班主任会在后台确认，你就能在这里看到孩子的积分、作业与评语。
        </div>
      </div>

      <template v-else>
        <div v-for="c in children" :key="c.id" class="card child-card" @click="openChild(c.id)">
          <div class="child-main">
            <div class="child-name">{{ c.name }}</div>
            <div class="muted tiny">{{ c.className }} · 学号 {{ c.code || '-' }}</div>
          </div>
          <div class="child-score">
            <div class="score">{{ c.total }}</div>
            <div class="muted tiny">积分 · 班级第 {{ c.rank }}/{{ c.classmates }}</div>
          </div>
        </div>
        <div class="muted tiny center" style="margin-top: 10px">需要绑定其他孩子？请退出后重新使用对应的家校邀请码激活。</div>
      </template>
    </main>

    <!-- 孩子详情 -->
    <main v-else class="main">
      <div class="card head-card">
        <div>
          <div class="child-name">{{ detail.student.name }}</div>
          <div class="muted tiny">{{ detail.className }} · 学号 {{ detail.student.code || '-' }}</div>
        </div>
        <div class="child-score">
          <div class="score">{{ detail.total }}</div>
          <div class="muted tiny">班级第 {{ detail.rank }}/{{ detail.classmates }}</div>
        </div>
      </div>

      <div v-if="detail.categories?.length" class="chips">
        <span v-for="c in detail.categories" :key="c.name" class="chip">
          {{ c.name || '其他' }} · {{ c.count }} 次 / {{ c.score > 0 ? '+' : '' }}{{ c.score }} 分
        </span>
      </div>

      <el-tabs v-model="tab" class="tabs">
        <el-tab-pane label="积分明细" name="score" />
        <el-tab-pane label="作业与评语" name="work" />
        <el-tab-pane :label="unreadCount ? `老师消息 (${unreadCount})` : '老师消息'" name="msg" />
      </el-tabs>

      <div v-if="tab === 'score'">
        <div v-if="!detail.records?.length" class="card empty muted">还没有加减分记录</div>
        <div v-for="(r, i) in detail.records" :key="i" class="card rec">
          <div class="rec-row">
            <span class="rec-reason">{{ r.reason || r.source }}</span>
            <span class="rec-delta" :class="r.delta >= 0 ? 'up' : 'down'">{{ r.delta > 0 ? '+' : '' }}{{ r.delta }}</span>
          </div>
          <div class="muted tiny">{{ r.created_at }}</div>
        </div>
      </div>

      <div v-else-if="tab === 'work'">
        <div v-if="!detail.works?.length" class="card empty muted">还没有老师可见的作业</div>
        <div v-for="w in detail.works" :key="w.id" class="card rec">
          <div class="rec-row">
            <span class="rec-reason">{{ w.title }}</span>
            <el-tag size="small" :type="w.status === '已完成' || w.status === '已交' ? 'success' : 'info'">{{ w.status }}</el-tag>
          </div>
          <div class="muted tiny">{{ w.workDate }}<span v-if="w.subject"> · {{ w.subject }}</span></div>
          <div v-if="w.score !== null && w.score !== undefined" class="work-score">得分 {{ w.score }}</div>
          <div v-if="w.comment" class="work-comment">老师评语：{{ w.comment }}</div>
          <div v-if="!w.comment && w.score === null" class="muted tiny">老师暂未公开分数/评语</div>
        </div>
      </div>

      <div v-else>
        <div v-if="!msgs.length" class="card empty muted">还没有收到老师消息</div>
        <div v-for="m in msgs" :key="m.id" class="card rec msg-card" :class="{ unread: !m.read_at }" @click="readMsg(m)">
          <div class="rec-row">
            <span class="rec-reason">{{ m.title }}</span>
            <span v-if="!m.read_at" class="unread-dot">未读</span>
          </div>
          <div class="msg-content">{{ m.content }}</div>
          <div class="muted tiny">{{ m.sender_name || '老师' }} · {{ m.created_at }}</div>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'
import { parentApi } from '@/api'

interface MessageRow {
  id: string
  student_id: string
  title: string
  content: string
  sender_name?: string
  created_at: string
  read_at: string | null
}

const router = useRouter()
const store = useUserStore()
const loading = ref(false)
const children = ref<any[]>([])
const detail = ref<any>(null)
const tab = ref<'score' | 'work' | 'msg'>('score')
const msgs = ref<MessageRow[]>([])

const unreadCount = computed(() => msgs.value.filter((m) => !m.read_at).length)

async function load() {
  loading.value = true
  try {
    children.value = await parentApi.children() || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

async function openChild(id: string) {
  try {
    detail.value = await parentApi.child(id)
    tab.value = 'score'
    await loadMsgs(detail.value.student.id)
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败')
  }
}

async function loadMsgs(studentId: string) {
  try {
    const all: any = await parentApi.messages()
    msgs.value = (all || []).filter((m: MessageRow) => m.student_id === studentId)
  } catch (e) {
    msgs.value = []
  }
}

async function readMsg(m: MessageRow) {
  if (m.read_at) return
  try {
    await parentApi.readMessage(m.id)
    m.read_at = new Date().toISOString().slice(0, 19).replace('T', ' ')
  } catch (e) { }
}

function logout() {
  store.logout()
  router.push('/login')
}

onMounted(async () => {
  try { await store.fetchMe() } catch (e) {}
  await load()
})
</script>

<style scoped>
.parent-page { min-height: 100vh; background: var(--app-bg); padding-bottom: 30px; }
.top {
  max-width: 560px; margin: 0 auto; padding: 14px 16px; display: flex; justify-content: space-between; align-items: center;
  background: var(--app-card); border-bottom: 1px solid var(--app-border); position: sticky; top: 0; z-index: 5;
}
.brand { display: flex; gap: 10px; align-items: center; }
.brand-mark {
  width: 36px; height: 36px; border-radius: 9px; background: var(--app-sidebar); color: #fff;
  display: grid; place-items: center; font-family: "Songti SC", "STSong", serif; font-size: 19px; font-weight: 700;
}
.title { font-family: "Songti SC", "STSong", serif; font-weight: 700; font-size: 15px; letter-spacing: .02em; }
.sub { font-size: 12px; color: var(--app-muted); margin-top: 2px; }
.main { max-width: 560px; margin: 0 auto; padding: 12px 16px; }
.card { background: var(--app-card); border: 1px solid var(--app-border); border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; }
.empty { text-align: center; padding: 24px 14px; }
.empty-title { font-weight: 600; margin-bottom: 6px; font-family: "Songti SC", "STSong", serif; }
.child-card { display: flex; justify-content: space-between; align-items: center; cursor: pointer; transition: border-color .15s ease; }
.child-card:hover { border-color: var(--app-primary); }
.child-name { font-size: 17px; font-weight: 700; }
.child-score { text-align: right; }
.score { font-size: 24px; font-weight: 800; color: var(--app-primary); line-height: 1.1; font-family: "Songti SC", "STSong", serif; }
.head-card { display: flex; justify-content: space-between; align-items: center; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.chip { font-size: 12px; padding: 3px 8px; border-radius: 999px; background: var(--app-primary-soft); color: var(--app-text); }
.tabs { margin-top: 4px; }
.rec-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.rec-reason { font-weight: 600; }
.rec-delta { font-weight: 800; }
.rec-delta.up { color: #2f7d5b; }
.rec-delta.down { color: #b5482f; }
.work-score { margin-top: 6px; font-weight: 700; color: var(--app-primary); }
.work-comment { margin-top: 6px; font-size: 13px; background: var(--app-bg); border-radius: 8px; padding: 8px; line-height: 1.65; }
.msg-card { cursor: pointer; }
.msg-card.unread { border-color: var(--app-primary); box-shadow: inset 3px 0 0 var(--app-primary); }
.msg-content { margin: 8px 0; font-size: 13.5px; line-height: 1.75; white-space: pre-wrap; }
.unread-dot { font-size: 11px; color: var(--app-primary); border: 1px solid var(--app-primary); border-radius: 999px; padding: 1px 7px; }
.center { text-align: center; }
.tiny { font-size: 12px; }
</style>
