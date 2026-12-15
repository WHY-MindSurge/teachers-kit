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
</style>
