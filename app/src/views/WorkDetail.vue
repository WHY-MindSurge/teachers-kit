<template>
  <div class="page">
    <div v-if="work" class="card">
      <div class="row-between">
        <div>
          <div class="title">{{ work.title }}</div>
          <div class="muted tiny">
            {{ cls?.name }} · {{ work.subject || '未设置科目' }} · {{ work.work_date }}
          </div>
        </div>
        <div class="row">
          <el-button @click="$router.push('/works')">返回</el-button>
          <el-button :icon="'Download'" @click="exportCsv">导出表格</el-button>
          <el-button type="primary" :loading="saving" @click="save">保存批改</el-button>
        </div>
      </div>
      <div v-if="work.content" class="content-box">{{ work.content }}</div>
      <div class="summary">
        <div v-for="t in tags" :key="t.id" class="sum-item">
          <div class="sum-num">{{ countByTag(t.id) }}</div>
          <div class="muted tiny">{{ t.name }}</div>
        </div>
      </div>
    </div>

    <div class="card mt16">
      <div class="row" style="margin-bottom: 12px; flex-wrap: wrap">
        <el-input v-model="keyword" placeholder="搜索学生" clearable style="width: 200px" />
        <el-select v-model="batchTag" placeholder="批量设为状态" style="width: 170px">
          <el-option v-for="t in tags" :key="t.id" :label="t.name" :value="t.id" />
        </el-select>
        <el-button @click="applyBatch" :disabled="!checked.length">应用到选中 {{ checked.length }} 人</el-button>
        <span class="muted tiny">提示：分数会同步计入学生积分</span>
      </div>

      <el-table :data="filteredRows" @selection-change="(v: any[]) => checked = v" size="default">
        <el-table-column type="selection" width="46" />
        <el-table-column label="学号" width="100">
          <template #default="{ row }">{{ row.student.code }}</template>
        </el-table-column>
        <el-table-column label="姓名" min-width="110">
          <template #default="{ row }">{{ row.student.name }}</template>
        </el-table-column>
        <el-table-column label="状态" width="180">
          <template #default="{ row }">
            <el-select v-model="row.tagId" size="small" placeholder="未登记" clearable>
              <el-option v-for="t in tags" :key="t.id" :label="t.name" :value="t.id" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="分数" width="130">
          <template #default="{ row }">
            <el-input-number v-model="row.score" :min="0" :max="100" size="small" controls-position="right" style="width: 100px" />
          </template>
        </el-table-column>
        <el-table-column label="评语" min-width="220">
          <template #default="{ row }">
            <el-input v-model="row.comment" size="small" placeholder="写一句评语…" />
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { workApi } from '@/api'
import { download } from '@/api/http'

const route = useRoute()
const work = ref<any>(null)
const cls = ref<any>(null)
const tags = ref<any[]>([])
const rows = ref<any[]>([])
const keyword = ref('')
const checked = ref<any[]>([])
const batchTag = ref('')
const saving = ref(false)

const filteredRows = computed(() =>
  rows.value.filter(r => !keyword.value || r.student.name.includes(keyword.value) || (r.student.code || '').includes(keyword.value))
)
const countByTag = (tagId: string) => rows.value.filter(r => r.tagId === tagId).length

async function load() {
  const data = await workApi.detail(String(route.params.id))
  work.value = data.work
  cls.value = data.class
  tags.value = data.tags
  rows.value = data.rows.map((r: any) => ({
    student: r.student,
    tagId: r.check?.tag_id || '',
    score: r.check?.score ?? undefined,
    comment: r.check?.comment || ''
  }))
}

function applyBatch() {
  if (!batchTag.value) return ElMessage.warning('请选择要应用的状态')
  for (const r of checked.value) r.tagId = batchTag.value
  ElMessage.success(`已应用给 ${checked.value.length} 人，记得保存`)
}

async function save() {
  saving.value = true
  try {
    await workApi.saveChecks(work.value.id, rows.value.map(r => ({
      studentId: r.student.id,
      tagId: r.tagId || null,
      score: r.score === undefined || r.score === null ? null : Number(r.score),
      comment: r.comment || ''
    })))
    ElMessage.success('保存成功')
    await load()
  } finally { saving.value = false }
}

function exportCsv() { download(`/api/works/${work.value.id}/export`, work.value.title + '.csv') }

onMounted(load)
</script>

<style scoped>
.title { font-size: 20px; font-weight: 700; }
.tiny { font-size: 12px; }
.content-box {
  margin-top: 10px; padding: 12px; border-radius: 8px; background: var(--app-bg);
  white-space: pre-wrap; line-height: 1.7; font-size: 14px;
}
.summary { display: flex; gap: 28px; margin-top: 14px; }
.sum-item { text-align: center; }
.sum-num { font-size: 22px; font-weight: 700; }
</style>
