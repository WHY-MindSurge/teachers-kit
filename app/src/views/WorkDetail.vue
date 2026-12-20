<template>
  <div class="page">
    <div v-if="work" class="card">
      <div class="row-between">
        <div>
          <div class="title">{{ work.title }}</div>
          <div class="muted tiny">
            {{ cls?.name }} · {{ work.subject || '未设置科目' }} · {{ work.work_date }}
          </div>
        </div>
        <div class="row">
          <el-button @click="$router.push('/works')">返回</el-button>
          <el-button :icon="'Download'" @click="exportCsv">导出表格</el-button>
          <el-button type="primary" :loading="saving" @click="save">保存批改</el-button>
        </div>
      </div>
      <div v-if="work.content" class="content-box">{{ work.content }}</div>
      <div class="summary">
        <div v-for="t in tags" :key="t.id" class="sum-item">
          <div class="sum-num">{{ countByTag(t.id) }}</div>
          <div class="muted tiny">{{ t.name }}</div>
        </div>
      </div>
    </div>

    <div class="card mt16">
      <div class="row" style="margin-bottom: 10px; flex-wrap: wrap; gap: 8px">
        <el-input v-model="keyword" placeholder="搜索学生" clearable style="width: 180px" />
        <el-select v-model="batchTag" placeholder="批量设为状态" clearable style="width: 160px">
          <el-option v-for="t in tags" :key="t.id" :label="t.name" :value="t.id" />
        </el-select>
        <el-button @click="applyBatch" :disabled="!checkedIds.length">应用到选中 {{ checkedIds.length }} 人</el-button>
        <el-button @click="toggleAll">{{ allChecked ? '取消全选' : '全选' }}</el-button>
        <el-popover placement="bottom-start" :width="300" trigger="click">
          <template #reference>
            <el-button :icon="'Setting'">卡片布局设置</el-button>
          </template>
          <div class="layout-pane">
            <div class="muted tiny" style="margin-bottom: 6px">按班级自动记住（{{ cls?.name || '' }}）</div>
            <div class="layout-row">
              <span>卡片宽度</span>
              <el-slider v-model="layout.width" :min="160" :max="420" :step="10" style="flex: 1" />
              <b>{{ layout.width }}px</b>
            </div>
            <div class="layout-row">
              <span>内边距</span>
              <el-slider v-model="layout.padding" :min="6" :max="28" :step="1" style="flex: 1" />
              <b>{{ layout.padding }}px</b>
            </div>
            <div class="layout-row">
              <span>卡片间距</span>
              <el-slider v-model="layout.gap" :min="4" :max="28" :step="1" style="flex: 1" />
              <b>{{ layout.gap }}px</b>
            </div>
            <div class="layout-row">
              <span>字号</span>
              <el-slider v-model="layout.fontSize" :min="11" :max="20" :step="1" style="flex: 1" />
              <b>{{ layout.fontSize }}px</b>
            </div>
            <div class="row" style="margin-top: 8px">
              <el-button size="small" @click="resetLayout">恢复默认</el-button>
            </div>
          </div>
        </el-popover>
        <span class="muted tiny">已选 {{ checkedIds.length }} / {{ filteredRows.length }} · 分数会同步计入学生积分</span>
      </div>

      <!-- 状态栏：宽度随状态名自动伸缩，点击可收成窄边 -->
      <div class="status-bar" :class="{ collapsed: statusCollapsed }">
        <el-button size="small" class="status-toggle" @click="statusCollapsed = !statusCollapsed">
          {{ statusCollapsed ? '状态 ▸' : '状态 ▾' }}
        </el-button>
        <div v-if="!statusCollapsed" class="status-chip" :class="{ on: activeTag === '' }" @click="activeTag = ''">
          全部 <b>{{ rows.length }}</b>
        </div>
        <div
          v-for="t in tags"
          v-show="!statusCollapsed"
          :key="t.id"
          class="status-chip"
          :class="{ on: activeTag === t.id }"
          @click="activeTag = activeTag === t.id ? '' : t.id"
        >
          {{ t.name }} <b>{{ countByTag(t.id) }}</b>
        </div>
      </div>

      <!-- 学生卡片流式布局 -->
      <div class="stu-flow" :style="flowStyle">
        <div
          v-for="r in filteredRows"
          :key="r.student.id"
          class="stu-card"
          :class="{ checked: isChecked(r.student.id) }"
          :style="cardStyle"
          @click="toggleCheck(r.student.id)"
        >
          <div class="card-top">
            <el-checkbox :model-value="isChecked(r.student.id)" @click.stop @change="toggleCheck(r.student.id)" />
            <span class="stu-code">{{ r.student.code }}</span>
            <span class="stu-name" :title="r.student.name">{{ r.student.name }}</span>
            <div class="stu-score" @click.stop>
              <el-input-number
                v-model="r.score"
                :min="0"
                :max="100"
                size="small"
                controls-position="right"
                style="width: 76px"
              />
            </div>
          </div>
          <div class="card-row" @click.stop>
            <el-select v-model="r.tagId" size="small" placeholder="未登记" clearable class="status-select">
              <el-option v-for="t in tags" :key="t.id" :label="t.name" :value="t.id" />
            </el-select>
          </div>
          <div class="card-row" @click.stop>
            <el-input v-model="r.comment" size="small" placeholder="写一句评语…" />
          </div>
        </div>
      </div>
      <div v-if="!filteredRows.length" class="muted" style="padding: 24px 0; text-align: center">没有符合条件的学生</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { workApi } from '@/api'
import { download } from '@/api/http'

const route = useRoute()
const work = ref<any>(null)
const cls = ref<any>(null)
const tags = ref<any[]>([])
const rows = ref<any[]>([])
const keyword = ref('')
const checkedIds = ref<string[]>([])
const batchTag = ref('')
const saving = ref(false)
const statusCollapsed = ref(false)
const activeTag = ref('')
const layout = reactive({ width: 240, padding: 12, gap: 12, fontSize: 14 })
const DEFAULT_LAYOUT = { width: 240, padding: 12, gap: 12, fontSize: 14 }

const filteredRows = computed(() =>
  rows.value.filter(r =>
    (!keyword.value || r.student.name.includes(keyword.value) || (r.student.code || '').includes(keyword.value)) &&
    (!activeTag.value || r.tagId === activeTag.value)
  )
)
const allChecked = computed(() => filteredRows.value.length > 0 && filteredRows.value.every(r => checkedIds.value.includes(r.student.id)))
const countByTag = (tagId: string) => rows.value.filter(r => r.tagId === tagId).length
const isChecked = (id: string) => checkedIds.value.includes(id)
const flowStyle = computed(() => ({
  gridTemplateColumns: `repeat(auto-fill, minmax(${layout.width}px, 1fr))`,
  gap: layout.gap + 'px'
}))
const cardStyle = computed(() => ({ padding: layout.padding + 'px', fontSize: layout.fontSize + 'px' }))

function toggleCheck(id: string) {
  const i = checkedIds.value.indexOf(id)
  if (i >= 0) checkedIds.value.splice(i, 1)
  else checkedIds.value.push(id)
}
function toggleAll() {
  if (allChecked.value) {
    const visible = new Set(filteredRows.value.map(r => r.student.id))
    checkedIds.value = checkedIds.value.filter(id => !visible.has(id))
  } else {
    const set = new Set(checkedIds.value)
    for (const r of filteredRows.value) set.add(r.student.id)
    checkedIds.value = [...set]
  }
}

const layoutKey = () => 'tk_work_layout_' + (cls.value?.id || 'default')
function loadLayout() {
  try {
    const raw = localStorage.getItem(layoutKey())
    if (raw) Object.assign(layout, { ...DEFAULT_LAYOUT, ...JSON.parse(raw) })
    else Object.assign(layout, DEFAULT_LAYOUT)
  } catch (e) { Object.assign(layout, DEFAULT_LAYOUT) }
}
function resetLayout() { Object.assign(layout, DEFAULT_LAYOUT) }

async function load() {
  const data = await workApi.detail(String(route.params.id))
  work.value = data.work
  cls.value = data.class
  tags.value = data.tags
  rows.value = data.rows.map((r: any) => ({
    student: r.student,
    tagId: r.check?.tag_id || '',
    score: r.check?.score ?? undefined,
    comment: r.check?.comment || ''
  }))
  loadLayout()
}

function applyBatch() {
  if (!batchTag.value) return ElMessage.warning('请选择要应用的状态')
  for (const r of rows.value) {
    if (checkedIds.value.includes(r.student.id)) r.tagId = batchTag.value
  }
  ElMessage.success(`已应用给 ${checkedIds.value.length} 人，记得保存`)
}

async function save() {
  saving.value = true
  try {
    await workApi.saveChecks(work.value.id, rows.value.map(r => ({
      studentId: r.student.id,
      tagId: r.tagId || null,
      score: r.score === undefined || r.score === null ? null : Number(r.score),
      comment: r.comment || ''
    })))
    ElMessage.success('保存成功')
    await load()
  } finally { saving.value = false }
}

function exportCsv() { download(`/api/works/${work.value.id}/export`, work.value.title + '.csv') }

watch(layout, (v) => {
  try { localStorage.setItem(layoutKey(), JSON.stringify(v)) } catch (e) { /* 忽略 */ }
}, { deep: true })

onMounted(load)
</script>

<style scoped>
.title { font-size: 20px; font-weight: 700; }
.tiny { font-size: 12px; }
.content-box {
  margin-top: 10px; padding: 12px; border-radius: 8px; background: var(--app-bg);
  white-space: pre-wrap; line-height: 1.7; font-size: 14px;
}
.summary { display: flex; gap: 28px; margin-top: 14px; flex-wrap: wrap; }
.sum-item { text-align: center; }
.sum-num { font-size: 22px; font-weight: 700; }
.layout-pane { font-size: 13px; }
.layout-row { display: flex; align-items: center; gap: 10px; margin: 8px 0; }
.layout-row > span { width: 62px; color: var(--app-muted); }
.layout-row > b { width: 48px; text-align: right; }
.status-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
.status-bar.collapsed { gap: 0; }
.status-toggle { flex: none; }
.status-chip {
  display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 14px;
  border: 1px solid var(--app-border); background: var(--app-card); cursor: pointer;
  white-space: nowrap; font-size: 13px; width: auto; transition: all .15s ease;
}
.status-chip b { color: var(--app-primary); }
.status-chip.on { border-color: var(--app-primary); color: var(--app-primary); background: rgba(47,107,255,.08); }
.stu-flow { display: grid; }
.stu-card {
  border: 1px solid var(--app-border); border-radius: 10px; background: var(--app-card);
  cursor: pointer; transition: border-color .15s ease, box-shadow .15s ease; min-width: 0;
}
.stu-card:hover { border-color: var(--app-primary); }
.stu-card.checked { border-color: var(--app-primary); box-shadow: 0 0 0 2px rgba(47,107,255,.16); }
.card-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.stu-code { color: var(--app-muted); font-size: 12px; flex: none; }
.stu-name {
  flex: 1; min-width: 0; font-weight: 650; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap;
}
.stu-score { flex: none; margin-left: auto; }
.stu-score :deep(.el-input-number) { width: 76px; }
.card-row { margin-top: 6px; min-width: 0; overflow: hidden; }
.card-row :deep(.el-input), .card-row :deep(.el-select) { width: 100%; }
.status-select { width: 100%; }
</style>
