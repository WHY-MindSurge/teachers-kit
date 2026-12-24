<template>
  <div class="page works-page">
    <div class="card toolbar-card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row" style="flex-wrap: wrap; gap: 8px">
          <el-select v-model="classId" style="width: 160px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <el-input v-model="keyword" placeholder="搜索作业标题/内容" clearable style="width: 200px" @input="load" @keyup.enter="load" />
          <el-select v-model="kindId" placeholder="全部分类" clearable style="width: 130px" @change="load">
            <el-option v-for="k in kinds" :key="k.id" :label="k.name" :value="k.id" />
          </el-select>
        </div>
        <div class="row" style="gap: 8px">
          <el-button @click="tagVisible = true">状态组管理</el-button>
          <el-button @click="kindVisible = true">分类科目</el-button>
          <el-button v-if="!bulk" @click="enterBulk">批量操作</el-button>
          <el-button v-else @click="exitBulk">取消</el-button>
          <el-button type="primary" @click="openCreate">发布作业</el-button>
        </div>
      </div>

      <div class="subj-tabs">
        <button type="button" class="subj-tab" :class="{ on: subjectFilter === '' }" @click="subjectFilter = ''">全部</button>
        <button v-for="s in subjectTabs" :key="s" type="button" class="subj-tab" :class="{ on: subjectFilter === s }" @click="subjectFilter = s">{{ s }}</button>
      </div>

      <div v-if="bulk" class="row bulk-bar">
        <el-checkbox :model-value="allVisibleSelected" @change="v => v ? selectAllVisible() : selectedIds = []">全选</el-checkbox>
        <span class="muted tiny">已选 {{ selectedIds.length }} 份作业</span>
        <el-button size="small" type="danger" plain :disabled="!selectedIds.length" @click="removeSelected">批量删除</el-button>
      </div>
    </div>

    <template v-if="filtered.length">
      <section v-for="g in groups" :key="g.month" class="month-group">
        <button type="button" class="month-head" @click="toggleMonth(g.month)">
          <span class="month-arrow" :class="{ open: !collapsed[g.month] }">▸</span>
          <span>{{ g.label }}</span>
          <span class="muted tiny">{{ g.items.length }} 份作业</span>
        </button>
        <div v-show="!collapsed[g.month]" class="work-grid">
          <article
            v-for="w in g.items"
            :key="w.id"
            class="work-card"
            :class="{ selected: selectedIds.includes(w.id), bulk }"
            @click="onCardClick(w)"
          >
            <div class="wc-head">
              <el-checkbox v-if="bulk" :model-value="selectedIds.includes(w.id)" @click.stop @change="toggleSelect(w.id)" />
              <span class="wc-title" @click.stop="openDetail(w)">{{ w.title }}</span>
              <span class="wc-date">{{ w.work_date }}</span>
              <el-dropdown v-if="!bulk" trigger="click" @command="cmd => onCardCmd(cmd, w)" @click.stop>
                <button type="button" class="wc-more" title="更多操作" @click.stop>⋯</button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="edit">编辑</el-dropdown-item>
                    <el-dropdown-item command="export">导出</el-dropdown-item>
                    <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>

            <div class="wc-meta">
              <span v-if="w.subject">科目：{{ w.subject }}</span>
              <span v-if="w.kind_name">分类：{{ w.kind_name }}</span>
              <span v-if="!w.subject && !w.kind_name" class="muted">未设置科目与分类</span>
            </div>

            <div class="wc-content" :class="{ empty: !w.content }">{{ w.content || '（无作业内容）' }}</div>

            <div class="wc-power">
              <span class="muted">家长权限：</span>
              <span class="pchip" :class="{ off: !w.power?.work }">作业</span>
              <span class="pchip" :class="{ off: !w.power?.score }">评分</span>
              <span class="pchip" :class="{ off: !w.power?.comment }">评语</span>
              <span class="pchip" :class="{ off: !w.power?.image }">图片</span>
            </div>

            <div class="wc-foot">
              <span class="class-tag" :class="{ done: w.finished }">
                {{ w.class_name || '班级' }}
                <template v-if="w.finished">- 已完结</template>
                <template v-else>- {{ w.doneTotal || 0 }}/{{ w.studentTotal || 0 }} 已交</template>
              </span>
              <span class="wc-progress">
                <span class="wc-progress-in" :style="{ width: progressOf(w) + '%' }" :class="{ done: w.finished }" />
              </span>
            </div>
          </article>
        </div>
      </section>
    </template>
    <div v-else class="empty-hint card">暂未查询到相关作业，点击右上角「发布作业」开始</div>

    <el-dialog v-model="dialog" :title="editing ? '编辑作业' : '发布作业'" width="580px" @closed="onDialogClosed">
      <el-form label-position="top">
        <el-form-item label="作业标题" required>
          <el-input v-model="form.title" placeholder="例如：第一单元生字抄写" />
        </el-form-item>
        <div class="form-row">
          <el-form-item label="作业分类" style="flex: 1">
            <el-select v-model="form.kindId" clearable style="width: 100%">
              <el-option v-for="k in kinds" :key="k.id" :label="k.name" :value="k.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="作业科目" style="flex: 1">
            <el-select v-model="form.subject" clearable style="width: 100%">
              <el-option v-for="s in subjects" :key="s.id" :label="s.name" :value="s.name" />
            </el-select>
          </el-form-item>
        </div>
        <el-form-item label="指定班级" required>
          <el-select
            v-model="form.classIds"
            :multiple="!editing"
            :disabled="!!editing"
            placeholder="请选择班级"
            style="width: 100%"
          >
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <div v-if="!editing" class="hint-line">可同时布置给多个班级（会为每个班级各生成一份作业）</div>
          <div v-else class="hint-line">作业所属班级不可在此修改</div>
        </el-form-item>
        <div class="form-row">
          <el-form-item label="状态组" style="flex: 1" required>
            <el-select v-model="form.tagGroupId" style="width: 100%">
              <el-option v-for="g in formGroups" :key="g.id" :label="g.name" :value="g.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="作业日期" style="flex: 1">
            <el-date-picker v-model="form.workDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </div>
        <el-form-item label="作业内容">
          <el-input v-model="form.content" type="textarea" :rows="3" placeholder="作业要求、说明…" />
        </el-form-item>
        <el-form-item label="家长可见">
          <el-checkbox-group v-model="powerList">
            <el-checkbox value="work">作业</el-checkbox>
            <el-checkbox value="score">评分</el-checkbox>
            <el-checkbox value="comment">评语</el-checkbox>
            <el-checkbox value="image">图片</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="tagVisible" title="状态组管理" width="720px">
      <div class="row" style="margin-bottom: 10px">
        <el-input v-model="newTagGroup" placeholder="新状态组名称" style="width: 200px" />
        <el-button type="primary" size="small" @click="addTagGroup">新建状态组</el-button>
      </div>
      <el-collapse v-model="openGroups">
        <el-collapse-item v-for="g in tagGroups" :key="g.id" :name="g.id">
          <template #title>
            <div class="row-between w-full" style="padding-right: 10px">
              <span>{{ g.name }}</span>
              <el-button link type="danger" size="small" @click.stop="removeTagGroup(g)">删除</el-button>
            </div>
          </template>
          <div class="row" style="flex-wrap: wrap; gap: 8px">
            <el-tag v-for="t in g.tags" :key="t.id" :closable="true" @close="removeTag(t)"
              :type="t.is_finish ? 'success' : 'info'">{{ t.name }}</el-tag>
            <el-input v-model="tagInput[g.id]" size="small" placeholder="+ 新增状态" style="width: 130px"
              @keyup.enter="addTag(g)" />
          </div>
        </el-collapse-item>
      </el-collapse>
    </el-dialog>

    <el-dialog v-model="kindVisible" title="分类与科目" width="620px">
      <div class="row" style="gap: 20px; align-items: flex-start">
        <div style="flex: 1">
          <div class="card-title">作业分类</div>
          <div class="row" style="margin-bottom: 8px">
            <el-input v-model="newKind" size="small" placeholder="新分类" @keyup.enter="addKind" />
            <el-button size="small" @click="addKind">添加</el-button>
          </div>
          <div v-for="k in kinds" :key="k.id" class="row-between list-row">
            <span>{{ k.name }}</span>
            <el-button link type="danger" size="small" @click="removeKind(k)">删除</el-button>
          </div>
        </div>
        <div style="flex: 1">
          <div class="card-title">作业科目</div>
          <div class="row" style="margin-bottom: 8px">
            <el-input v-model="newSubject" size="small" placeholder="新科目" @keyup.enter="addSubject" />
            <el-button size="small" @click="addSubject">添加</el-button>
          </div>
          <div v-for="s in subjects" :key="s.id" class="row-between list-row">
            <span>{{ s.name }}</span>
            <el-button link type="danger" size="small" @click="removeSubject(s)">删除</el-button>
          </div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { workApi } from '@/api'
import { download } from '@/api/http'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const router = useRouter()
const route = useRoute()

const classId = ref(store.currentClassId)
const works = ref<any[]>([])
const kinds = ref<any[]>([])
const subjects = ref<any[]>([])
const tagGroups = ref<any[]>([])
const keyword = ref('')
const kindId = ref('')
const subjectFilter = ref('')
const collapsed = reactive<Record<string, boolean>>({})

const bulk = ref(false)
const selectedIds = ref<string[]>([])

const dialog = ref(false)
const editing = ref<any>(null)
const saving = ref(false)
const form = reactive<any>({ title: '', kindId: '', subject: '', tagGroupId: '', content: '', workDate: '', classIds: [] })
const formTagGroups = ref<any[]>([])
const powerList = ref<string[]>(['work', 'score', 'comment', 'image'])

const tagVisible = ref(false)
const kindVisible = ref(false)
const newTagGroup = ref('')
const tagInput = reactive<Record<string, string>>({})
const openGroups = ref<string[]>([])
const newKind = ref('')
const newSubject = ref('')

const formGroups = computed(() => (formTagGroups.value.length ? formTagGroups.value : tagGroups.value))

const subjectTabs = computed(() => {
  const set = new Set<string>()
  subjects.value.forEach((s: any) => s.name && set.add(s.name))
  works.value.forEach((w: any) => w.subject && set.add(w.subject))
  return [...set]
})

const filtered = computed(() =>
  works.value.filter(w => !subjectFilter.value || (w.subject || '') === subjectFilter.value)
)

const groups = computed(() => {
  const map = new Map<string, any[]>()
  for (const w of filtered.value) {
    const m = String(w.work_date || '').slice(0, 7) || '未设日期'
    if (!map.has(m)) map.set(m, [])
    map.get(m)!.push(w)
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([month, items]) => ({
      month,
      label: /^\d{4}-\d{2}$/.test(month) ? `${month.slice(0, 4)}年${Number(month.slice(5, 7))}月` : month,
      items
    }))
})

const allVisibleSelected = computed(() => filtered.value.length > 0 && filtered.value.every(w => selectedIds.value.includes(w.id)))

function progressOf(w: any) {
  if (w.finished) return 100
  return w.studentTotal ? Math.min(100, Math.round((w.doneTotal || 0) / w.studentTotal * 100)) : 0
}
function toggleMonth(m: string) { collapsed[m] = !collapsed[m] }

function enterBulk() { bulk.value = true }
function exitBulk() { bulk.value = false; selectedIds.value = [] }
function toggleSelect(wid: string) {
  const i = selectedIds.value.indexOf(wid)
  if (i >= 0) selectedIds.value.splice(i, 1)
  else selectedIds.value.push(wid)
}
function selectAllVisible() { selectedIds.value = filtered.value.map(w => w.id) }

function onCardClick(w: any) {
  if (bulk.value) toggleSelect(w.id)
  else openDetail(w)
}

async function load() {
  if (!classId.value) return
  works.value = await workApi.list(classId.value, keyword.value)
  if (kindId.value) {
    // 后端支持 kindId 过滤，这里再做一次兜底
    works.value = works.value.filter((w: any) => w.kind_id === kindId.value)
  }
  if (!bulk.value) selectedIds.value = []
}
async function loadMeta() {
  kinds.value = await workApi.kinds()
  subjects.value = await workApi.subjects()
  tagGroups.value = await workApi.tagGroups(classId.value)
}
async function onClassChange(id: string) {
  store.setClass(id); subjectFilter.value = ''; selectedIds.value = []
  await loadMeta(); await load()
}

function openCreate() {
  editing.value = null
  Object.assign(form, {
    title: '', kindId: '', subject: '', tagGroupId: tagGroups.value[0]?.id || '',
    content: '', workDate: new Date().toISOString().slice(0, 10),
    classIds: classId.value ? [classId.value] : []
  })
  formTagGroups.value = []
  powerList.value = ['work', 'score', 'comment', 'image']
  dialog.value = true
}
function openEdit(row: any) {
  editing.value = row
  Object.assign(form, {
    title: row.title, kindId: row.kind_id, subject: row.subject,
    tagGroupId: row.tag_group_id, content: row.content, workDate: row.work_date,
    classIds: [row.class_id]
  })
  formTagGroups.value = tagGroups.value.some((g: any) => g.id === row.tag_group_id) ? tagGroups.value : []
  powerList.value = Object.keys(row.power || {}).filter(k => row.power[k])
  dialog.value = true
}
async function onDialogClosed() {
  formTagGroups.value = []
}
async function save() {
  if (!form.title.trim()) return ElMessage.warning('作业标题不能为空')
  if (!form.classIds.length) return ElMessage.warning('未选择任何班级')
  if (!form.tagGroupId) return ElMessage.warning('状态组不能为空')
  const power = {
    work: powerList.value.includes('work'), score: powerList.value.includes('score'),
    comment: powerList.value.includes('comment'), image: powerList.value.includes('image')
  }
  const payload: any = {
    title: form.title, kindId: form.kindId, subject: form.subject, tagGroupId: form.tagGroupId,
    content: form.content, workDate: form.workDate, power, images: []
  }
  saving.value = true
  try {
    if (editing.value) {
      payload.classId = form.classIds[0]
      await workApi.update(editing.value.id, payload)
    } else {
      payload.classIds = [...form.classIds]
      await workApi.create(payload)
    }
    dialog.value = false
    ElMessage.success('保存成功')
    await load()
  } finally {
    saving.value = false
  }
}
function openDetail(row: any) { router.push('/works/' + row.id) }
async function onCardCmd(cmd: string, w: any) {
  if (cmd === 'edit') openEdit(w)
  else if (cmd === 'export') exportCsv(w)
  else if (cmd === 'delete') remove(w)
}
async function remove(row: any) {
  await ElMessageBox.confirm(`确认删除作业「${row.title}」？删除后不可恢复。`, '删除作业', { type: 'warning' })
  await workApi.remove(row.id)
  await load()
}
async function removeSelected() {
  if (!selectedIds.value.length) return
  await ElMessageBox.confirm(`确认删除选中的 ${selectedIds.value.length} 份作业？删除后不可恢复。`, '批量删除', { type: 'warning' })
  await workApi.removeBatch([...selectedIds.value])
  ElMessage.success('删除成功')
  exitBulk()
  await load()
}
function exportCsv(row: any) { download(`/api/works/${row.id}/export`, row.title + '.csv') }

async function addTagGroup() {
  if (!newTagGroup.value.trim()) return
  await workApi.addTagGroup({ name: newTagGroup.value.trim(), classId: classId.value })
  newTagGroup.value = ''
  await loadMeta()
}
async function removeTagGroup(g: any) {
  await ElMessageBox.confirm(`确认删除状态组「${g.name}」？`, '删除状态组', { type: 'warning' })
  await workApi.removeTagGroup(g.id)
  await loadMeta()
}
async function addTag(g: any) {
  const name = (tagInput[g.id] || '').trim()
  if (!name) return
  await workApi.addTag(g.id, { name })
  tagInput[g.id] = ''
  await loadMeta()
}
async function removeTag(t: any) {
  await workApi.removeTag(t.id)
  await loadMeta()
}
async function addKind() {
  if (!newKind.value.trim()) return
  await workApi.addKind({ name: newKind.value.trim() })
  newKind.value = ''
  await loadMeta()
}
async function removeKind(k: any) {
  await workApi.removeKind(k.id)
  await loadMeta()
}
async function addSubject() {
  if (!newSubject.value.trim()) return
  await workApi.addSubject({ name: newSubject.value.trim() })
  newSubject.value = ''
  await loadMeta()
}
async function removeSubject(s: any) {
  await workApi.removeSubject(s.id)
  await loadMeta()
}

onMounted(async () => {
  if (!classId.value && store.classes.length) classId.value = store.classes[0].id
  await loadMeta()
  await load()
  if (route.query.new === '1') openCreate()
  if (route.query.tags === '1') tagVisible.value = true
})
</script>

<style scoped>
.works-page { display: flex; flex-direction: column; gap: 14px; }
.toolbar-card { display: flex; flex-direction: column; gap: 10px; }
.subj-tabs { display: flex; flex-wrap: wrap; gap: 6px; padding-top: 2px; }
.subj-tab {
  border: 1px solid transparent; background: transparent; color: var(--app-muted);
  padding: 4px 12px; border-radius: 999px; font-size: 13px; cursor: pointer;
}
.subj-tab:hover { color: var(--app-text); background: var(--app-bg); }
.subj-tab.on { color: var(--app-primary); background: var(--app-primary-soft); border-color: var(--app-primary); font-weight: 600; }
.bulk-bar { background: var(--app-bg); border-radius: 8px; padding: 8px 10px; }
.month-group { display: flex; flex-direction: column; gap: 10px; }
.month-head {
  display: flex; align-items: center; gap: 8px; border: none; background: transparent;
  color: var(--app-text); font-size: 14px; font-weight: 600; padding: 2px 2px; cursor: pointer; text-align: left;
}
.month-arrow { display: inline-block; transition: transform 0.15s ease; color: var(--app-muted); }
.month-arrow.open { transform: rotate(90deg); }
.work-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
.work-card {
  background: var(--app-card); border: 1px solid var(--app-border); border-radius: var(--app-radius);
  padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.work-card:hover { border-color: var(--app-primary); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.05); }
.work-card.selected { border-color: var(--app-primary); background: var(--app-primary-soft); }
.wc-head { display: flex; align-items: center; gap: 8px; }
.wc-title { font-weight: 650; font-size: 15px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wc-title:hover { color: var(--app-primary); }
.wc-date { font-size: 12px; color: var(--app-muted); flex-shrink: 0; }
.wc-more {
  border: none; background: transparent; color: var(--app-muted); cursor: pointer; font-size: 18px;
  line-height: 1; padding: 2px 4px; border-radius: 6px;
}
.wc-more:hover { background: var(--app-bg); color: var(--app-text); }
.wc-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--app-muted); }
.wc-content {
  font-size: 13px; line-height: 1.55; color: var(--app-text);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  min-height: 20px;
}
.wc-content.empty { color: var(--app-muted); }
.wc-power { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; font-size: 12px; }
.pchip { padding: 1px 8px; border-radius: 999px; background: var(--app-primary-soft); color: var(--app-primary); border: 1px solid transparent; }
.pchip.off { background: transparent; color: var(--app-muted); border-color: var(--app-border); text-decoration: line-through; opacity: 0.75; }
.wc-foot { display: flex; align-items: center; gap: 10px; padding-top: 2px; }
.class-tag {
  font-size: 12px; padding: 3px 10px; border-radius: 6px; background: var(--app-bg);
  color: var(--app-text); border: 1px solid var(--app-border); white-space: nowrap;
}
.class-tag.done { color: var(--app-primary); border-color: var(--app-primary); background: var(--app-primary-soft); }
.wc-progress { flex: 1; height: 4px; border-radius: 999px; background: var(--app-bg); overflow: hidden; min-width: 40px; }
.wc-progress-in { display: block; height: 100%; background: var(--app-primary); border-radius: 999px; transition: width 0.2s ease; }
.wc-progress-in.done { background: var(--app-primary); }
.form-row { display: flex; gap: 12px; }
.hint-line { font-size: 12px; color: var(--app-muted); margin-top: 4px; line-height: 1.4; }
.list-row { padding: 6px 0; border-bottom: 1px dashed var(--app-border); }
</style>
