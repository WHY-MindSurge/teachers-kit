<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2>管理后台</h2>
        <p>管理所有已连接设备上的班级与成员信息，编辑不会在班级内留下修改痕迹；也可以直接给家长发站内消息。</p>
      </div>
      <div class="row">
        <el-button @click="loadAll" :icon="'Refresh'">刷新</el-button>
        <el-button type="primary" :icon="'Bell'" @click="openSend('')">通知家长</el-button>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat-card" v-for="s in statCards" :key="s.label">
        <div class="s-num num">{{ s.value }}</div>
        <div class="s-label">{{ s.label }}</div>
      </div>
    </div>

    <div class="card mt16">
      <div class="row-between" style="margin-bottom: 10px">
        <div class="card-title" style="margin: 0">全部班级</div>
        <span class="muted tiny">共 {{ classes.length }} 个 · 点击「进入管理」可按老师权限编辑班级内学生、作业、行为等</span>
      </div>
      <el-table :data="classes" size="default" empty-text="暂无班级">
        <el-table-column label="班级" min-width="170">
          <template #default="{ row }">
            <div class="cell-strong">{{ row.name }}</div>
            <div class="muted tiny">{{ row.grade || '-' }} · {{ row.subject || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="班主任 / 创建者" min-width="170">
          <template #default="{ row }">
            <div>{{ row.ownerName || '-' }}</div>
            <div class="muted tiny">{{ row.ownerAccount || '' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="规模" min-width="190">
          <template #default="{ row }">
            <span class="muted tiny">
              {{ row.studentCount }} 名学生 · {{ row.parentBound }} 人已绑家长<br />
              {{ row.workCount }} 份作业 · {{ row.teacherCount }} 位老师
            </span>
          </template>
        </el-table-column>
        <el-table-column label="邀请码" width="150">
          <template #default="{ row }">
            <div class="code-mini">老师 {{ row.invite_code || '-' }}</div>
            <div class="code-mini">家长 {{ row.invite_parent_code || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="enterClass(row)">进入管理</el-button>
            <el-button link @click="openEditClass(row)">编辑</el-button>
            <el-button link @click="openSend(row.id)">发消息</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="two-col mt16">
      <div class="card">
        <div class="card-title">成员</div>
        <el-table :data="users" size="default" max-height="420">
          <el-table-column label="成员" min-width="150">
            <template #default="{ row }">
              <div class="cell-strong">{{ row.name || '-' }}</div>
              <div class="muted tiny">{{ row.account }}</div>
            </template>
          </el-table-column>
          <el-table-column label="身份" width="84">
            <template #default="{ row }">
              <span class="role-tag" :class="row.role">{{ roleName(row.role) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="关联班级 / 孩子" min-width="150">
            <template #default="{ row }">
              <span class="muted tiny">
                <template v-if="row.role === 'parent'">绑定 {{ row.children }} 个孩子</template>
                <template v-else>创建 {{ row.ownedClasses }} 班 · 协作 {{ row.joinedClasses }} 班</template>
              </span>
            </template>
          </el-table-column>
          <el-table-column label="最近登录" width="150">
            <template #default="{ row }"><span class="muted tiny">{{ row.last_login || '-' }}</span></template>
          </el-table-column>
        </el-table>
      </div>

      <div class="card">
        <div class="card-title">连接设备</div>
        <div class="device-line">
          <span class="muted">本机设备</span>
          <code>{{ devices.device || '-' }}</code>
        </div>
        <div class="muted tiny" style="margin: 4px 0 12px">发现端口 {{ devices.discoveryPort }} · 同一同步码下的设备会自动出现在这里</div>
        <div v-if="!devices.peers?.length" class="empty-hint" style="padding: 14px 0">暂未发现其他设备</div>
        <div v-for="p in devices.peers" :key="p.deviceId" class="peer-line">
          <span class="dot" :class="{ on: p.online }"></span>
          <span class="mono">{{ p.deviceId }}</span>
          <span class="muted tiny">{{ p.ip }}:{{ p.port }}</span>
          <span class="muted tiny" style="margin-left: auto">{{ p.online ? '在线' : '离线' }} · v{{ p.rev }}</span>
        </div>
        <div class="divider"></div>
        <div class="card-title" style="font-size: 13px">登录会话</div>
        <div v-if="!devices.sessions?.length" class="empty-hint" style="padding: 8px 0">暂无会话</div>
        <div v-for="s in devices.sessions" :key="s.user_id" class="peer-line">
          <span class="cell-strong">{{ s.name || s.account }}</span>
          <span class="muted tiny">{{ roleName(s.role) }}</span>
          <span class="muted tiny" style="margin-left: auto">{{ s.sessions }} 个会话</span>
        </div>
      </div>
    </div>

    <div class="card mt16">
      <div class="row-between" style="margin-bottom: 10px">
        <div class="card-title" style="margin: 0">已发家长消息</div>
        <span class="muted tiny">共 {{ messages.length }} 条</span>
      </div>
      <el-table :data="messages" size="default" empty-text="还没有发送过消息">
        <el-table-column prop="title" label="标题" min-width="140" />
        <el-table-column label="接收" min-width="140">
          <template #default="{ row }">
            <span>{{ row.class_name }} · {{ row.student_name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="content" label="内容" min-width="260" show-overflow-tooltip />
        <el-table-column label="发送" width="150">
          <template #default="{ row }">
            <span class="muted tiny">{{ row.sender_name || '-' }}<br />{{ row.created_at }}</span>
          </template>
        </el-table-column>
        <el-table-column label="已读" width="120">
          <template #default="{ row }">
            <span class="tiny" :class="row.read_at ? 'read-yes' : 'muted'">{{ row.read_at ? '已读' : '未读' }}</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="editVisible" title="编辑班级" width="420px">
      <el-form label-width="72px">
        <el-form-item label="班级名称"><el-input v-model="editForm.name" /></el-form-item>
        <el-form-item label="年级"><el-input v-model="editForm.grade" /></el-form-item>
        <el-form-item label="科目"><el-input v-model="editForm.subject" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" @click="saveEditClass">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="send.visible" title="通知家长" width="560px">
      <el-form label-width="84px">
        <el-form-item label="发送范围">
          <el-radio-group v-model="send.allClasses" @change="onScopeChange">
            <el-radio :value="false">指定班级</el-radio>
            <el-radio :value="true">全部班级</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="!send.allClasses" label="班级">
          <el-select v-model="send.classId" style="width: 100%" placeholder="选择班级" @change="loadSendStudents">
            <el-option v-for="c in classes" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="!send.allClasses" label="学生">
          <el-select v-model="send.studentIds" multiple collapse-tags placeholder="不选则发给全班家长" style="width: 100%">
            <el-option v-for="s in send.students" :key="s.id" :label="s.name + (s.code ? '（' + s.code + '）' : '')" :value="s.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="send.title" maxlength="60" placeholder="如：明天下午召开家长会" />
        </el-form-item>
        <el-form-item label="内容">
          <el-input v-model="send.content" type="textarea" :rows="5" maxlength="1500" show-word-limit placeholder="填写要通知家长的具体内容" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="send.visible = false">取消</el-button>
        <el-button type="primary" :loading="send.busy" @click="doSend">发送</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { adminApi, classApi, messageApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const store = useUserStore()
const overview = ref<any>({})
const classes = ref<any[]>([])
const users = ref<any[]>([])
const devices = ref<any>({ peers: [], sessions: [] })
const messages = ref<any[]>([])

const editVisible = ref(false)
const editForm = reactive({ id: '', name: '', grade: '', subject: '' })

const send = reactive({
  visible: false, busy: false, allClasses: false, classId: '',
  title: '', content: '', studentIds: [] as string[], students: [] as any[]
})

const statCards = computed(() => [
  { label: '用户总数', value: overview.value.users ?? '-' },
  { label: '教师', value: overview.value.teachers ?? '-' },
  { label: '家长', value: overview.value.parents ?? '-' },
  { label: '班级', value: overview.value.classes ?? '-' },
  { label: '学生', value: overview.value.students ?? '-' },
  { label: '作业', value: overview.value.works ?? '-' },
  { label: '家长消息', value: overview.value.messages ?? '-' },
  { label: '在线设备', value: overview.value.peersOnline ?? '-' }
])

const roleName = (r?: string) => (r === 'admin' ? '管理员' : r === 'parent' ? '家长' : '教师')

async function loadAll() {
  try {
    const [ov, cs, us, dv, ms] = await Promise.all([
      adminApi.overview(), adminApi.classes(), adminApi.users(), adminApi.devices(), messageApi.list()
    ])
    overview.value = ov || {}
    classes.value = cs || []
    users.value = us || []
    devices.value = dv || { peers: [], sessions: [] }
    messages.value = ms || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败')
  }
}

function enterClass(c: any) {
  store.setClass(c.id)
  router.push('/classes/' + c.id)
}

function openEditClass(c: any) {
  editForm.id = c.id
  editForm.name = c.name || ''
  editForm.grade = c.grade || ''
  editForm.subject = c.subject || ''
  editVisible.value = true
}
async function saveEditClass() {
  if (!editForm.name.trim()) return ElMessage.warning('请输入班级名称')
  try {
    await classApi.update(editForm.id, { name: editForm.name.trim(), grade: editForm.grade, subject: editForm.subject })
    editVisible.value = false
    ElMessage.success('已保存')
    await loadAll()
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败')
  }
}

async function openSend(classId: string) {
  send.allClasses = false
  send.classId = classId || classes.value[0]?.id || ''
  send.studentIds = []
  send.students = []
  send.title = ''
  send.content = ''
  send.visible = true
  await loadSendStudents()
}
function onScopeChange() {
  if (!send.allClasses) loadSendStudents()
}
async function loadSendStudents() {
  if (!send.classId) { send.students = []; return }
  try {
    const r: any = await studentApi.list(send.classId)
    send.students = r?.list || []
  } catch (e) { send.students = [] }
}
async function doSend() {
  if (!send.title.trim()) return ElMessage.warning('请输入标题')
  if (!send.content.trim()) return ElMessage.warning('请输入内容')
  if (!send.allClasses && !send.classId) return ElMessage.warning('请选择班级')
  send.busy = true
  try {
    const body: any = { title: send.title.trim(), content: send.content.trim() }
    if (send.allClasses) body.allClasses = true
    else {
      body.classId = send.classId
      if (send.studentIds.length) body.studentIds = send.studentIds
    }
    const r: any = await messageApi.send(body)
    send.visible = false
    ElMessage.success(`已发送给 ${r?.sent ?? 0} 位学生的家长`)
    await loadAll()
  } catch (e: any) {
    ElMessage.error(e?.message || '发送失败')
  } finally {
    send.busy = false
  }
}

onMounted(loadAll)
</script>

<style scoped>
.stat-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 10px; }
.stat-card {
  background: var(--app-card); border: 1px solid var(--app-border); border-radius: var(--app-radius);
  padding: 14px 16px;
}
.s-num { font-size: 26px; font-weight: 700; font-family: "Songti SC", "STSong", serif; color: var(--app-text); line-height: 1.15; }
.s-label { font-size: 12px; color: var(--app-muted); margin-top: 6px; }
.two-col { display: grid; grid-template-columns: 1.35fr 1fr; gap: 14px; }
.cell-strong { font-weight: 600; color: var(--app-text); }
.code-mini { font-family: ui-monospace, Consolas, monospace; font-size: 12px; color: var(--app-muted); }
.role-tag { font-size: 12px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--app-border); color: var(--app-muted); }
.role-tag.admin { color: var(--app-accent); border-color: color-mix(in srgb, var(--app-accent) 40%, var(--app-border)); }
.role-tag.parent { color: var(--app-primary); border-color: color-mix(in srgb, var(--app-primary) 35%, var(--app-border)); }
.device-line { display: flex; gap: 10px; align-items: center; }
.device-line code { font-size: 12px; color: var(--app-text); }
.peer-line { display: flex; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px dashed var(--app-border); }
.peer-line:last-child { border-bottom: none; }
.mono { font-family: ui-monospace, Consolas, monospace; font-size: 12px; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: #b8b0a3; display: inline-block; }
.dot.on { background: #3f8f6b; }
.divider { height: 1px; background: var(--app-border); margin: 12px 0; }
.read-yes { color: #3f8f6b; }
@media (max-width: 1200px) {
  .stat-grid { grid-template-columns: repeat(4, 1fr); }
  .two-col { grid-template-columns: 1fr; }
}
</style>
