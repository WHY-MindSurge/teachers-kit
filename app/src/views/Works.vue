<template>
  <div class="page">
    <div class="card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row">
          <el-select v-model="classId" style="width: 170px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <el-input v-model="keyword" placeholder="搜索作业标题" clearable style="width: 200px" @input="load" />
          <el-select v-model="kindId" placeholder="作业分类" clearable style="width: 150px" @change="load">
            <el-option v-for="k in kinds" :key="k.id" :label="k.name" :value="k.id" />
          </el-select>
        </div>
        <div class="row">
          <el-button :icon="'PriceTag'" @click="tagVisible = true">状态组</el-button>
          <el-button :icon="'Files'" @click="kindVisible = true">分类科目</el-button>
          <el-button type="primary" :icon="'Plus'" @click="openCreate">发布作业</el-button>
        </div>
      </div>

      <div v-if="selected.length" class="row mt12 bulk">
        <span class="muted">已选 {{ selected.length }} 份作业</span>
        <el-button size="small" type="danger" @click="removeSelected">批量删除</el-button>
      </div>

      <el-table v-if="works.length" :data="works" class="mt12" @selection-change="(v: any[]) => selected = v">
        <el-table-column type="selection" width="46" />
        <el-table-column label="作业" min-width="220">
          <template #default="{ row }">
            <div class="w-title pointer" @click="openDetail(row)">{{ row.title }}</div>
            <div class="muted tiny">{{ row.work_date }} · {{ row.subject || '未设置科目' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态进度" min-width="220">
          <template #default="{ row }">
            <div class="progress-row">
              <el-progress :percentage="finishRate(row)" :stroke-width="10" :show-text="false" style="flex: 1" />
              <span class="muted tiny">{{ finishRate(row) }}%</span>
            </div>
            <div class="muted tiny">已登记 {{ row.stats?.length || 0 }} 类状态 / {{ row.studentTotal }} 人</div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">批改</el-button>
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="primary" @click="exportCsv(row)">导出</el-button>
            <el-button link type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="empty-hint">还没有作业，点击右上角「发布作业」开始</div>
    </div>

    <el-dialog v-model="dialog" :title="editing ? '编辑作业' : '发布作业'" width="560px">
      <el-form label-position="top">
        <el-form-item label="作业标题" required><el-input v-model="form.title" placeholder="例如：第一单元生字抄写" /></el-form-item>
        <div class="row" style="gap: 12px">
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
        <div class="row" style="gap: 12px">
          <el-form-item label="状态组" style="flex: 1" required>
            <el-select v-model="form.tagGroupId" style="width: 100%">
              <el-option v-for="g in tagGroups" :key="g.id" :label="g.name" :value="g.id" />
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
        <el-button type="primary" @click="save">保存</el-button>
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
import { onMounted, reactive, ref } from 'vue'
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
const selected = ref<any[]>([])

const dialog = ref(false)
const editing = ref<any>(null)
const form = reactive<any>({ title: '', kindId: '', subject: '', tagGroupId: '', content: '', workDate: '', power: {} })
const powerList = ref<string[]>(['work', 'score', 'comment', 'image'])

const tagVisible = ref(false)
const kindVisible = ref(false)
const newTagGroup = ref('')
const tagInput = reactive<Record<string, string>>({})
const openGroups = ref<string[]>([])
const newKind = ref('')
const newSubject = ref('')

function finishRate(w: any) {
  const done = (w.stats || []).reduce((s: number, x: any) => s + x.n, 0)
  return w.studentTotal ? Math.min(100, Math.round(done / w.studentTotal * 100)) : 0
}

async function load() {
  if (!classId.value) return
  works.value = await workApi.list(classId.value, keyword.value)
}
async function loadMeta() {
  kinds.value = await workApi.kinds()
  subjects.value = await workApi.subjects()
  tagGroups.value = await workApi.tagGroups(classId.value)
}
async function onClassChange(id: string) {
  store.setClass(id); await loadMeta(); await load()
}

function openCreate() {
  editing.value = null
  Object.assign(form, { title: '', kindId: '', subject: '', tagGroupId: tagGroups.value[0]?.id || '', content: '', workDate: new Date().toISOString().slice(0, 10) })
  powerList.value = ['work', 'score', 'comment', 'image']
  dialog.value = true
}
function openEdit(row: any) {
  editing.value = row
  Object.assign(form, {
    title: row.title, kindId: row.kind_id, subject: row.subject,
    tagGroupId: row.tag_group_id, content: row.content, workDate: row.work_date
  })
  powerList.value = Object.keys(row.power || {}).filter(k => row.power[k])
  dialog.value = true
}
async function save() {
  if (!form.title.trim()) return ElMessage.warning('作业标题不能为空')
  if (!form.tagGroupId) return ElMessage.warning('状态组不能为空')
  const power = {
    work: powerList.value.includes('work'), score: powerList.value.includes('score'),
    comment: powerList.value.includes('comment'), image: powerList.value.includes('image')
  }
  const payload = { ...form, classId: classId.value, power, images: [] }
  if (editing.value) await workApi.update(editing.value.id, payload)
  else await workApi.create(payload)
  dialog.value = false
  ElMessage.success('保存成功')
  await load()
}
function openDetail(row: any) { router.push('/works/' + row.id) }
async function remove(row: any) {
  await ElMessageBox.confirm(`确认删除作业「${row.title}」？`, '删除作业', { type: 'warning' })
  await workApi.remove(row.id)
  await load()
}
async function removeSelected() {
  await ElMessageBox.confirm(`确认删除选中的 ${selected.value.length} 份作业？`, '批量删除', { type: 'warning' })
  await workApi.removeBatch(selected.value.map(w => w.id))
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
.bulk { background: var(--app-bg); border-radius: 8px; padding: 8px 10px; }
.tiny { font-size: 12px; }
.w-title { font-weight: 650; }
.w-title:hover { color: var(--app-primary); }
.progress-row { display: flex; align-items: center; gap: 8px; }
.list-row { padding: 6px 0; border-bottom: 1px dashed var(--app-border); }
</style>
