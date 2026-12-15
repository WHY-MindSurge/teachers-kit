<template>
  <div class="parent-page">
    <header class="top">
      <div class="brand">
        <div class="brand-mark">师</div>
        <div>
          <div class="title">作业统计大师 · 家长端</div>
          <div class="sub">{{ store.user?.name || '家长' }} · 只读查看自己孩子</div>
        </div>
      </div>
      <div class="ops">
        <el-button v-if="!detail" size="small" text @click="startBind">绑定孩子</el-button>
        <el-button v-if="detail" size="small" text @click="detail = null">返回</el-button>
        <el-button size="small" text @click="logout">退出</el-button>
      </div>
    </header>

    <!-- 未选择孩子：孩子列表 -->
    <main v-if="!detail" class="main">
      <div v-if="loading" class="empty">加载中…</div>
      <div v-else-if="!children.length" class="card empty">
        <div class="empty-title">还没有绑定孩子</div>
        <div class="muted">让老师在「班级 → 邀请家长」里把 6 位家长邀请码发给你，然后填入：</div>
        <div class="bind-form">
          <el-input v-model="code" maxlength="6" placeholder="家长邀请码" />
          <el-button type="primary" @click="lookup">查询孩子</el-button>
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

        <div class="card bind-again">
          <div class="muted tiny">还有别的孩子？输入新的家长邀请码：</div>
          <div class="bind-form">
            <el-input v-model="code" maxlength="6" placeholder="家长邀请码" />
            <el-button @click="lookup">查询</el-button>
          </div>
        </div>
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

      <div v-else>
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
    </main>

    <!-- 选孩子对话框 -->
    <el-dialog v-model="pickVisible" title="选择你要绑定的孩子" width="92%" class="pick-dialog">
      <div class="muted tiny">班级：{{ pickClass?.name }}</div>
      <el-radio-group v-model="pickedId" class="pick-list">
        <el-radio v-for="s in pickStudents" :key="s.id" :value="s.id" class="pick-item">
          {{ s.name }}（学号 {{ s.code || '-' }}）
        </el-radio>
      </el-radio-group>
      <template #footer>
        <el-button @click="pickVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmBind">绑定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'
import { parentApi } from '@/api'

const router = useRouter()
const store = useUserStore()
const loading = ref(false)
const children = ref<any[]>([])
const detail = ref<any>(null)
const tab = ref<'score' | 'work'>('score')
const code = ref('')
const pickVisible = ref(false)
const pickStudents = ref<any[]>([])
const pickClass = ref<any>(null)
const pickedId = ref('')

async function load() {
  loading.value = true
  try {
    children.value = await parentApi.children()
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

function startBind() {
  code.value = ''
  pickVisible.value = false
}

async function lookup() {
  if (!/^[A-Za-z0-9]{6}$/.test(code.value.trim())) return ElMessage.warning('请输入 6 位家长邀请码')
  try {
    const r: any = await parentApi.classStudents(code.value.trim().toUpperCase())
    pickStudents.value = r.students || []
    pickClass.value = r.class
    pickedId.value = ''
    pickVisible.value = true
  } catch (e: any) {
    ElMessage.error(e?.message || '邀请码无效')
  }
}

async function confirmBind() {
  if (!pickedId.value) return ElMessage.warning('请选择孩子')
  try {
    await parentApi.bind(code.value.trim().toUpperCase(), pickedId.value)
    pickVisible.value = false
    ElMessage.success('绑定成功')
    await load()
  } catch (e: any) {
    ElMessage.error(e?.message || '绑定失败')
  }
}

async function openChild(id: string) {
  try {
    detail.value = await parentApi.child(id)
    tab.value = 'score'
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败')
  }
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
  max-width: 520px; margin: 0 auto; padding: 14px 16px; display: flex; justify-content: space-between; align-items: center;
  background: var(--app-card); border-bottom: 1px solid var(--app-border); position: sticky; top: 0; z-index: 5;
}
.brand { display: flex; gap: 10px; align-items: center; }
.brand-mark {
  width: 34px; height: 34px; border-radius: 9px; background: var(--app-primary); color: #fff;
  display: grid; place-items: center; font-weight: 700;
}
.title { font-weight: 700; font-size: 15px; }
.sub { font-size: 12px; color: var(--app-muted); }
.main { max-width: 520px; margin: 0 auto; padding: 12px 16px; }
.card { background: var(--app-card); border: 1px solid var(--app-border); border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; }
.empty { text-align: center; padding: 24px 14px; }
.empty-title { font-weight: 600; margin-bottom: 6px; }
.child-card { display: flex; justify-content: space-between; align-items: center; cursor: pointer; }
.child-name { font-size: 17px; font-weight: 700; }
.child-score { text-align: right; }
.score { font-size: 24px; font-weight: 800; color: var(--app-primary); line-height: 1.1; }
.bind-form { display: flex; gap: 8px; margin-top: 10px; }
.bind-form .el-input { flex: 1; }
.bind-again { text-align: center; }
.head-card { display: flex; justify-content: space-between; align-items: center; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.chip { font-size: 12px; padding: 3px 8px; border-radius: 999px; background: rgba(47,107,255,.1); color: var(--app-text); }
.tabs { margin-top: 4px; }
.rec-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.rec-reason { font-weight: 600; }
.rec-delta { font-weight: 800; }
.rec-delta.up { color: #1a9c5b; }
.rec-delta.down { color: #d4380d; }
.work-score { margin-top: 6px; font-weight: 700; color: var(--app-primary); }
.work-comment { margin-top: 6px; font-size: 13px; background: rgba(47,107,255,.06); border-radius: 8px; padding: 8px; }
.pick-list { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-top: 8px; max-height: 50vh; overflow: auto; }
.pick-item { width: 100%; }
.tiny { font-size: 12px; }
</style>
