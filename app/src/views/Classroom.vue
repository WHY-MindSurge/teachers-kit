<template>
  <div class="page">
    <div class="card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row">
          <el-select v-model="classId" style="width: 170px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <el-button type="primary" :icon="'VideoPlay'" @click="roll">随机点名</el-button>
          <el-select v-model="behaviorId" placeholder="选择行为" style="width: 170px">
            <el-option v-for="b in behaviors" :key="b.id" :label="`${b.icon} ${b.name} (${b.type === 'sub' ? '-' : '+'}${b.score})`" :value="b.id" />
          </el-select>
          <el-button @click="applyBehavior" :disabled="!picked.length">应用到选中 {{ picked.length }} 人</el-button>
        </div>
        <div class="row">
          <el-input v-model="search" placeholder="搜索学生" clearable style="width: 160px" />
          <el-button @click="picked = []" :disabled="!picked.length">清空选择</el-button>
        </div>
      </div>
    </div>

    <div class="card mt16 roll-card">
      <div v-if="rolling" class="roll-name spinning">{{ rollingName }}</div>
      <div v-else-if="lastPicked" class="roll-name">{{ lastPicked }}</div>
      <div v-else class="muted">点击「随机点名」开始</div>
    </div>

    <div class="stu-grid mt16">
      <div v-for="s in filtered" :key="s.id" class="stu-card" :class="{ picked: isPicked(s.id) }" @click="toggle(s)">
        <div class="stu-name">{{ s.name }}</div>
        <div class="muted tiny">学号 {{ s.code }}</div>
        <div class="stu-score" :class="scoreOf(s.id) >= 0 ? 'plus' : 'minus'">{{ scoreOf(s.id) }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { behaviorApi, integralApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const classId = ref(store.currentClassId)
const students = ref<any[]>([])
const behaviors = ref<any[]>([])
const summary = ref<any[]>([])
const picked = ref<string[]>([])
const behaviorId = ref('')
const search = ref('')
const rolling = ref(false)
const rollingName = ref('')
const lastPicked = ref('')

const filtered = computed(() => students.value.filter(s => !search.value || s.name.includes(search.value) || (s.code || '').includes(search.value)))
const isPicked = (id: string) => picked.value.includes(id)
const scoreOf = (id: string) => summary.value.find(x => x.student_id === id)?.total || 0

function toggle(s: any) {
  const i = picked.value.indexOf(s.id)
  if (i >= 0) picked.value.splice(i, 1)
  else picked.value.push(s.id)
}

async function load() {
  if (!classId.value) return
  const res = await studentApi.list(classId.value)
  students.value = res.list
  summary.value = await integralApi.summary(classId.value)
}
async function onClassChange(id: string) {
  store.setClass(id); picked.value = []; await load()
}

async function roll() {
  if (!students.value.length) return ElMessage.warning('班级还没有学生')
  rolling.value = true
  const start = Date.now()
  const timer = setInterval(() => {
    rollingName.value = students.value[Math.floor(Math.random() * students.value.length)].name
  }, 70)
  await new Promise(r => setTimeout(r, 1500))
  clearInterval(timer)
  const target = students.value[Math.floor(Math.random() * students.value.length)]
  lastPicked.value = target.name
  rolling.value = false
  picked.value = [target.id]
  if (Date.now() - start < 1500) { /* noop */ }
}

async function applyBehavior() {
  if (!behaviorId.value) return ElMessage.warning('请选择行为')
  const res = await behaviorApi.apply({ classId: classId.value, studentIds: picked.value, behaviorId: behaviorId.value })
  ElMessage.success(`已记录，本次 ${res.delta > 0 ? '+' : ''}${res.delta} 分`)
  await load()
}

onMounted(async () => {
  if (!classId.value && store.classes.length) classId.value = store.classes[0].id
  behaviors.value = await behaviorApi.list()
  await load()
})
</script>

<style scoped>
.roll-card { display: grid; place-items: center; min-height: 120px; }
.roll-name { font-size: 40px; font-weight: 800; letter-spacing: 2px; }
.spinning { opacity: .75; }
.stu-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; }
.stu-card {
  background: var(--app-card); border: 1px solid var(--app-border); border-radius: 10px;
  padding: 14px; cursor: pointer; transition: all .15s ease; position: relative;
}
.stu-card:hover { border-color: var(--app-primary); }
.stu-card.picked { border-color: var(--app-primary); box-shadow: 0 0 0 2px rgba(47,107,255,.18); }
.stu-name { font-weight: 650; }
.tiny { font-size: 12px; }
.stu-score { position: absolute; right: 12px; top: 12px; font-weight: 700; }
.plus { color: #67c23a; }
.minus { color: #f56c6c; }
</style>
