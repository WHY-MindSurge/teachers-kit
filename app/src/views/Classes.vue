<template>
  <div class="page">
    <div class="card">
      <div class="row-between" style="flex-wrap: wrap; gap: 10px">
        <div class="row">
          <el-input v-model="keyword" placeholder="班级名称" clearable style="width: 200px" @keyup.enter="load" />
          <el-select v-model="sort" style="width: 120px">
            <el-option label="升序" value="asc" />
            <el-option label="降序" value="desc" />
          </el-select>
          <el-button type="primary" :icon="'Search'" @click="load">搜索</el-button>
        </div>
        <div class="row">
          <el-button @click="joinVisible = true">加入班级</el-button>
          <el-button @click="importVisible = true">导入学生</el-button>
          <el-button type="primary" :icon="'Plus'" @click="openCreate">创建班级</el-button>
        </div>
      </div>
    </div>

    <div v-if="!list.length" class="card mt16 empty-hint">还没有班级，先创建一个吧</div>

    <div class="cls-grid mt16">
      <div v-for="c in sorted" :key="c.id" class="card cls-card">
        <div class="row-between">
          <div class="cls-name">{{ c.name }}</div>
          <el-tag size="small" :type="c.mine ? 'primary' : c.admin ? 'warning' : 'info'" effect="plain">{{ c.mine ? '我创建的' : c.admin ? '管理员' : '协作老师' }}</el-tag>
        </div>
        <div class="muted tiny">创建于：{{ c.created_at }}</div>
        <div class="divider"></div>
        <div class="row counts">
          <div><b>{{ c.studentCount }}</b><span class="muted tiny"> 名学生</span></div>
          <div><b>{{ c.parentBound }}</b><span class="muted tiny"> 人已绑定家长</span></div>
          <div><b>{{ c.workCount }}</b><span class="muted tiny"> 份作业</span></div>
        </div>
        <div class="row actions" style="flex-wrap: wrap">
          <el-button v-if="c.mine || c.admin" size="small" @click="showInvite(c, 'teacher')">邀请老师</el-button>
          <el-button v-if="c.mine || c.admin" size="small" @click="showInvite(c, 'parent')">邀请家长</el-button>
          <el-button size="small" type="primary" @click="$router.push('/classes/' + c.id)">查看详情</el-button>
          <el-button v-if="c.mine || c.admin" size="small" @click="openEdit(c)">编辑</el-button>
          <el-button v-if="c.mine || c.admin" size="small" type="danger" @click="removeClass(c)">删除</el-button>
        </div>
      </div>
    </div>

    <el-dialog v-model="createVisible" :title="editing ? '编辑班级' : '创建班级'" width="460px">
      <el-form label-width="80px">
        <el-form-item label="班级名称"><el-input v-model="form.name" placeholder="如：三年级二班" /></el-form-item>
        <el-form-item label="年级"><el-input v-model="form.grade" placeholder="三年级" /></el-form-item>
        <el-form-item label="科目"><el-input v-model="form.subject" placeholder="语文" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" @click="save">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="joinVisible" title="加入班级" width="420px">
      <p class="muted">输入班主任发给你的邀请码</p>
      <el-input v-model="joinCode" placeholder="6 位邀请码" />
      <template #footer>
        <el-button @click="joinVisible = false">取消</el-button>
        <el-button type="primary" @click="join">加入</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="importVisible" title="导入学生（先选班级）" width="520px">
      <el-select v-model="importClassId" placeholder="选择班级" style="width: 100%; margin-bottom: 10px">
        <el-option v-for="c in list" :key="c.id" :label="c.name" :value="c.id" />
      </el-select>
      <el-input v-model="importText" type="textarea" :rows="8" placeholder="每行一个学生：学号 姓名，或只写姓名&#10;01 张三&#10;02 李四" />
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" @click="doImport">导入</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="inviteVisible" :title="inviteType === 'parent' ? '邀请家长' : '邀请老师'" width="440px">
      <div class="invite-box">
        <div class="muted tiny">班级</div>
        <div class="invite-class">{{ inviteClass?.name }}</div>
        <div class="muted tiny">{{ inviteType === 'parent' ? '家长邀请码' : '老师邀请码' }}</div>
        <div class="invite-code">{{ inviteType === 'parent' ? invite?.parentCode : invite?.code }}</div>
        <div class="muted tiny">{{ inviteType === 'parent' ? '家长在登录页「家长激活」输入该码 + 学生码 + 手机号 + 自设密码即可激活' : '其他老师输入该码加入本班共同管理' }}</div>
        <div v-if="inviteType === 'parent'" class="muted tiny" style="margin-top: 6px; color: #d03050">⚠ 邀请码一次性：任一位家长激活后自动失效，下一位家长请点「重置邀请码」生成新码</div>
      </div>
      <template #footer>
        <el-button @click="resetInvite">重置邀请码</el-button>
        <el-button type="primary" @click="copyCode">复制</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { classApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const route = useRoute()
const list = ref<any[]>([])
const keyword = ref('')
const sort = ref('asc')
const createVisible = ref(false)
const joinVisible = ref(false)
const importVisible = ref(false)
const inviteVisible = ref(false)
const editing = ref<any>(null)
const form = reactive({ name: '', grade: '', subject: '' })
const joinCode = ref('')
const importClassId = ref('')
const importText = ref('')
const invite = ref<any>(null)
const inviteClass = ref<any>(null)
const inviteType = ref<'teacher' | 'parent'>('teacher')

const sorted = computed(() => {
  const arr = [...list.value]
  arr.sort((a, b) => (sort.value === 'asc' ? a.name.localeCompare(b.name, 'zh') : b.name.localeCompare(a.name, 'zh')))
  return arr
})

async function load() {
  list.value = await classApi.list(keyword.value)
  store.setClasses(list.value)
}
function openCreate() { editing.value = null; form.name = ''; form.grade = ''; form.subject = ''; createVisible.value = true }
function openEdit(c: any) {
  editing.value = c
  form.name = c.name || ''; form.grade = c.grade || ''; form.subject = c.subject || ''
  createVisible.value = true
}
async function removeClass(c: any) {
  await ElMessageBox.confirm(`确认删除班级「${c.name}」？班级内学生、作业等数据会一并删除。`, '删除班级', { type: 'warning' })
  await classApi.remove(c.id)
  ElMessage.success('已删除')
  await load()
}
async function save() {
  if (!form.name.trim()) return ElMessage.warning('请输入班级名称')
  if (editing.value) await classApi.update(editing.value.id, { ...form })
  else await classApi.create({ ...form })
  createVisible.value = false
  ElMessage.success('已保存')
  await load()
}
async function showInvite(c: any, type: 'teacher' | 'parent') {
  inviteClass.value = c; inviteType.value = type
  invite.value = await classApi.invite(c.id)
  inviteVisible.value = true
}
async function resetInvite() {
  invite.value = await classApi.resetInvite(inviteClass.value.id, inviteType.value)
  ElMessage.success('邀请码已重置')
}
async function copyCode() {
  const code = inviteType.value === 'parent' ? invite.value?.parentCode : invite.value?.code
  try { await navigator.clipboard.writeText(code); ElMessage.success('已复制邀请码') }
  catch { ElMessage.info('邀请码：' + code) }
}
async function join() {
  await classApi.join(joinCode.value.trim().toUpperCase())
  joinVisible.value = false
  ElMessage.success('已加入班级')
  await load()
}
async function doImport() {
  if (!importClassId.value) return ElMessage.warning('请选择班级')
  const rows = importText.value.split('\n').map(l => l.trim()).filter(Boolean).map(line => {
    const m = line.match(/^(\S+)[\s,，\t]+(\S+)$/)
    return m ? { code: m[1], name: m[2] } : { name: line }
  })
  if (!rows.length) return ElMessage.warning('请输入学生名单')
  const res = await studentApi.batch(importClassId.value, rows)
  importVisible.value = false
  importText.value = ''
  ElMessage.success(`已导入 ${res.inserted} 名学生`)
  await load()
}

onMounted(async () => {
  await load()
  if (route.query.new === '1') openCreate()
})
</script>

<style scoped>
.cls-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; }
.cls-name { font-size: 17px; font-weight: 700; }
.tiny { font-size: 12px; }
.divider { height: 1px; background: var(--app-border); margin: 12px 0; }
.counts { gap: 22px; }
.counts b { font-size: 18px; }
.actions { margin-top: 14px; gap: 6px; }
.invite-box { text-align: center; padding: 6px 0 2px; }
.invite-class { font-size: 16px; font-weight: 700; margin: 4px 0 14px; }
.invite-code { font-size: 34px; font-weight: 800; letter-spacing: 8px; color: var(--app-primary); margin: 6px 0 10px; }
</style>
