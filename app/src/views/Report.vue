<template>
  <div class="page">
    <div class="card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row">
          <el-select v-model="classId" style="width: 180px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <span class="muted">共 {{ report.studentCount || 0 }} 名学生 · {{ report.workCount || 0 }} 份作业</span>
        </div>
        <el-button :icon="'Refresh'" @click="load">刷新</el-button>
      </div>
    </div>

    <div class="grid mt16" style="grid-template-columns: 1fr 1fr">
      <div class="card">
        <div class="card-title">作业完成率趋势</div>
        <div ref="trendEl" class="chart"></div>
      </div>
      <div class="card">
        <div class="card-title">作业状态分布</div>
        <div ref="pieEl" class="chart"></div>
      </div>
    </div>

    <div class="grid mt16" style="grid-template-columns: 1fr 1fr">
      <div class="card">
        <div class="card-title">分数段分布</div>
        <div ref="barEl" class="chart"></div>
      </div>
      <div class="card">
        <div class="card-title">学生积分排行</div>
        <el-table :data="report.ranking || []" height="300" size="small">
          <el-table-column type="index" label="#" width="50" />
          <el-table-column prop="code" label="学号" width="90" />
          <el-table-column prop="name" label="姓名" :min-width="nameWidth" />
          <el-table-column label="积分" width="90">
            <template #default="{ row }">
              <span :class="row.total >= 0 ? 'plus' : 'minus'">{{ row.total }}</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <div class="card mt16">
      <div class="row-between" style="flex-wrap: wrap; gap: 8px">
        <div class="row" style="flex-wrap: wrap">
          <el-select v-model="filters.subject" placeholder="科目（全部）" clearable style="width: 130px">
            <el-option v-for="s in subjects" :key="s.id" :label="s.name" :value="s.name" />
          </el-select>
          <el-select v-model="filters.kindId" placeholder="分类（全部）" clearable style="width: 130px">
            <el-option v-for="k in kinds" :key="k.id" :label="k.name" :value="k.id" />
          </el-select>
          <el-date-picker v-model="range" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始时间" end-placeholder="结束时间" style="width: 250px" />
          <el-button type="primary" :icon="'DataAnalysis'" @click="analyze">开始分析</el-button>
          <el-button @click="resetFilters">清空重置</el-button>
        </div>
        <div class="row">
          <el-button size="small" @click="quickRange(1)">看上月</el-button>
          <el-button size="small" @click="quickRange(3)">近三个月</el-button>
          <el-button type="success" :icon="'Download'" @click="exportCsv">导出 Excel</el-button>
        </div>
      </div>
    </div>

    <div class="card mt16">
      <div class="card-title">各次作业完成情况</div>
      <el-table :data="report.workStats || []" size="small">
        <el-table-column prop="title" label="作业标题" min-width="200" />
        <el-table-column prop="date" label="日期" width="130" />
        <el-table-column prop="finished" label="已完成" width="100" />
        <el-table-column prop="checked" label="已登记" width="100" />
        <el-table-column label="完成率" width="180">
          <template #default="{ row }">
            <el-progress :percentage="row.rate" :stroke-width="8" />
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, nextTick, onBeforeUnmount, computed } from 'vue'
import * as echarts from 'echarts'
import { ElMessage } from 'element-plus'
import { statsApi, workApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const classId = ref(store.currentClassId)
const report = ref<any>({})
const filters = ref<{ subject: string; kindId: string }>({ subject: '', kindId: '' })
const range = ref<[string, string] | null>(null)
const subjects = ref<any[]>([])
const kinds = ref<any[]>([])
const trendEl = ref<HTMLElement>()
const pieEl = ref<HTMLElement>()
const barEl = ref<HTMLElement>()
let charts: echarts.ECharts[] = []
// 学生名列宽随最长姓名自适应，完整显示不截断
const nameWidth = computed(() => {
  const names = (report.value.ranking || []).map((x: any) => String(x.name || ''))
  const maxLen = names.reduce((m: number, n: string) => Math.max(m, n.length), 4)
  return Math.min(360, Math.max(90, maxLen * 18 + 24))
})

function render() {
  const r = report.value
  charts.forEach(c => c.dispose())
  charts = []

  if (trendEl.value) {
    const c = echarts.init(trendEl.value)
    c.setOption({
      grid: { left: 40, right: 16, top: 16, bottom: 30 },
      xAxis: { type: 'category', data: (r.trend || []).map((x: any) => x.date || ''), axisLabel: { fontSize: 11 } },
      yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
      tooltip: { trigger: 'axis' },
      series: [{
        type: 'line', smooth: true, areaStyle: { opacity: .12 },
        data: (r.trend || []).map((x: any) => x.value),
        itemStyle: { color: '#2f6bff' }
      }]
    })
    charts.push(c)
  }
  if (pieEl.value) {
    const c = echarts.init(pieEl.value)
    c.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      series: [{
        type: 'pie', radius: ['42%', '68%'],
        data: (r.tagDistribution || []).map((x: any) => ({ name: x.name, value: x.value })),
        label: { formatter: '{b}\n{c}' }
      }]
    })
    charts.push(c)
  }
  if (barEl.value) {
    const c = echarts.init(barEl.value)
    c.setOption({
      grid: { left: 40, right: 16, top: 16, bottom: 30 },
      xAxis: { type: 'category', data: (r.scoreSections || []).map((x: any) => x.label) },
      yAxis: { type: 'value' },
      tooltip: { trigger: 'axis' },
      series: [{ type: 'bar', data: (r.scoreSections || []).map((x: any) => x.value), barWidth: '46%', itemStyle: { color: '#67c23a', borderRadius: [4, 4, 0, 0] } }]
    })
    charts.push(c)
  }
}

async function load() {
  if (!classId.value) return
  report.value = await statsApi.report(classId.value, {
    subject: filters.value.subject, kindId: filters.value.kindId,
    from: range.value?.[0], to: range.value?.[1]
  })
  await nextTick()
  render()
}
async function onClassChange(id: string) { store.setClass(id); await load() }
function analyze() { load() }
function resetFilters() { filters.value = { subject: '', kindId: '' }; range.value = null; load() }
function quickRange(months: number) {
  const end = new Date()
  const start = new Date()
  start.setMonth(start.getMonth() - months)
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  range.value = [fmt(start), fmt(end)]
  load()
}
function csvCell(v: any) {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}
function exportCsv() {
  const r = report.value
  const lines: string[] = []
  const ws = r.workStats || []
  if (ws.length) {
    lines.push('各次作业完成情况')
    lines.push('作业标题,日期,已完成,已登记,完成率%')
    for (const w of ws) lines.push([w.title, w.date, w.finished, w.checked, w.rate].map(csvCell).join(','))
  }
  const rk = r.ranking || []
  if (rk.length) {
    if (lines.length) lines.push('')
    lines.push('学生积分排行')
    lines.push('学号,姓名,积分')
    for (const s of rk) lines.push([s.code, s.name, s.total].map(csvCell).join(','))
  }
  if (!lines.length) return ElMessage.warning('暂无可导出的数据')
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `分析中心_${Date.now()}.csv`
  a.click()
}

function onResize() { charts.forEach(c => c.resize()) }

onMounted(async () => {
  if (!classId.value && store.classes.length) classId.value = store.classes[0].id
  subjects.value = await workApi.subjects()
  kinds.value = await workApi.kinds()
  await load()
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  charts.forEach(c => c.dispose())
})
</script>

<style scoped>
.chart { width: 100%; height: 280px; }
.plus { color: #67c23a; font-weight: 700; }
.minus { color: #f56c6c; font-weight: 700; }
</style>
