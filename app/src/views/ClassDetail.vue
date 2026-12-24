<template>
  <div class="page">
    <div class="card head">
      <div class="row-between">
        <div>
          <div class="title">{{ cls?.name || '班级' }}</div>
          <div class="muted tiny">{{ cls?.grade || '未设置年级' }} · {{ cls?.subject || '未设置科目' }} · {{ students.length }} 名学生</div>
        </div>
        <div class="row">
          <el-button @click="$router.push('/students?new=1')" :icon="'Plus'">添加学生</el-button>
          <el-button type="primary" @click="$router.push('/works?new=1')">发布作业</el-button>
        </div>
      </div>
    </div>

    <el-tabs v-model="tab" class="mt16">
      <el-tab-pane label="协作老师" name="teachers">
        <div class="card">
          <div class="row-between" style="margin-bottom: 12px">
            <div>
              <div class="card-title" style="margin: 0">一起管理这个班级的老师</div>
              <div class="muted tiny" style="margin-top: 4px">其他老师登录后，在「班级」页输入老师邀请码即可加入协作</div>
            </div>
            <div class="row" v-if="cls?.invite">
              <span class="invite-box">老师邀请码 <b class="mono">{{ cls.invite.code }}</b></span>
              <el-button size="small" @click="copyText(cls.invite.code)">复制</el-button>
            </div>
          </div>
          <el-table :data="cls?.teachers || []" size="default">
            <el-table-column label="老师" min-width="160">
              <template #default="{ row }">
                <div class="cell-strong">{{ row.name || '未填姓名' }}</div>
                <div class="muted tiny">{{ row.account }}</div>
              </template>
            </el-table-column>
            <el-table-column label="身份" width="120">
              <template #default="{ row }">
                <el-tag size="small" :type="row.member_role === 'owner' ? 'warning' : 'info'">
                  {{ row.member_role === 'owner' ? '创建者' : '协作老师' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="140">
              <template #default="{ row }">
                <el-button v-if="row.member_role === 'owner'" link disabled>班主任</el-button>
                <el-button v-else-if="cls?.admin || cls?.mine" link type="danger" @click="removeMember(row)">移除</el-button>
                <el-button v-else-if="row.id === store.user?.id" link @click="leaveClass">退出协作</el-button>
              </template>
            </el-table-column>
          </el-table>
          <div v-if="!cls?.mine && !cls?.admin" class="muted tiny" style="margin-top: 10px">
            你是协作老师，可以管理学生、作业与行为；邀请码与移除成员由创建者或管理员操作。
            <el-button link type="danger" style="margin-left: 8px" @click="leaveClass">退出该班级</el-button>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="学生名单" name="students">
        <div class="card">
          <div v-if="!students.length" class="empty-hint">还没有学生，先去「学生」页导入吧</div>
          <el-table v-else :data="students" size="default">
            <el-table-column type="index" label="#" width="60" />
            <el-table-column prop="code" label="学号" width="110" />
            <el-table-column prop="name" label="姓名" />
            <el-table-column label="分组" width="140">
              <template #default="{ row }">{{ groupName(row.group_id) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="160">
              <template #default="{ row }">
                <el-button link type="primary" @click="$router.push('/students?highlight=' + row.id)">查看</el-button>
                <el-button link type="danger" @click="removeStudent(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane label="分组管理" name="groups">
        <div class="card">
          <div class="row" style="margin-bottom: 12px">
            <el-input v-model="newGroup" placeholder="新分组名称，如：第一组" style="width: 240px" @keyup.enter="addGroup" />
            <el-button type="primary" @click="addGroup">添加分组</el-button>
          </div>
          <el-table :data="groups">
            <el-table-column prop="name" label="分组名称" />
            <el-table-column label="人数" width="120">
              <template #default="{ row }">{{ students.filter(s => s.group_id === row.id).length }} 人</template>
            </el-table-column>
            <el-table-column label="操作" width="200">
              <template #default="{ row }">
                <el-button link type="primary" @click="renameGroup(row)">重命名</el-button>
                <el-button link type="danger" @click="removeGroup(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane label="座位表" name="seats">
        <div class="card">
          <div class="row" style="margin-bottom: 12px">
            <span class="muted">行</span>
            <el-input-number v-model="seatRows" :min="1" :max="12" size="small" />
            <span class="muted">列</span>
            <el-input-number v-model="seatCols" :min="1" :max="12" size="small" />
            <el-button size="small" type="primary" @click="saveSeats">保存座位表</el-button>
            <span class="muted tiny">按学号顺序自动排座，保存后可再次调整</span>
          </div>
          <div class="seat-grid" :style="{ gridTemplateColumns: `repeat(${seatCols}, 1fr)` }">
            <div v-for="i in seatRows * seatCols" :key="i" class="seat">
              <template v-if="students[i - 1]">{{ students[i - 1].name }}</template>
              <span v-else class="muted">空</span>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { classApi, miscApi, studentApi } from '@/api'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const store = useUserStore()
const tab = ref('students')
const cls = ref<any>(null)
const students = ref<any[]>([])
const groups = ref<any[]>([])
const newGroup = ref('')
const seatRows = ref(6)
const seatCols = ref(6)

const classId = computed(() => String(route.params.id))

const groupName = (gid: string) => groups.value.find(g => g.id === gid)?.name || '未分组'

async function load() {
  cls.value = await classApi.detail(classId.value)
  groups.value = cls.value.groups || []
  const res = await studentApi.list(classId.value)
  students.value = res.list
  store.setClass(classId.value)
}

async function addGroup() {
  if (!newGroup.value.trim()) return
  await classApi.addGroup(classId.value, { name: newGroup.value.trim() })
  newGroup.value = ''
  await load()
}
async function renameGroup(g: any) {
  const { value } = await ElMessageBox.prompt('新的分组名称', '重命名分组', { inputValue: g.name })
  if (!value) return
  await classApi.updateGroup(g.id, { name: value })
  await load()
}
async function removeGroup(g: any) {
  await ElMessageBox.confirm(`确认删除分组「${g.name}」？`, '删除分组', { type: 'warning' })
  await classApi.removeGroup(g.id)
  await load()
}
async function removeStudent(s: any) {
  await ElMessageBox.confirm(`确认删除学生「${s.name}」？`, '删除学生', { type: 'warning' })
  await studentApi.remove(s.id)
  await load()
}
async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); ElMessage.success('已复制') } catch (e) { ElMessage.warning('复制失败，请手动选择') }
}
async function removeMember(m: any) {
  await ElMessageBox.confirm(`确认将「${m.name || m.account}」移出该班级？`, '移除协作老师', { type: 'warning' })
  await classApi.removeMember(classId.value, m.id)
  ElMessage.success('已移除')
  await load()
}
async function leaveClass() {
  await ElMessageBox.confirm('确认退出这个班级的协作？', '退出协作', { type: 'warning' })
  await classApi.leave(classId.value)
  ElMessage.success('已退出')
  store.loadClasses()
  location.hash = '#/classes'
}
async function saveSeats() {
  await miscApi.saveSeats(classId.value, { rows: seatRows.value, cols: seatCols.value })
  ElMessage.success('座位表已保存')
}

onMounted(async () => {
  await load()
  const s = await miscApi.seats(classId.value)
  seatRows.value = s.rows || 6
  seatCols.value = s.cols || 6
})
</script>

<style scoped>
.head .title { font-size: 20px; font-weight: 700; }
.tiny { font-size: 12px; }
.seat-grid { display: grid; gap: 8px; }
.seat {
  border: 1px solid var(--app-border); border-radius: 8px; min-height: 54px;
  display: grid; place-items: center; font-size: 13px; background: var(--app-bg);
}
.invite-box {
  font-size: 12px; color: var(--app-muted); border: 1px solid var(--app-border);
  border-radius: 8px; padding: 5px 10px; background: var(--app-bg);
}
.invite-box b { color: var(--app-text); font-size: 14px; letter-spacing: .08em; }
.cell-strong { font-weight: 600; }
.mono { font-family: ui-monospace, Consolas, monospace; }
</style>
