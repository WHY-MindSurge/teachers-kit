import { createRouter, createWebHashHistory } from 'vue-router'
import { getToken } from '@/api/http'

const routes = [
  { path: '/login', name: 'login', component: () => import('@/views/Login.vue'), meta: { public: true } },
  { path: '/scan', name: 'scan', component: () => import('@/views/Scan.vue'), meta: { title: '扫码确认' } },
  { path: '/parent', name: 'parent', component: () => import('@/views/Parent.vue'), meta: { title: '家长端' } },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    redirect: '/workspace',
    children: [
      { path: 'workspace', name: 'workspace', component: () => import('@/views/Workspace.vue'), meta: { title: '首页', icon: 'HomeFilled' } },
      { path: 'classes', name: 'classes', component: () => import('@/views/Classes.vue'), meta: { title: '班级', icon: 'School' } },
      { path: 'classes/:id', name: 'class-detail', component: () => import('@/views/ClassDetail.vue'), meta: { title: '学生信息', hidden: true } },
      { path: 'students', name: 'students', component: () => import('@/views/Students.vue'), meta: { title: '学生', icon: 'User' } },
      { path: 'classroom', name: 'classroom', component: () => import('@/views/Classroom.vue'), meta: { title: '课堂', icon: 'Reading' } },
      { path: 'works', name: 'works', component: () => import('@/views/Works.vue'), meta: { title: '作业', icon: 'Notebook' } },
      { path: 'works/:id', name: 'work-detail', component: () => import('@/views/WorkDetail.vue'), meta: { title: '作业详情', hidden: true } },
      { path: 'behavior', name: 'behavior', component: () => import('@/views/Behavior.vue'), meta: { title: '行为', icon: 'Star' } },
      { path: 'report', name: 'report', component: () => import('@/views/Report.vue'), meta: { title: '分析中心', icon: 'DataAnalysis' } },
      { path: 'admin', name: 'admin', component: () => import('@/views/Admin.vue'), meta: { title: '管理后台', icon: 'Monitor' } },
      { path: 'stucode', name: 'stucode', component: () => import('@/views/StuCode.vue'), meta: { title: '制作学生码', icon: 'Postcard' } },
      { path: 'my', name: 'my', component: () => import('@/views/My.vue'), meta: { title: '我的', icon: 'UserFilled' } },
      { path: 'readbook', name: 'readbook', component: () => import('@/views/Readbook.vue'), meta: { title: '教程', icon: 'Reading' } }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/workspace' }
]

const router = createRouter({ history: createWebHashHistory(), routes })

router.beforeEach((to) => {
  if (to.meta.public) return true
  if (!getToken()) return { path: '/login', query: { redirect: to.fullPath } }
  return true
})

export default router
