<template>
  <div class="page">
    <div class="card no-print">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="card-title" style="margin: 0">制作学生码</div>
        <div class="row">
          <el-select v-model="classId" style="width: 170px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <el-radio-group v-model="mode" size="small">
            <el-radio-button value="sticker">贴纸码</el-radio-button>
            <el-radio-button value="paper">试卷码</el-radio-button>
            <el-radio-button value="draft">草稿码</el-radio-button>
          </el-radio-group>
        </div>
      </div>
      <p class="muted tiny">{{ modeHint }}</p>

      <div class="steps">
        <div class="step">
          <div class="step-label">1 · 给谁做</div>
          <div class="row">
            <el-radio-group v-model="target">
              <el-radio value="class">整班生成</el-radio>
              <el-radio value="pick">指定学生</el-radio>
            </el-radio-group>
            <el-button v-if="target === 'pick'" size="small" @click="pickVisible = true">选择学生（已选 {{ selectedIds.length }}）</el-button>
          </div>
        </div>
        <div class="step">
          <div class="step-label">2 · 规格份数（每人几贴）</div>
          <el-radio-group v-model="copies">
            <el-radio-button :value="1">1 贴</el-radio-button>
            <el-radio-button :value="7">7 贴</el-radio-button>
            <el-radio-button :value="14">14 贴</el-radio-button>
            <el-radio-button :value="21">21 贴</el-radio-button>
          </el-radio-group>
        </div>
        <div class="step">
          <div class="step-label">3 · 码下方文字</div>
          <div class="row">
            <el-checkbox v-model="showName">姓名</el-checkbox>
            <el-checkbox v-model="showCode">学号</el-checkbox>
            <el-checkbox v-model="showCreated">生成时间</el-checkbox>
          </div>
        </div>
      </div>

      <div class="row-between">
        <div class="muted tiny">
          已选 {{ target === 'class' ? students.length : selectedIds.length }} 人 · 每人 {{ copies }} 贴 · 共 {{ totalCount }} 个码
        </div>
        <div class="row">
          <el-button :icon="'Refresh'" @click="render">刷新预览</el-button>
          <el-button type="primary" :icon="'Printer'" @click="print">打印 / 导出 PDF</el-button>
        </div>
      </div>
    </div>

    <div class="preview-wrap">
      <div class="a4" :class="'m-' + mode">
        <div class="code-grid" :class="gridClass">
          <div v-for="cell in cells" :key="cell.key" class="cell">
            <img :src="cell.img" class="qr" />
            <div v-if="showName" class="cap">{{ cell.name }}</div>
            <div v-if="showCode" class="cap muted">{{ cell.code }}</div>
            <div v-if="showCreated" class="cap muted tiny">本地生成</div>
          </div>
        </div>
      </div>
    </div>

    <el-dialog v-model="pickVisible" title="选择学生" width="520px">
      <el-checkbox v-model="pickAll" @change="togglePickAll">全选</el-checkbox>
      <div class="pick-grid">
        <el-checkbox v-for="s in students" :key="s.id" v-model="pickedMap[s.id]" @change="syncPicked">{{ s.name }}</el-checkbox>
      </div>
      <template #footer><el-button type="primary" @click="pickVisible = false">确定</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import QRCode from 'qrcode'
import { studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const route = useRoute()
const classId = ref(store.currentClassId || String(route.query.classId || ''))
const students = ref<any[]>([])
const mode = ref<'sticker' | 'paper' | 'draft'>('sticker')
const target = ref<'class' | 'pick'>('class')
const copies = ref(7)
const showName = ref(true)
const showCode = ref(true)
const showCreated = ref(false)
const cells = ref<any[]>([])
const pickVisible = ref(false)
const pickedMap = reactive<Record<string, boolean>>({})
const pickAll = ref(false)
const selectedIds = ref<string[]>([])

const modeHint = computed(() => ({
  sticker: '贴纸码：A4 每行 7 个约 2.5cm 的码，虚线间隔，剪开贴作业本，贴一次长期用。',
  paper: '试卷码：每行 1 个较大的码，印在卷头，收卷一扫就知道是谁。',
  draft: '草稿码：A4 每页 2×2 或 3×3 格，裁切后夹在草稿本里使用。'
}[mode.value]))
const gridClass = computed(() => ({ sticker: 'g7', paper: 'g1', draft: 'g3' }[mode.value]))
const totalCount = computed(() => (target.value === 'class' ? students.value.length : selectedIds.value.length) * copies.value)

function codeText(s: any) {
  return `TKSTU:${s.id}`
}

async function render() {
  await new Promise(r => setTimeout(r, 0))
  const pool = (target.value === 'class' ? students.value : students.value.filter(s => selectedIds.value.includes(s.id)))
  const list: any[] = []
  for (const s of pool) {
    const img = await QRCode.toDataURL(codeText(s), { width: 200, margin: 1, errorCorrectionLevel: 'M' })
    for (let i = 0; i < copies.value; i++) list.push({ key: s.id + '-' + i, img, name: s.name, code: s.code })
  }
  cells.value = list
}

async function load() {
  if (!classId.value) return
  const res = await studentApi.list(classId.value)
  students.value = res.list
  selectedIds.value = res.list.map(s => s.id)
  res.list.forEach(s => { pickedMap[s.id] = true })
  await render()
}
function onClassChange(id: string) { store.setClass(id); load() }
function syncPicked() { selectedIds.value = Object.keys(pickedMap).filter(k => pickedMap[k]) }
function togglePickAll(v: any) { students.value.forEach(s => { pickedMap[s.id] = !!(v as boolean) }); syncPicked() }
function print() { window.print() }

onMounted(() => { if (!classId.value && store.classes.length) classId.value = store.classes[0].id; load() })
</script>

<style scoped>
.tiny { font-size: 12px; }
.steps { display: flex; flex-direction: column; gap: 12px; margin: 14px 0; }
.step-label { font-weight: 700; margin-bottom: 6px; font-size: 13px; }
.preview-wrap { overflow: auto; padding: 16px; }
.a4 { width: 210mm; min-height: 297mm; background: #fff; padding: 10mm; box-shadow: 0 4px 20px rgba(0,0,0,.12); margin: 0 auto; }
.code-grid { display: grid; gap: 4mm; }
.g7 { grid-template-columns: repeat(7, 1fr); }
.g1 { grid-template-columns: 1fr; }
.g3 { grid-template-columns: repeat(3, 1fr); }
.cell { text-align: center; border: 1px dashed #ddd; border-radius: 4px; padding: 3mm 1mm; }
.qr { width: 100%; max-width: 34mm; display: block; margin: 0 auto; }
.m-paper .qr { max-width: 40mm; }
.cap { font-size: 11px; line-height: 1.3; color: #222; }
.pick-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 10px; }
@media print {
  .no-print { display: none !important; }
  .preview-wrap { padding: 0; overflow: visible; }
  .a4 { box-shadow: none; margin: 0; width: 210mm; min-height: 0; }
  @page { size: A4; margin: 0; }
}
</style>
