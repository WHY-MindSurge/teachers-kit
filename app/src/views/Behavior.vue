<template>
  <div class="bh-page">
    <!-- 班级选择 -->
    <div class="bh-classbar card">
      <el-select v-model="classId" style="width: 200px" size="default" @change="onClassChange">
        <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
      </el-select>
      <span class="muted tiny">加减分会对勾选的学生一起生效</span>
    </div>

    <div class="bh-layout">
      <!-- 左：统计日期 + 操作记录 -->
      <aside class="card bh-side">
        <div class="panel-title">统计日期</div>
        <el-date-picker
          v-model="range" type="daterange" value-format="YYYY-MM-DD"
          start-placeholder="开始日期" end-placeholder="结束日期"
          size="small" style="width: 100%; margin-bottom: 8px" @change="loadRecords" />
        <el-button size="small" class="w-full" @click="loadRecords">统计</el-button>

        <div class="panel-title" style="margin-top: 18px">操作记录</div>
        <div class="record-scroll">
          <div v-for="r in records" :key="r.id" class="rec-row" :title="`${r.created_at} ${r.student_name} ${r.behavior_name}`">
            <span class="rec-time">{{ (r.created_at || '').slice(11, 16) }}</span>
            <span class="rec-name">{{ r.student_name }}</span>
            <span class="rec-beh">{{ r.behavior_name }}</span>
            <span class="rec-score" :class="r.score >= 0 ? 'plus' : 'minus'">{{ r.score > 0 ? '+' : '' }}{{ r.score }}</span>
            <el-icon class="rec-del" @click="removeRecord(r)"><Close /></el-icon>
          </div>
          <div v-if="!records.length" class="empty">
            <svg class="empty-svg" viewBox="0 0 64 64" width="56" height="56" fill="none">
              <rect x="12" y="6" width="32" height="42" rx="4" fill="#e8ecf3" />
              <rect x="18" y="15" width="20" height="3" rx="1.5" fill="#c3cbd8" />
              <rect x="18" y="23" width="14" height="3" rx="1.5" fill="#c3cbd8" />
              <circle cx="40" cy="42" r="10" fill="#f4f6fa" stroke="#aab4c4" stroke-width="3" />
              <line x1="47" y1="49" x2="55" y2="57" stroke="#aab4c4" stroke-width="3" stroke-linecap="round" />
            </svg>
            <div>未查询到相关数据</div>
          </div>
        </div>
      </aside>

      <!-- 中：筛选工具条 + 学生卡片 -->
      <main class="bh-main">
        <div class="card bh-toolbar">
          <div class="tb-row">
            <el-checkbox v-model="allChecked" @change="toggleAll">全选</el-checkbox>
            <el-input v-model="search" placeholder="学号/姓名/拼音" size="small" class="tb-search" clearable />
            <el-select v-model="sortBy" size="small" style="width: 92px">
              <el-option label="学号" value="code" />
              <el-option label="姓名" value="name" />
              <el-option label="总分" value="total" />
            </el-select>
            <el-select v-model="order" size="small" style="width: 88px">
              <el-option label="升序" value="asc" />
              <el-option label="降序" value="desc" />
            </el-select>
            <span class="tb-gap"></span>
            <span class="tb-label">显示分组</span>
            <el-switch v-model="showGroup" size="small" />
            <span class="tb-label">声音</span>
            <el-switch v-model="voice" size="small" />
          </div>
          <div class="tb-row second">
            <el-button size="small" @click="rankVisible = true">排行榜</el-button>
            <span class="muted tiny">已选：{{ picked.length }}人</span>
            <span class="tb-gap"></span>
            <el-button size="small" type="primary" @click="exportCsv" :disabled="!records.length">导出</el-button>
            <el-button size="small" type="danger" plain @click="clearAll">清空</el-button>
          </div>
        </div>

        <div class="card stu-panel">
          <div class="group-head" v-if="showGroup">
            <el-checkbox :model-value="picked.length > 0 && picked.length === filteredStudents.length" @change="toggleAll">未分组</el-checkbox>
          </div>
          <div class="stu-grid">
            <div
              v-for="s in filteredStudents" :key="s.id"
              class="stu-card" :class="{ picked: picked.includes(s.id) }"
              @click="toggle(s.id)">
              <div class="stu-top">
                <el-checkbox :model-value="picked.includes(s.id)" @click.stop @change="toggle(s.id)" />
                <span class="stu-name" :title="s.name">{{ s.name }}</span>
              </div>
              <div class="stu-bottom">
                <span class="stu-code">{{ s.code }}</span>
                <span class="stu-total" :class="s.total >= 0 ? 'plus' : 'minus'">{{ s.total }}</span>
              </div>
            </div>
            <div v-if="!filteredStudents.length" class="empty wide">
              <div class="empty-icon">🔍</div>
              <div>未查询到相关数据</div>
            </div>
          </div>
        </div>
      </main>

      <!-- 右：行为分类 -->
      <aside class="card bh-cats">
        <div class="cat-tabs">
          <span v-for="t in tabs" :key="t.key" class="cat-tab" :class="{ active: tab === t.key }" @click="tab = t.key">
            {{ t.label }}<em v-if="countOf(t.key)">{{ countOf(t.key) }}</em>
          </span>
          <span class="cat-ops">
            <a @click="openAdd()">添加</a>
            <a @click="openImport">导入</a>
            <a @click="deleting = !deleting">{{ deleting ? '完成' : '删除' }}</a>
          </span>
        </div>
        <div class="cat-scroll" v-loading="loading">
          <div v-for="c in shownCategories" :key="c.name" class="cat">
            <div class="cat-head" @click="toggleCat(c.name)">
              <span class="caret" :class="{ folded: collapsed[c.name] }">▾</span>
              <span class="cat-name">{{ c.name }}</span>
              <span class="cat-count">{{ c.items.length }}个</span>
            </div>
            <div v-show="!collapsed[c.name]" class="beh-grid">
              <button
                v-for="b in c.items" :key="b.id"
                class="beh-btn" :class="[b.type === 'sub' ? 'neg' : 'pos', deleting ? 'deleting' : '']"
                @click="deleting ? delBehavior(b) : apply(b)">
                {{ b.name }}<em>({{ b.type === 'sub' ? '-' : '+' }}{{ b.score }})</em>
              </button>
              <button class="beh-btn detail" @click="openAdd(c.name)">添加明细</button>
            </div>
          </div>
          <div v-if="!shownCategories.length" class="empty">
            <svg class="empty-svg" viewBox="0 0 64 64" width="56" height="56" fill="none">
              <rect x="12" y="6" width="32" height="42" rx="4" fill="#e8ecf3" />
              <rect x="18" y="15" width="20" height="3" rx="1.5" fill="#c3cbd8" />
              <rect x="18" y="23" width="14" height="3" rx="1.5" fill="#c3cbd8" />
              <circle cx="40" cy="42" r="10" fill="#f4f6fa" stroke="#aab4c4" stroke-width="3" />
              <line x1="47" y1="49" x2="55" y2="57" stroke="#aab4c4" stroke-width="3" stroke-linecap="round" />
            </svg>
            <div v-if="tab === 'redeem'">还没有兑换项目，点「添加明细」加一个</div>
            <div v-else>该分类还没有行为</div>
          </div>
        </div>
      </aside>
    </div>

    <!-- 排行榜 -->
    <el-dialog v-model="rankVisible" title="行为排行榜" width="620px">
      <el-table :data="rank" size="small" max-height="420">
        <el-table-column type="index" label="名次" width="70" />
        <el-table-column prop="name" label="学生" />
        <el-table-column prop="code" label="学号" width="90" />
        <el-table-column prop="total" label="总分" width="90" />
        <el-table-column prop="times" label="次数" width="90" />
      </el-table>
    </el-dialog>

    <!-- 新增行为 / 添加明细 -->
    <el-dialog v-model="addVisible" :title="addTitle" width="520px">
      <el-form label-width="70px" label-position="left">
        <el-form-item label="分类">
          <el-select v-model="addForm.category" style="width: 100%">
            <el-option v-for="c in categoryNames" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="类型">
          <el-radio-group v-model="addForm.type">
            <el-radio-button value="add">表扬（加分）</el-radio-button>
            <el-radio-button value="sub">待改进（减分）</el-radio-button>
            <el-radio-button value="redeem">兑换（扣分）</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="名称">
          <el-input v-model="addForm.name" placeholder="例如：主动答问" maxlength="20" />
        </el-form-item>
        <el-form-item label="分值">
          <el-input-number v-model="addForm.score" :min="1" :max="99" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addVisible = false">取消</el-button>
        <el-button type="primary" @click="saveAdd">保存</el-button>
      </template>
    </el-dialog>

    <!-- 批量导入 -->
    <el-dialog v-model="importVisible" title="导入行为" width="560px">
      <p class="muted tiny">每行一个，格式：<code>行为名称 分值</code>，逗号/空格/Tab 分隔，例如：<code>主动答问 2</code>、<code>忘带学具 -1</code></p>
      <el-input v-model="importText" type="textarea" :rows="8" placeholder="主动答问 2&#10;忘带学具 -1" />
      <div class="row mt10" style="gap: 8px; align-items: center">
        <span class="muted tiny">导入到分类：</span>
        <el-select v-model="importCategory" size="small" style="width: 180px">
          <el-option v-for="c in categoryNames" :key="c" :label="c" :value="c" />
        </el-select>
      </div>
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" @click="doImport">导入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { behaviorApi, integralApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const classId = ref(store.currentClassId)
const students = ref<any[]>([])
const behaviors = ref<any[]>([])
const records = ref<any[]>([])
const rank = ref<any[]>([])
const picked = ref<string[]>([])
const search = ref('')
const allChecked = ref(false)
const voice = ref(true)
const showGroup = ref(true)
const sortBy = ref<'code' | 'name' | 'total'>('code')
const order = ref<'asc' | 'desc'>('asc')
const range = ref<[string, string] | null>(null)
const loading = ref(false)
const rankVisible = ref(false)
const deleting = ref(false)
const tab = ref<'all' | 'add' | 'sub' | 'redeem'>('all')
const collapsed = reactive<Record<string, boolean>>({})

const addVisible = ref(false)
const addTitle = ref('添加行为')
const addForm = reactive({ name: '', score: 1, type: 'add' as 'add' | 'sub' | 'redeem', category: '学习与课堂' })
const importVisible = ref(false)
const importText = ref('')
const importCategory = ref('学习与课堂')

const tabs = [
  { key: 'all' as const, label: '全部' },
  { key: 'add' as const, label: '表扬' },
  { key: 'sub' as const, label: '待改进' },
  { key: 'redeem' as const, label: '兑换' }
]

const categoryNames = computed(() => {
  const names: string[] = []
  for (const b of behaviors.value) if (!names.includes(b.category)) names.push(b.category)
  return names.length ? names : ['学习与课堂']
})

const filteredStudents = computed(() => {
  const list = students.value.filter(s =>
    !search.value
    || s.name.includes(search.value)
    || String(s.code || '').includes(search.value)
    || String(s.py || '').toLowerCase().includes(search.value.toLowerCase()))
  const dir = order.value === 'asc' ? 1 : -1
  return list.slice().sort((a, b) => {
    if (sortBy.value === 'total') return (a.total - b.total) * dir
    if (sortBy.value === 'name') return String(a.name).localeCompare(String(b.name), 'zh') * dir
    return String(a.code).localeCompare(String(b.code), 'zh') * dir
  })
})

/** 按 tab 过滤后的分类 -> 行为项 */
const shownCategories = computed(() => {
  const map = new Map<string, any[]>()
  for (const b of behaviors.value) {
    if (tab.value !== 'all' && b.type !== tab.value) continue
    if (!map.has(b.category)) map.set(b.category, [])
    map.get(b.category)!.push(b)
  }
  return Array.from(map.entries()).map(([name, items]) => ({ name, items }))
})

function countOf(key: string) {
  if (key === 'all') return behaviors.value.length
  return behaviors.value.filter(b => b.type === key).length
}

async function loadStudents() {
  if (!classId.value) return
  const res = await studentApi.list(classId.value)
  const sums = await integralApi.summary(classId.value)
  const map = new Map(sums.map((x: any) => [x.student_id, x.total]))
  students.value = res.list.map((s: any) => ({ ...s, total: map.get(s.id) || 0 }))
}

async function loadBehaviors() {
  const rows = await behaviorApi.list()
  behaviors.value = rows
  if (rows.length) {
    const first = rows[0]
    if (!categoryNames.value.includes(addForm.category)) addForm.category = first.category
    if (!categoryNames.value.includes(importCategory.value)) importCategory.value = first.category
  }
}

async function loadRecords() {
  if (!classId.value) return
  const [recs, rk] = await Promise.all([
    behaviorApi.records(classId.value, '', { from: range.value?.[0], to: range.value?.[1] }),
    behaviorApi.rank(classId.value, range.value?.[0], range.value?.[1])
  ])
  records.value = recs
  rank.value = rk
}

async function loadAll() {
  if (!classId.value) return
  loading.value = true
  try {
    await Promise.all([loadStudents(), loadBehaviors(), loadRecords()])
    allChecked.value = false
    picked.value = picked.value.filter(id => students.value.some(s => s.id === id))
  } finally {
    loading.value = false
  }
}

async function onClassChange(id: string) {
  store.setClass(id)
  picked.value = []
  await loadAll()
}

function toggle(id: string) {
  const i = picked.value.indexOf(id)
  if (i >= 0) picked.value.splice(i, 1)
  else picked.value.push(id)
  allChecked.value = picked.value.length > 0 && picked.value.length === filteredStudents.value.length
}

function toggleAll(v: any) {
  picked.value = v ? filteredStudents.value.map(s => s.id) : []
}

function toggleCat(name: string) { collapsed[name] = !collapsed[name] }

function speak(text: string) {
  if (!voice.value || !('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  speechSynthesis.speak(u)
}

async function apply(b: any) {
  if (!picked.value.length) return ElMessage.warning('先勾选学生再点行为')
  try {
    const res: any = await behaviorApi.apply({ classId: classId.value, studentIds: picked.value, behaviorId: b.id })
    const delta = res.delta
    const word = delta >= 0 ? `加 ${delta} 分` : `减 ${Math.abs(delta)} 分`
    const txt = `${b.type === 'redeem' ? '兑换' : b.name}，${word}`
    ElMessage.success(`${picked.value.length} 人 · ${txt}`)
    speak(txt)
    await Promise.all([loadStudents(), loadRecords()])
  } catch (e: any) {
    ElMessage.error(e?.message || '操作失败')
  }
}

async function removeRecord(r: any) {
  try {
    await ElMessageBox.confirm(`删除这条记录？\n${r.created_at} ${r.student_name} ${r.behavior_name}`, '提示', { type: 'warning' })
  } catch { return }
  await behaviorApi.removeRecord(r.id)
  await Promise.all([loadStudents(), loadRecords()])
}

async function clearAll() {
  const tip = range.value ? `${range.value[0]} ~ ${range.value[1]}` : '全部日期'
  try {
    await ElMessageBox.confirm(`清空本班 ${tip} 的行为记录和加减分？作业分不受影响。`, '清空', { type: 'warning' })
  } catch { return }
  await behaviorApi.clear({ classId: classId.value, from: range.value?.[0], to: range.value?.[1] })
  ElMessage.success('已清空')
  await loadAll()
}

function openAdd(category?: string) {
  addTitle.value = category ? '添加明细' : '添加行为'
  addForm.name = ''
  addForm.score = 1
  addForm.type = tab.value === 'sub' ? 'sub' : tab.value === 'redeem' ? 'redeem' : 'add'
  if (category) addForm.category = category
  addVisible.value = true
}

async function saveAdd() {
  if (!addForm.name.trim()) return ElMessage.warning('请输入行为名称')
  try {
    await behaviorApi.create({
      name: addForm.name.trim(), score: addForm.score, type: addForm.type, category: addForm.category
    })
    addVisible.value = false
    ElMessage.success('已添加')
    await loadBehaviors()
  } catch (e: any) {
    ElMessage.error(e?.message || '添加失败')
  }
}

async function delBehavior(b: any) {
  try {
    await ElMessageBox.confirm(`从行为库删除「${b.name}」？已产生的记录不受影响。`, '删除', { type: 'warning' })
  } catch { return }
  await behaviorApi.remove(b.id)
  await loadBehaviors()
}

function openImport() {
  importText.value = ''
  importVisible.value = true
}

async function doImport() {
  const lines = importText.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  const items: any[] = []
  for (const line of lines) {
    const m = line.match(/^(.+?)[\s,，\t]+(-?\d+)$/)
    if (!m) continue
    const score = Number(m[2])
    items.push({
      name: m[1].trim(),
      score: Math.abs(score),
      type: score < 0 ? 'sub' : 'add'
    })
  }
  if (!items.length) return ElMessage.warning('没有解析到内容，格式示例：主动答问 2')
  try {
    const r: any = await behaviorApi.bulk({ items, category: importCategory.value })
    importVisible.value = false
    ElMessage.success(`已导入 ${r.imported} 条`)
    await loadBehaviors()
  } catch (e: any) {
    ElMessage.error(e?.message || '导入失败')
  }
}

function exportCsv() {
  const head = '时间,学生,学号,行为,分值\n'
  const body = records.value.map(r =>
    [r.created_at, r.student_name, r.student_code, r.behavior_name, r.score].join(',')).join('\n')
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
.bh-page { display: flex; flex-direction: column; gap: 12px; }
.bh-classbar { display: flex; align-items: center; gap: 10px; padding: 10px 14px; }
.bh-layout { display: grid; grid-template-columns: 260px minmax(0, 1fr) 380px; gap: 12px; align-items: start; }
@media (max-width: 1280px) {
  .bh-layout { grid-template-columns: 240px minmax(0, 1fr); }
  .bh-cats { grid-column: 1 / -1; }
}

.card { background: var(--app-card); border: 1px solid var(--app-border); border-radius: 12px; padding: 14px; }

/* 左栏 */
.panel-title { font-size: 14px; font-weight: 700; margin-bottom: 10px; }
.record-scroll { max-height: 520px; overflow: auto; }
.rec-row { display: flex; align-items: center; gap: 6px; padding: 6px 2px; border-bottom: 1px dashed var(--app-border); font-size: 12px; }
.rec-time { color: #8a919c; width: 38px; flex: none; }
.rec-name { font-weight: 600; max-width: 64px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rec-beh { flex: 1; color: #5c6470; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rec-score { font-weight: 700; }
.rec-del { color: #c3c8cf; cursor: pointer; opacity: 0; }
.rec-row:hover .rec-del { opacity: 1; }

/* 中栏 */
.bh-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.bh-toolbar { display: flex; flex-direction: column; gap: 10px; }
.tb-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.tb-row.second { border-top: 1px dashed var(--app-border); padding-top: 10px; }
.tb-search { width: 170px; }
.tb-gap { flex: 1; }
.tb-label { font-size: 13px; color: #4b5563; }
.group-head { padding: 0 4px 8px; border-bottom: 1px dashed var(--app-border); margin-bottom: 10px; }
.stu-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; }
.stu-card {
  border: 1px solid var(--app-border); border-radius: 10px; padding: 10px 12px;
  cursor: pointer; transition: all .12s ease; background: var(--app-card);
}
.stu-card:hover { border-color: var(--app-primary); }
.stu-card.picked { border-color: var(--app-primary); box-shadow: 0 0 0 1px var(--app-primary) inset; background: rgba(47,107,255,.06); }
.stu-top { display: flex; align-items: center; gap: 6px; }
.stu-name { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stu-bottom { display: flex; align-items: flex-end; justify-content: space-between; margin-top: 4px; }
.stu-code { font-size: 12px; color: #8a919c; }
.stu-total { font-size: 20px; font-weight: 700; line-height: 1; }

/* 右栏 */
.bh-cats { padding: 12px 12px 4px; }
.cat-tabs { display: flex; align-items: center; gap: 2px; border-bottom: 1px solid var(--app-border); padding-bottom: 8px; flex-wrap: wrap; }
.cat-tab { font-size: 13px; padding: 4px 8px; cursor: pointer; border-radius: 6px; color: #5c6470; }
.cat-tab em { font-style: normal; font-size: 11px; color: #9aa1ab; margin-left: 2px; }
.cat-tab.active { color: var(--app-primary); font-weight: 700; background: rgba(47,107,255,.08); }
.cat-ops { margin-left: auto; display: flex; gap: 10px; }
.cat-ops a { font-size: 13px; color: var(--app-primary); cursor: pointer; }
.cat-ops a:hover { text-decoration: underline; }
.cat-scroll { max-height: 620px; overflow: auto; padding: 10px 2px 14px; }
.cat { margin-bottom: 12px; }
.cat-head { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 700; padding: 4px 2px; cursor: pointer; }
.caret { font-size: 12px; color: #8a919c; transition: transform .15s; }
.caret.folded { transform: rotate(-90deg); }
.cat-count { margin-left: auto; font-size: 12px; font-weight: 400; color: #9aa1ab; }
.beh-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
.beh-btn {
  border: none; border-radius: 6px; padding: 8px 6px; font-size: 13px; color: #fff;
  cursor: pointer; line-height: 1.2; text-align: center; font-family: inherit;
  transition: transform .1s ease, box-shadow .1s ease; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.beh-btn em { font-style: normal; font-size: 12px; opacity: .9; }
.beh-btn.pos { background: #2f6bff; }
.beh-btn.neg { background: #ff4d6d; }
.beh-btn.redeem { background: #7c5cff; }
.beh-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 10px rgba(0,0,0,.12); }
.beh-btn.deleting { outline: 2px dashed #ff4d6d; }
.beh-btn.detail { background: transparent; border: 1px dashed var(--app-border); color: #6b7280; }
.beh-btn.detail:hover { border-color: var(--app-primary); color: var(--app-primary); }

.plus { color: #18a058; }
.minus { color: #d03050; }
.empty { text-align: center; color: #9aa1ab; font-size: 13px; padding: 26px 0; }
.empty.wide { grid-column: 1 / -1; }
.empty-icon { font-size: 26px; margin-bottom: 6px; }
.empty-svg { margin-bottom: 6px; }
.tiny { font-size: 12px; }
.muted { color: #8a919c; }
.mt10 { margin-top: 10px; }
</style>
