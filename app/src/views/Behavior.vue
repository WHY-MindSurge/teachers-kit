<template>
  <div class="page">
    <div class="card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row">
          <el-select v-model="classId" style="width: 160px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <el-date-picker v-model="range" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始日期" end-placeholder="结束日期" style="width: 260px" @change="loadAll" />
          <el-button :icon="'Refresh'" @click="loadAll">统计</el-button>
        </div>
        <div class="row">
          <el-switch v-model="voice" active-text="声音" />
          <el-button @click="rankVisible = true">排行榜</el-button>
          <el-button @click="exportCsv" :disabled="!records.length">导出</el-button>
          <el-button @click="openManage">管理行为</el-button>
        </div>
      </div>
      <div class="row mt10 summary-row">
        <div class="sum-item praise">表扬 <b>{{ summary.praise || 0 }}</b></div>
        <div class="sum-item improve">待改进 <b>{{ summary.improve || 0 }}</b></div>
        <div class="sum-item"><span class="muted">已选：{{ picked.length }} 人</span></div>
        <div class="row" style="gap: 6px">
          <el-tag v-for="c in categories" :key="c.name" size="small" effect="plain" :class="{ active: category === c.name }" @click="category = c.name">{{ c.name }} {{ c.count }}</el-tag>
        </div>
      </div>
    </div>

    <div class="grid mt16" style="grid-template-columns: 300px 1fr">
      <section class="card stu-panel">
        <div class="row-between" style="margin-bottom: 8px">
          <el-checkbox v-model="allChecked" @change="toggleAll">全选</el-checkbox>
          <el-input v-model="search" placeholder="学号/姓名/拼音" size="small" style="width: 130px" />
        </div>
        <div class="stu-list">
          <div v-for="s in filteredStudents" :key="s.id" class="stu-row" :class="{ picked: picked.includes(s.id) }" @click="toggle(s.id)">
            <el-checkbox :model-value="picked.includes(s.id)" @click.stop @change="toggle(s.id)" />
            <span class="stu-name">{{ s.name }}</span>
            <span class="muted tiny">{{ s.code }}</span>
            <span class="stu-score" :class="scoreOf(s.id) >= 0 ? 'plus' : 'minus'">{{ scoreOf(s.id) }}</span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="cat-title">{{ category }} <span class="muted tiny">· {{ items.length }} 个</span></div>
        <div class="beh-grid">
          <div v-for="b in items" :key="b.id" class="beh" :class="b.type === 'sub' ? 'neg' : 'pos'" @click="apply(b)">
            <span class="beh-name">{{ b.name }}</span>
            <span class="beh-score">{{ b.type === 'sub' ? '' : '+' }}{{ b.type === 'sub' ? -b.score : b.score }}</span>
          </div>
        </div>
        <div v-if="!items.length" class="empty-hint">该分类还没有行为，点右上角管理行为添加</div>

        <div class="card-title" style="margin-top: 18px">操作记录</div>
        <el-table :data="records" size="small" max-height="300">
          <el-table-column prop="created_at" label="时间" width="160" />
          <el-table-column prop="student_name" label="学生" width="100" />
          <el-table-column prop="behavior_name" label="行为" />
          <el-table-column label="分值" width="80">
            <template #default="{ row }"><span :class="row.score >= 0 ? 'plus' : 'minus'">{{ row.score > 0 ? '+' : '' }}{{ row.score }}</span></template>
          </el-table-column>
          <el-table-column label="操作" width="70">
            <template #default="{ row }"><el-button link type="danger" @click="removeRecord(row)">删除</el-button></template>
          </el-table-column>
        </el-table>
      </section>
    </div>

    <el-dialog v-model="rankVisible" title="行为排行榜" width="620px">
      <el-table :data="rank" size="small" max-height="420">
        <el-table-column type="index" label="名次" width="70" />
        <el-table-column prop="name" label="学生" />
        <el-table-column prop="code" label="学号" width="90" />
        <el-table-column prop="total" label="总分" width="90" />
        <el-table-column prop="times" label="次数" width="90" />
      </el-table>
    </el-dialog>

    <el-dialog v-model="manageVisible" title="管理行为" width="640px">
      <div class="row" style="margin-bottom: 10px; gap: 6px; flex-wrap: wrap">
        <el-button size="small" type="primary" @click="addBehavior">新增行为</el-button>
        <span class="muted tiny">分类：{{ category }}（新增会加到当前分类）</span>
      </div>
      <el-table :data="items" size="small" max-height="360">
        <el-table-column prop="name" label="名称" />
        <el-table-column label="分值" width="90">
          <template #default="{ row }">{{ row.type === 'sub' ? '-' : '+' }}{{ row.score }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button link @click="editBehavior(row)">编辑</el-button>
            <el-button link type="danger" @click="removeBehavior(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { behaviorApi, integralApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const classId = ref(store.currentClassId)
const students = ref<any[]>([])
const records = ref<any[]>([])
const rank = ref<any[]>([])
const summary = ref<any>({})
const categories = ref<any[]>([])
const category = ref('学习与课堂')
const picked = ref<string[]>([])
const search = ref('')
const allChecked = ref(false)
const voice = ref(true)
const range = ref<[string, string] | null>(null)
const rankVisible = ref(false)
const manageVisible = ref(false)

const key = computed(() => 'tk_beh_' + classId.value)
const items = ref<any[]>([])
const filteredStudents = computed(() => students.value.filter(s =>
  !search.value || s.name.includes(search.value) || (s.code || '').includes(search.value) || (s.py || '').toLowerCase().includes(search.value.toLowerCase())))
const scoreOf = (id: string) => students.value.find(s => s.id === id)?.total || 0

async function loadAll() {
  if (!classId.value) return
  const res = await studentApi.list(classId.value)
  const sums = await integralApi.summary(classId.value)
  const map = new Map(sums.map((x: any) => [x.student_id, x.total]))
  students.value = res.list.map((s: any) => ({ ...s, total: map.get(s.id) || 0 }))
  items.value = await behaviorApi.list(category.value)
  categories.value = await behaviorApi.categories()
  records.value = await behaviorApi.records(classId.value, '', { category: category.value, from: range.value?.[0], to: range.value?.[1] })
  rank.value = await behaviorApi.rank(classId.value, range.value?.[0], range.value?.[1])
  summary.value = await behaviorApi.summary(classId.value)
}
async function onClassChange(id: string) { store.setClass(id); picked.value = []; await loadAll() }
function toggle(id: string) {
  const i = picked.value.indexOf(id)
  if (i >= 0) picked.value.splice(i, 1); else picked.value.push(id)
  allChecked.value = picked.value.length === students.value.length
}
function toggleAll(v: any) { picked.value = v ? students.value.map(s => s.id) : [] }

function speak(text: string) {
  if (!voice.value || !('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  speechSynthesis.speak(u)
}

async function apply(b: any) {
  if (!picked.value.length) return ElMessage.warning('先选学生')
  const res = await behaviorApi.apply({ classId: classId.value, studentIds: picked.value, behaviorId: b.id })
  const txt = `${b.name}，${res.delta > 0 ? '加' : '减'} ${Math.abs(res.delta)} 分`
  ElMessage.success(`${picked.value.length} 人 · ${txt}`)
  speak(txt)
  await loadAll()
}

async function removeRecord(row: any) {
  await ElMessageBox.confirm('删除这条记录？', '提示', { type: 'warning' })
  await behaviorApi.removeRecord(row.id)
  await loadAll()
}

function openManage() { manageVisible.value = true }
async function addBehavior() {
  const { value } = await ElMessageBox.prompt('行为名称', '新增行为', { inputValue: '' })
  if (!value) return
  const { value: score } = await ElMessageBox.prompt('分值（正数，负向行为会自动记为减分）', '分值', { inputValue: '1' })
  await behaviorApi.create({ name: value, score: Math.abs(Number(score) || 1), type: 'add', category: category.value })
  await loadAll()
}
async function editBehavior(row: any) {
  const { value } = await ElMessageBox.prompt('行为名称', '编辑行为', { inputValue: row.name })
  if (!value) return
  await behaviorApi.update(row.id, { name: value })
  await loadAll()
}
async function removeBehavior(row: any) {
  await ElMessageBox.confirm(`删除「${row.name}」？`, '提示', { type: 'warning' })
  await behaviorApi.remove(row.id)
  await loadAll()
}

function exportCsv() {
  const head = '时间,学生,行为,分值\n'
  const body = records.value.map(r => [r.created_at, r.student_name, r.behavior_name, r.score].join(',')).join('\n')
  const blob = new Blob(['\ufeff' + head + body], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `行为记录_${Date.now()}.csv`
  a.click()
}

onMounted(async () => {
  if (!classId.value && store.classes.length) classId.value = store.classes[0].id
  await loadAll()
})
</script>

<style scoped>
.tiny { font-size: 12px; }
.mt10 { margin-top: 10px; }
.summary-row { gap: 26px; flex-wrap: wrap; }
.sum-item b { font-size: 18px; }
.praise b { color: #67c23a; }
.improve b { color: #f56c6c; }
.cat-title { font-size: 16px; font-weight: 700; margin-bottom: 12px; }
.beh-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
.beh {
  display: flex; justify-content: space-between; align-items: center; gap: 6px;
  padding: 10px 12px; border-radius: 8px; cursor: pointer; border: 1px solid var(--app-border);
  transition: all .12s ease; font-size: 13px;
}
.beh:hover { transform: translateY(-1px); }
.beh.pos:hover { border-color: #67c23a; background: #f3fbf2; }
.beh.neg:hover { border-color: #f56c6c; background: #fff5f5; }
.beh-score { font-weight: 700; }
.beh.pos .beh-score { color: #67c23a; }
.beh.neg .beh-score { color: #f56c6c; }
.stu-panel { display: flex; flex-direction: column; }
.stu-list { overflow: auto; max-height: 520px; }
.stu-row { display: flex; align-items: center; gap: 8px; padding: 7px 4px; border-bottom: 1px dashed var(--app-border); cursor: pointer; }
.stu-row.picked { background: #eef5ff; }
.stu-name { flex: 1; font-weight: 600; font-size: 13px; }
.stu-score { width: 34px; text-align: right; font-weight: 700; font-size: 12px; }
.plus { color: #67c23a; }
.minus { color: #f56c6c; }
:deep(.el-tag.active) { color: var(--app-primary); border-color: var(--app-primary); background: #eef5ff; }
</style>
