<template>
  <div class="page">
    <div class="card">
      <div class="row-between">
        <div class="card-title" style="margin: 0">教程</div>
        <el-input v-model="keyword" placeholder="教程标题/教程描述" clearable style="width: 260px" />
      </div>
    </div>

    <div class="grid mt16" style="grid-template-columns: 260px 1fr">
      <section class="card toc">
        <div v-for="(group, gi) in filtered" :key="gi">
          <div class="toc-title">{{ group.name }}</div>
          <div v-for="t in group.items" :key="t.id" class="toc-item" :class="{ active: current?.id === t.id }" @click="current = t">
            {{ t.title }}
          </div>
        </div>
      </section>

      <section class="card article">
        <template v-if="current">
          <div class="article-title">{{ current.title }}</div>
          <div v-for="(line, i) in current.lines" :key="i" class="article-line" :class="{ head: line.startsWith('## ') }">
            {{ line.replace(/^##\s*/, '') }}
          </div>
        </template>
        <div v-else class="empty-hint">从左侧选择一篇教程</div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

const keyword = ref('')

const groups = [
  {
    name: '新手入门',
    items: [
      { id: 't1', title: '第一步 导入学生花名册', lines: ['## 第一步 导入学生花名册', '进入「学生」页，点「导入学生」，每行一个学生，可写成「学号 姓名」，也可以只写姓名。', '导入后系统会自动补学号和拼音。学号用于扫码，拼音用于搜索。'] },
      { id: 't2', title: '第二步 生成学生二维码', lines: ['## 第二步 生成学生二维码', '进入「制作学生码」，选择班级和样式（贴纸码 / 试卷码 / 草稿码），设定每人几贴，然后打印或导出 PDF。', '贴纸码沿虚线剪开，贴在作业本上，长期有效。'] },
      { id: 't3', title: '第三步 设置作业状态', lines: ['## 第三步 设置作业状态', '在「作业」页点「状态组管理」，为状态组添加状态项，如 未交 / 已交 / 优秀 / 需订正。', '勾选「完成」的状态会计入完成率，可设置状态分值。'] },
      { id: 't4', title: '第四步 布置作业', lines: ['## 第四步 布置作业', '在「作业」页点「发布作业」，选择班级、分类、科目、截止时间。', '发布后进入「作业详情」，点学生卡片即可标记状态、分数与评语。'] },
      { id: 't5', title: '第五步 扫码收作业', lines: ['## 第五步 扫码收作业', '在「作业详情」页开启扫码模式，用扫码枪扫学生贴纸码，自动标记为已交。', '没有扫码枪也可以直接点击学生卡片登记。'] }
    ]
  },
  {
    name: '常见问题',
    items: [
      { id: 'q1', title: '两个扫码入口的区别', lines: ['## 两个扫码入口的区别', '作业详情页的扫码：扫完直接标记当前作业状态。', '学生的「学生码」：仅用于打印和查看，不改变状态。'] },
      { id: 'q2', title: '状态分值有 / 无的影响', lines: ['## 状态分值有 / 无的影响', '设置了分值且开启「分数自动匹配」，标记状态时会自动写入对应分数。', '不设置分值则只记状态，不影响分数统计。'] },
      { id: 'q3', title: '怎么同时标记两种状态', lines: ['## 怎么同时标记两种状态', '在状态组中把多个状态勾成「完成」，即可一次标记多种状态。'] },
      { id: 'q4', title: '批量导入学生花名册', lines: ['## 批量导入学生花名册', '「学生」页 →「导入学生」，粘贴名单即可，每行一个。', '格式支持「01 张三」「张三」「张三,01」。'] },
      { id: 'q5', title: '家长如何绑定小孩', lines: ['## 家长如何绑定小孩', '班级页点「邀请家长」得到邀请码，家长在小程序里输入邀请码绑定孩子。', '绑定人数会显示在班级卡片「已绑定家长」上。'] }
    ]
  },
  {
    name: '进阶功能',
    items: [
      { id: 'a1', title: '课堂点名抽查功能', lines: ['## 课堂点名抽查', '「课堂」页点「开始抽查」，可设置抽查范围和卡片样式，抽到谁念到谁。'] },
      { id: 'a2', title: '学生行为分', lines: ['## 学生行为分', '「行为」页预设了学习与课堂、纪律与礼仪、集体与公物、安全与品行四类行为。', '勾选学生后点行为即可加减分，支持排行榜与导出。'] },
      { id: 'a3', title: '日常分（作业分）', lines: ['## 日常分（作业分）', '作业批改时填入分数，会自动进入积分汇总与分析中心。'] },
      { id: 'a4', title: '全平台扫码收作业演示', lines: ['## 全平台扫码收作业', '扫码枪即插即用，输出模式为键盘输入，扫到码后自动匹配学生。'] },
      { id: 'a5', title: '积分汇总', lines: ['## 积分汇总', '积分 = 作业分 + 行为分 + 手动调整，可在「课堂 → 积分汇总」查看明细。'] }
    ]
  }
]

const current = ref<any>(groups[0].items[0])

const filtered = computed(() => {
  const kw = keyword.value.trim()
  if (!kw) return groups
  return groups.map(g => ({ ...g, items: g.items.filter(t => t.title.includes(kw) || t.lines.join(' ').includes(kw)) }))
    .filter(g => g.items.length)
})
</script>

<style scoped>
.toc-title { font-weight: 700; margin: 8px 0; color: var(--app-muted); font-size: 12px; }
.toc-item { padding: 7px 10px; border-radius: 8px; cursor: pointer; font-size: 13px; }
.toc-item:hover { background: var(--app-hover); }
.toc-item.active { background: #eef5ff; color: var(--app-primary); font-weight: 600; }
.article-title { font-size: 20px; font-weight: 800; margin-bottom: 14px; }
.article-line { line-height: 1.9; font-size: 14px; margin-bottom: 8px; }
</style>
