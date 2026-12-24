<template>
  <div class="page">
    <section class="notice" v-if="notices.length">
      <el-icon class="notice-icon"><Bell /></el-icon>
      <div class="notice-body">
        <div class="notice-title">{{ notices[0].title }}</div>
        <div class="notice-text">{{ notices[0].content }}</div>
      </div>
      <el-button link @click="noticeOpen = true">查看全部</el-button>
    </section>

    <section class="card greet">
      <div class="row" style="gap: 14px">
        <el-avatar :size="52" class="avatar">{{ (store.user?.name || '师')[0] }}</el-avatar>
        <div>
          <div class="hello">{{ greeting }}，{{ store.user?.name || '老师' }}</div>
          <div class="muted">{{ hint }}</div>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><div class="num">{{ overview.classCount }}</div><div class="muted">班级</div></div>
        <div class="stat"><div class="num">{{ overview.studentCount }}</div><div class="muted">学生</div></div>
        <div class="stat"><div class="num">{{ overview.workCount }}</div><div class="muted">作业</div></div>
        <div class="stat"><div class="num">{{ overview.integral }}</div><div class="muted">积分</div></div>
      </div>
      <div class="ver muted tiny">版本 {{ version }}</div>
    </section>

    <section class="card mt16">
      <div class="card-title">常用操作</div>
      <div class="quick-grid">
        <div v-for="q in quick" :key="q.label" class="quick" @click="go(q)">
          <el-icon :size="20"><component :is="q.icon" /></el-icon>
          <span>{{ q.label }}</span>
        </div>
      </div>
    </section>

    <div class="grid mt16" style="grid-template-columns: 2fr 1fr">
      <section class="card">
        <div class="row-between" style="margin-bottom: 6px">
          <div class="card-title" style="margin: 0">最新作业</div>
          <el-button link type="primary" @click="$router.push('/works')">全部作业</el-button>
        </div>
        <div v-if="!overview.recentWorks?.length" class="empty-hint">还没有发布作业</div>
        <div v-for="w in overview.recentWorks" :key="w.id" class="work-row" @click="$router.push('/works/' + w.id)">
          <div>
            <div class="work-title">{{ w.title }}</div>
            <div class="muted tiny">{{ w.class_name || '' }} · {{ w.work_date }} · {{ w.subject || '未分类' }}</div>
          </div>
          <el-icon><ArrowRight /></el-icon>
        </div>
      </section>

      <section class="card">
        <div class="row-between" style="margin-bottom: 10px">
          <div class="card-title" style="margin: 0">快捷笔记</div>
          <el-radio-group v-model="noteStatus" size="small" @change="loadNotes">
            <el-radio-button value="todo">待办</el-radio-button>
            <el-radio-button value="doing">进行中</el-radio-button>
            <el-radio-button value="done">已完成</el-radio-button>
          </el-radio-group>
        </div>
        <div class="row">
          <el-input v-model="noteText" placeholder="记一条待办…" @keyup.enter="addNote" />
          <el-button type="primary" @click="addNote">添加</el-button>
        </div>
        <div v-if="!notes.length" class="empty-hint">这里还没有内容</div>
        <div v-for="n in notes" :key="n.id" class="note">
          <el-checkbox :model-value="n.status === 'done'" @change="toggleNote(n)" />
          <span :class="{ done: n.status === 'done' }">{{ n.content }}</span>
          <el-button link type="danger" :icon="'Delete'" @click="removeNote(n)" />
        </div>
      </section>
    </div>

    <section class="card mt16">
      <div class="card-title">学生积分变动</div>
      <div v-if="!overview.feed?.length" class="empty-hint">还没有积分记录</div>
      <div v-for="f in overview.feed" :key="f.id" class="feed-row">
        <span class="feed-name">{{ f.student_name || '学生' }}</span>
        <span class="muted tiny">{{ f.class_name || '' }}</span>
        <span class="feed-reason muted tiny">{{ f.reason || '手动调整' }}</span>
        <span class="feed-delta" :class="f.delta >= 0 ? 'plus' : 'minus'">{{ f.delta > 0 ? '+' : '' }}{{ f.delta }}</span>
        <span class="muted tiny">{{ f.created_at }}</span>
      </div>
    </section>

    <el-dialog v-model="noticeOpen" title="更新公告" width="720px">
      <div class="notice-full">{{ notices[0]?.content }}</div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { miscApi, statsApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const router = useRouter()
const overview = ref<any>({ classCount: 0, studentCount: 0, workCount: 0, integral: 0, recentWorks: [], feed: [] })
const notes = ref<any[]>([])
const notices = ref<any[]>([])
const noteText = ref('')
const noteStatus = ref('todo')
const noticeOpen = ref(false)
const version = '1.6.0'

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 11) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})
const hint = computed(() => {
  const todo = overview.value.todoCount
  if (todo) return `有 ${todo} 项待办等着处理，先从最紧要的开始吧`
  return '一切井然有序，可以按自己的节奏推进今天的教学'
})

const quick = [
  { label: '发布作业', icon: 'Notebook', to: '/works?new=1' },
  { label: '行为加减分', icon: 'Star', to: '/behavior' },
  { label: '添加学生', icon: 'Plus', to: '/students?new=1' },
  { label: '导入学生', icon: 'Upload', to: '/students?import=1' },
  { label: '添加班级', icon: 'School', to: '/classes?new=1' },
  { label: '学生二维码', icon: 'Postcard', to: '/stucode' },
  { label: '状态组管理', icon: 'PriceTag', to: '/works?tags=1' },
  { label: '分析中心', icon: 'DataAnalysis', to: '/report' }
]

function go(q: any) { router.push(q.to) }

async function loadNotes() {
  notes.value = await miscApi.notes(noteStatus.value)
}
async function addNote() {
  if (!noteText.value.trim()) return
  await miscApi.addNote({ content: noteText.value.trim(), status: noteStatus.value })
  noteText.value = ''
  loadNotes()
}
async function toggleNote(n: any) {
  await miscApi.updateNote(n.id, { status: n.status === 'done' ? 'todo' : 'done' })
  loadNotes()
}
async function removeNote(n: any) {
  await miscApi.removeNote(n.id)
  loadNotes()
}

onMounted(async () => {
  overview.value = await statsApi.overview()
  notices.value = await miscApi.announcements()
  await loadNotes()
  if (noteStatus.value === 'todo') overview.value.todoCount = notes.value.length
})
</script>

<style scoped>
.notice {
  display: flex; align-items: flex-start; gap: 10px; padding: 12px 16px; margin-bottom: 16px;
  background: var(--app-card); border: 1px solid var(--app-border); border-left: 3px solid var(--app-accent); border-radius: 10px;
}
.notice-icon { color: var(--app-accent); margin-top: 3px; }
.notice-body { flex: 1; min-width: 0; }
.notice-title { font-weight: 600; margin-bottom: 4px; }
.notice-text { font-size: 13px; color: var(--app-muted); white-space: pre-wrap; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.notice-full { white-space: pre-wrap; line-height: 1.8; font-size: 13px; }
.greet { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 20px; position: relative; padding: 20px 22px; }
.avatar { background: var(--app-primary-soft); color: var(--app-primary); font-size: 20px; font-family: "Songti SC", "STSong", serif; font-weight: 700; border: 1px solid var(--app-border); }
.hello { font-size: 21px; font-weight: 700; margin-bottom: 5px; font-family: "Songti SC", "STSong", "Noto Serif SC", serif; letter-spacing: .02em; }
.stats { display: flex; gap: 40px; }
.stat { text-align: center; }
.stat .num { font-size: 26px; font-weight: 700; font-family: "Songti SC", "STSong", serif; }
.stat .muted { font-size: 12px; }
.ver { position: absolute; right: 16px; bottom: 10px; }
.quick-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.quick {
  display: flex; align-items: center; gap: 10px;
  padding: 13px 14px; border: 1px solid var(--app-border); border-radius: 10px; cursor: pointer;
  color: var(--app-text); background: var(--app-card); transition: border-color .15s ease, background .15s ease;
}
.quick .el-icon { color: var(--app-primary); }
.quick:hover { border-color: var(--app-primary); background: var(--app-bg); }
.work-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px dashed var(--app-border); cursor: pointer; }
.work-row:last-child { border-bottom: none; }
.work-title { font-weight: 600; margin-bottom: 2px; }
.tiny { font-size: 12px; }
.note { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
.note .done { text-decoration: line-through; color: var(--app-muted); }
.feed-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px dashed var(--app-border); }
.feed-row:last-child { border-bottom: none; }
.feed-name { font-weight: 600; }
.feed-reason { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.feed-delta { font-weight: 700; width: 56px; text-align: right; }
.plus { color: #2f7d5b; }
.minus { color: #b5482f; }
</style>
