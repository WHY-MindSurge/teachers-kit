<template>
  <div class="page">
    <div class="card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row">
          <el-select v-model="classId" placeholder="选择班级" style="width: 170px" @change="onClassChange">
            <el-option v-for="c in store.classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
          <el-input v-model="keyword" placeholder="搜索姓名/学号" clearable style="width: 200px" @input="load" />
          <el-select v-model="groupId" placeholder="全部分组" clearable style="width: 140px" @change="load">
            <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
        </div>
        <div class="row">
          <el-button :icon="'Upload'" @click="importVisible = true">导入学生</el-button>
          <el-button :icon="'Postcard'" @click="openQr" :disabled="!students.length">学生码</el-button>
          <el-button type="primary" :icon="'Plus'" @click="openCreate">添加学生</el-button>
        </div>
      </div>

      <div v-if="selection.length" class="row mt12 bulk">
        <span class="muted">已选 {{ selection.length }} 人</span>
        <el-select v-model="bulkGroup" placeholder="批量分组" size="small" style="width: 140px">
          <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
        </el-select>
        <el-button size="small" @click="assignGroup">设为该组</el-button>
        <el-button size="small" type="danger" @click="removeSelected">批量删除</el-button>
      </div>

      <el-table v-if="students.length" :data="students" class="mt12" @selection-change="(v: any[]) => selection = v">
        <el-table-column type="selection" width="46" />
        <el-table-column prop="code" label="学号" width="110" />
        <el-table-column prop="name" label="姓名" min-width="120" />
        <el-table-column label="分组" width="140">
          <template #default="{ row }">{{ groupName(row.group_id) }}</template>
        </el-table-column>
        <el-table-column label="家长" width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="row.parent_bound ? 'success' : 'info'">{{ row.parent_bound ? '已绑定' : '未绑定' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="primary" @click="showIntegral(row)">积分</el-button>
            <el-button link type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="empty-hint">当前未选择任何学生</div>
    </div>

    <el-dialog v-model="dialog" :title="editing ? '编辑学生' : '添加学生'" width="420px">
      <el-form label-position="top">
        <el-form-item label="姓名" required><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="学号" required><el-input v-model="form.code" /></el-form-item>
        <el-form-item label="分组">
          <el-select v-model="form.groupId" clearable placeholder="选择分组" style="width: 100%">
            <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" @click="save">确认</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="importVisible" title="导入学生名单" width="520px">
      <div class="muted tiny" style="margin-bottom: 8px">
        每行一个学生，支持「学号 姓名」或「姓名 学号」，也支持只写姓名（自动按行号生成学号）。
      </div>
      <el-input v-model="importText" type="textarea" :rows="10" placeholder="01 张三&#10;02 李四&#10;王五" />
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" @click="doImport">导入</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="qrVisible" title="学生码" width="560px">
      <div class="qr-grid">
        <div v-for="s in students" :key="s.id" class="qr-card">
          <div class="qr-name">{{ s.name }}</div>
          <div class="muted tiny">学号 {{ s.code }}</div>
          <div class="qr-code">{{ s.code || s.id.slice(-4) }}</div>
        </div>
      </div>
      <template #footer><el-button @click="qrVisible = false">关闭</el-button></template>
    </el-dialog>

    <el-drawer v-model="integralVisible" :title="integralTitle" size="420px">
      <div v-if="!integralList.length" class="empty-hint">暂无积分记录</div>
      <el-timeline>
        <el-timeline-item v-for="r in integralList" :key="r.id" :timestamp="r.created_at" placement="top">
          <span :class="r.delta > 0 ? 'plus' : 'minus'">{{ r.delta > 0 ? '+' : '' }}{{ r.delta }}</span>
          <span style="margin-left: 8px">{{ r.reason }}</span>
        </el-timeline-item>
      </el-timeline>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { classApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const route = useRoute()
const classId = ref(store.currentClassId)
const students = ref<any[]>([])
const groups = ref<any[]>([])
const keyword = ref('')
const groupId = ref('')
const selection = ref<any[]>([])
const bulkGroup = ref('')
const dialog = ref(false)
const editing = ref<any>(null)
const form = reactive({ name: '', code: '', groupId: '' })
const importVisible = ref(false)
const importText = ref('')
const qrVisible = ref(false)
const integralVisible = ref(false)
const integralList = ref<any[]>([])
const integralTitle = ref('')

const groupName = (gid: string) => groups.value.find(g => g.id === gid)?.name || '未分组'

async function load() {
  if (!classId.value) return
  const res = await studentApi.list(classId.value, keyword.value, groupId.value)
  students.value = res.list
}

async function onClassChange(id: string) {
  store.setClass(id)
  await loadGroups()
  await load()
}

async function loadGroups() {
  if (!classId.value) return
  groups.value = await classApi.groups(classId.value)
}

function openCreate() {
  editing.value = null
  form.name = ''; form.code = ''; form.groupId = ''
  dialog.value = true
}
function openEdit(row: any) {
  editing.value = row
  form.name = row.name; form.code = row.code || ''; form.groupId = row.group_id || ''
  dialog.value = true
}
async function save() {
  if (!form.name.trim()) return ElMessage.warning('请输入姓名')
  if (!form.code.trim()) return ElMessage.warning('请输入学号')
  try {
    if (editing.value) await studentApi.update(editing.value.id, form)
    else await studentApi.create({ classId: classId.value, ...form })
    dialog.value = false
    ElMessage.success('保存成功')
    await load()
  } catch (e) { }
}
async function remove(row: any) {
  await ElMessageBox.confirm(`确认删除学生「${row.name}」？`, '删除学生', { type: 'warning' })
  await studentApi.remove(row.id)
  ElMessage.success('删除成功')
  await load()
}
async function removeSelected() {
  await ElMessageBox.confirm(`确认删除选中的 ${selection.value.length} 名学生？`, '批量删除', { type: 'warning' })
  await studentApi.removeBatch(selection.value.map(s => s.id))
  await load()
}
async function assignGroup() {
  if (!bulkGroup.value) return ElMessage.warning('请选择分组')
  await studentApi.assignGroup(selection.value.map(s => s.id), bulkGroup.value)
  ElMessage.success('已分组')
  await load()
}
async function doImport() {
  const lines = importText.value.split('\n').map(l => l.trim()).filter(Boolean)
  if (!lines.length) return ElMessage.warning('导入的学生名单不能为空')
  const items = lines.map((line, i) => {
    const parts = line.split(/[\s,，\t]+/).filter(Boolean)
    if (parts.length === 1) return { name: parts[0], code: String(i + 1).padStart(2, '0') }
    const [a, b] = parts
    const isCode = (x: string) => /^\d+$/.test(x)
    return isCode(a) ? { code: a, name: b } : { name: a, code: b }
  })
  const res = await studentApi.batch(classId.value, items)
  ElMessage.success(`导入完成：新增 ${res.added} 人，跳过 ${res.skipped} 人`)
  importVisible.value = false
  importText.value = ''
  await load()
}
function openQr() { qrVisible.value = true }

async function showIntegral(row: any) {
  const data = await studentApi.integral(row.id)
  integralList.value = data.list
  integralTitle.value = `${row.name} 的积分记录（合计 ${data.total}）`
  integralVisible.value = true
}

onMounted(async () => {
  if (route.query.highlight) keyword.value = ''
  if (!classId.value && store.classes.length) classId.value = store.classes[0].id
  await loadGroups()
  await load()
  if (route.query.new === '1') openCreate()
  if (route.query.import === '1') importVisible.value = true
  if (route.query.qr === '1') qrVisible.value = true
})
</script>

<style scoped>
.bulk { background: var(--app-bg); border-radius: 8px; padding: 8px 10px; }
.tiny { font-size: 12px; }
.qr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
.qr-card { border: 1px solid var(--app-border); border-radius: 10px; padding: 10px; text-align: center; }
.qr-name { font-weight: 700; margin-bottom: 2px; }
.qr-code {
  margin-top: 8px; font-size: 20px; letter-spacing: 2px; font-weight: 700;
  background: var(--app-bg); border-radius: 6px; padding: 8px 0;
}
.plus { color: #67c23a; font-weight: 700; }
.minus { color: #f56c6c; font-weight: 700; }
</style>
