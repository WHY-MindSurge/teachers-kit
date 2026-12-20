<template>
  <div class="page">
    <div class="card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row" style="flex-wrap: wrap">
          <el-select v-model="classId" style="width: 170px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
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

    <!-- 随机抽查 -->
    <div class="card mt16">
      <div class="roll-head">
        <div class="row" style="gap: 10px; flex-wrap: wrap">
          <el-button type="primary" size="large" :loading="rolling" :icon="'VideoPlay'" @click="roll">开始抽查</el-button>
          <el-popover placement="bottom-start" :width="320" trigger="click">
            <template #reference>
              <el-button size="large" :icon="'Setting'">抽查设置</el-button>
            </template>
            <div class="set-pane">
              <div class="set-row">
                <span>抽取人数</span>
                <el-input-number v-model="settings.count" :min="1" :max="9" size="small" />
              </div>
              <div class="set-row" style="align-items: flex-start">
                <span style="padding-top: 4px">指定分组</span>
                <el-select
                  v-model="settings.groups"
                  multiple
                  collapse-tags
                  collapse-tags-tooltip
                  placeholder="不选 = 全班"
                  size="small"
                  style="flex: 1"
                >
                  <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
                </el-select>
              </div>
              <div class="set-row">
                <span>卡片样式</span>
                <el-radio-group v-model="settings.style" size="small">
                  <el-radio-button value="paper">纸牌</el-radio-button>
                  <el-radio-button value="blue">蓝卡</el-radio-button>
                  <el-radio-button value="black">黑板</el-radio-button>
                  <el-radio-button value="gradient">渐变</el-radio-button>
                </el-radio-group>
              </div>
              <div class="set-row">
                <span>语音播报</span>
                <el-switch v-model="settings.speech" />
              </div>
              <div class="muted tiny" style="margin-top: 4px">设置即调即存，按班级记住。</div>
              <div class="row" style="margin-top: 8px">
                <el-button size="small" @click="resetRoll">清除本次抽查进度</el-button>
              </div>
            </div>
          </el-popover>
          <span class="cfg-text">{{ configText }}</span>
        </div>
        <div class="muted tiny">抽到 {{ drawnIds.length }} 人 · 切换页面回来进度不丢</div>
      </div>

      <div class="card-stage">
        <div v-if="rolling" class="flip-card card-rolling" :class="['style-' + settings.style]">
          <div class="face back">
            <div class="roll-spin-name">{{ rollingName }}</div>
          </div>
        </div>
        <template v-else>
          <div
            v-for="s in drawnStudents"
            :key="s.id"
            class="flip-card"
            :class="['style-' + settings.style, { flipped: flipped }]"
            @click="flipped = !flipped"
          >
            <div class="face back">
              <div class="card-back-text">{{ s.name }}</div>
              <div class="card-back-sub">点击翻牌</div>
            </div>
            <div class="face front">
              <div class="card-front-name" :title="s.name">{{ s.name }}</div>
              <div class="card-front-sub">学号 {{ s.code }}</div>
            </div>
          </div>
        </template>
        <div v-if="!rolling && !drawnStudents.length" class="muted">点击「开始抽查」开始</div>
      </div>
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
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { behaviorApi, classApi, integralApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

type CardStyle = 'paper' | 'blue' | 'black' | 'gradient'
const DEFAULT_SETTINGS = { count: 1, groups: [] as string[], style: 'paper' as CardStyle, speech: true }

const store = useUserStore()
const classId = ref(store.currentClassId)
const students = ref<any[]>([])
const behaviors = ref<any[]>([])
const summary = ref<any[]>([])
const groups = ref<any[]>([])
const picked = ref<string[]>([])
const behaviorId = ref('')
const search = ref('')
const rolling = ref(false)
const rollingName = ref('')
const drawnIds = ref<string[]>([])
const flipped = ref(false)
const settings = reactive({ ...DEFAULT_SETTINGS, groups: [] as string[] })

const filtered = computed(() => students.value.filter(s => !search.value || s.name.includes(search.value) || (s.code || '').includes(search.value)))
const drawnStudents = computed(() => drawnIds.value.map(id => students.value.find(s => s.id === id)).filter(Boolean))
const isPicked = (id: string) => picked.value.includes(id)
const scoreOf = (id: string) => summary.value.find(x => x.student_id === id)?.total || 0
const pool = computed(() => {
  const gs = settings.groups || []
  if (!gs.length) return students.value
  return students.value.filter(s => gs.includes(s.group_id))
})
const configText = computed(() => {
  const g = settings.groups?.length
    ? groups.value.filter(x => settings.groups.includes(x.id)).map(x => x.name).join('、')
    : '全班'
  const styleName: Record<string, string> = { paper: '纸牌', blue: '蓝卡', black: '黑板', gradient: '渐变' }
  return `${settings.count}人 · ${g} · ${styleName[settings.style]} · 语音${settings.speech ? '开' : '关'}`
})

const setKey = () => 'tk_roll_settings_' + (classId.value || 'default')
const stateKey = () => 'tk_roll_state_' + (classId.value || 'default')

function loadSettings() {
  try {
    const raw = localStorage.getItem(setKey())
    Object.assign(settings, { ...DEFAULT_SETTINGS, groups: [], ...(raw ? JSON.parse(raw) : {}) })
  } catch (e) { Object.assign(settings, { ...DEFAULT_SETTINGS, groups: [] }) }
}
function saveSettings() { try { localStorage.setItem(setKey(), JSON.stringify(settings)) } catch (e) { /* 忽略 */ } }
function saveState() {
  try { localStorage.setItem(stateKey(), JSON.stringify({ drawnIds: drawnIds.value, flipped: flipped.value })) } catch (e) { /* 忽略 */ }
}
function loadState() {
  try {
    const raw = localStorage.getItem(stateKey())
    const st = raw ? JSON.parse(raw) : null
    drawnIds.value = st?.drawnIds || []
    flipped.value = !!st?.flipped
  } catch (e) { drawnIds.value = []; flipped.value = false }
}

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
  try { groups.value = await classApi.groups(classId.value) } catch (e) { groups.value = [] }
  loadSettings()
  loadState()
  drawnIds.value = drawnIds.value.filter(id => students.value.some(s => s.id === id))
}
async function onClassChange(id: string) {
  store.setClass(id); picked.value = []; drawnIds.value = []; flipped.value = false; await load()
}

let voiceReady = false
function pickVoice() {
  if (voiceReady || typeof speechSynthesis === 'undefined') return null
  const vs = speechSynthesis.getVoices()
  const zh = vs.find(v => /zh[-_]CN|Chinese|中文|普通话/i.test(v.lang + ' ' + v.name)) || vs.find(v => /^zh/i.test(v.lang))
  if (zh) voiceReady = true
  return zh
}
function speak(text: string) {
  if (!settings.speech) return
  try {
    let spoken = false
    if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'zh-CN'; u.rate = 0.95; u.pitch = 1; u.volume = 1
      const v = pickVoice()
      if (v) u.voice = v
      u.onstart = () => { spoken = true }
      u.onerror = () => { if (!spoken) onlineSpeak(text) }
      speechSynthesis.speak(u)
      // 兜底：1.2 秒内未开始播报，走在线语音
      setTimeout(() => { if (!spoken && !speechSynthesis.speaking) onlineSpeak(text) }, 1200)
      return
    }
  } catch (e) { /* 降级到在线语音 */ }
  onlineSpeak(text)
}
let fallbackAudio: HTMLAudioElement | null = null
function onlineSpeak(text: string) {
  try {
    if (fallbackAudio) { fallbackAudio.pause(); fallbackAudio = null }
    const a = new Audio('https://dict.youdao.com/dictvoice?le=zh&audio=' + encodeURIComponent(text))
    fallbackAudio = a
    a.play().catch(() => { /* 无网络时静默，不影响抽查 */ })
  } catch (e) { /* 忽略 */ }
}

async function roll() {
  const list = pool.value
  if (!list.length) return ElMessage.warning('当前抽查范围内没有学生')
  rolling.value = true
  flipped.value = false
  const start = Date.now()
  const timer = setInterval(() => {
    rollingName.value = list[Math.floor(Math.random() * list.length)].name
  }, 70)
  await new Promise(r => setTimeout(r, 1500))
  clearInterval(timer)
  const n = Math.max(1, Math.min(Number(settings.count) || 1, list.length))
  const shuffled = [...list].sort(() => Math.random() - 0.5).slice(0, n)
  drawnIds.value = shuffled.map(s => s.id)
  picked.value = [...drawnIds.value]
  rolling.value = false
  await new Promise(r => setTimeout(r, 60))
  flipped.value = true
  saveState()
  const names = shuffled.map(s => s.name).join('、')
  if (Date.now() - start < 1500) { /* noop */ }
  speak(shuffled.length === 1 ? shuffled[0].name : names)
}
function resetRoll() {
  drawnIds.value = []; flipped.value = false; picked.value = []; saveState()
}

async function applyBehavior() {
  if (!behaviorId.value) return ElMessage.warning('请选择行为')
  const res = await behaviorApi.apply({ classId: classId.value, studentIds: picked.value, behaviorId: behaviorId.value })
  ElMessage.success(`已记录，本次 ${res.delta > 0 ? '+' : ''}${res.delta} 分`)
  await load()
}

watch(settings, saveSettings, { deep: true })
watch(flipped, saveState)

onMounted(async () => {
  if (!classId.value && store.classes.length) classId.value = store.classes[0].id
  behaviors.value = await behaviorApi.list()
  await load()
  if (typeof speechSynthesis !== 'undefined') {
    try { speechSynthesis.onvoiceschanged = () => { voiceReady = false; pickVoice() } } catch (e) { /* 忽略 */ }
  }
})
onBeforeUnmount(() => { try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel() } catch (e) { /* 忽略 */ } })
</script>

<style scoped>
.roll-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.cfg-text { color: var(--app-muted); font-size: 13px; }
.set-pane { font-size: 13px; }
.set-row { display: flex; align-items: center; gap: 10px; margin: 8px 0; }
.set-row > span:first-child { width: 66px; flex: none; color: var(--app-muted); }
.card-stage { display: flex; justify-content: center; gap: 18px; flex-wrap: wrap; min-height: 190px; align-items: center; perspective: 1200px; }
.flip-card { width: 150px; height: 190px; position: relative; cursor: pointer; transform-style: preserve-3d; transition: transform .6s cubic-bezier(.2,.7,.2,1); }
.flip-card.flipped { transform: rotateY(180deg); }
.flip-card.card-rolling { transform: none; cursor: default; }
.face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 10px; overflow: hidden; text-align: center; }
.front { transform: rotateY(180deg); }
.roll-spin-name { font-size: 22px; font-weight: 800; }
.card-back-text { font-size: 24px; font-weight: 800; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card-back-sub { font-size: 11px; opacity: .65; margin-top: 8px; }
.card-front-name { font-size: 24px; font-weight: 800; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card-front-sub { font-size: 12px; opacity: .7; margin-top: 8px; }
/* 纸牌 */
.style-paper .back { background: repeating-linear-gradient(45deg, #f2e8d5, #f2e8d5 8px, #e9dcc4 8px, #e9dcc4 16px); color: #6b4f2a; border: 1px solid #d8c3a0; }
.style-paper .front { background: #fffdf7; color: #4a3b22; border: 1px solid #d8c3a0; box-shadow: 0 30px 60px rgba(0,0,0,.12); }
/* 蓝卡 */
.style-blue .back { background: linear-gradient(135deg, #4b8bff, #2f6bff); color: #fff; }
.style-blue .front { background: linear-gradient(135deg, #eaf1ff, #ffffff); color: #1f4fd8; border: 1px solid #bcd0ff; box-shadow: 0 30px 60px rgba(47,107,255,.14); }
/* 黑板：背面是黑板，翻开是白纸配木框 */
.style-black .back { background: #1f3a2e; color: #e9f5ec; border: 10px solid #8a5a30; box-shadow: inset 0 0 40px rgba(0,0,0,.35); border-radius: 8px; }
.style-black .front { background: #ffffff; color: #1f2d3d; border: 10px solid #8a5a30; border-radius: 8px; box-shadow: 0 30px 60px rgba(0,0,0,.16); }
/* 渐变 */
.style-gradient .back { background: linear-gradient(135deg, #ff7a59, #ff3d81 55%, #7b2ff7); color: #fff; }
.style-gradient .front { background: linear-gradient(135deg, #fff5d6, #e8f7ff 55%, #ffe9f7); color: #5b2a86; border: 1px solid #fff; box-shadow: 0 30px 60px rgba(123,47,247,.16); }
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
