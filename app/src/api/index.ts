import { http } from './http'

export const authApi = {
  login: (account: string, password: string) => http.post('/api/auth/login', { account, password }),
  register: (account: string, password: string, name: string) => http.post('/api/auth/register', { account, password, name }),
  registerTeacher: (account: string, password: string, name: string) => http.post('/api/auth/register-teacher', { account, password, name }),
  sendCode: (phone: string) => http.post('/api/auth/send-code', { phone }),
  smsStatus: () => http.get('/api/auth/sms-status'),
  loginCode: (phone: string, code: string, role?: string) => http.post('/api/auth/login-code', { phone, code, role }),
  qrCreate: () => http.post('/api/auth/qr-create', {}),
  qrPoll: (ticket: string) => http.get('/api/auth/qr-poll?ticket=' + encodeURIComponent(ticket)),
  qrApprove: (ticket: string) => http.post('/api/auth/qr-approve', { ticket }),
  loginInvite: (payload: { inviteCode: string; studentCode: string; phone: string; password: string }) => http.post('/api/auth/login-invite', payload),
  me: () => http.get('/api/auth/me'),
  profile: (body: any) => http.put('/api/auth/profile', body),
  password: (body: any) => http.put('/api/auth/password', body),
  logout: () => http.post('/api/auth/logout', {})
}

export const parentApi = {
  classStudents: (code: string) => http.get(`/api/parent/class-students?code=${encodeURIComponent(code)}`),
  bind: (code: string, studentId: string) => http.post('/api/parent/bind', { code, studentId }),
  children: () => http.get('/api/parent/children'),
  child: (id: string) => http.get(`/api/parent/students/${id}`),
  unbind: (id: string) => http.del(`/api/parent/students/${id}`),
  messages: () => http.get('/api/parent/messages'),
  readMessage: (id: string) => http.post(`/api/parent/messages/${id}/read`, {})
}

export const messageApi = {
  send: (body: { classId?: string; allClasses?: boolean; studentIds?: string[]; title: string; content: string }) =>
    http.post('/api/messages/send', body),
  list: (classId = '') => http.get('/api/messages' + (classId ? `?classId=${encodeURIComponent(classId)}` : ''))
}

export const adminApi = {
  overview: () => http.get('/api/admin/overview'),
  users: () => http.get('/api/admin/users'),
  classes: () => http.get('/api/admin/classes'),
  devices: () => http.get('/api/admin/devices')
}

export const classApi = {
  list: (keyword = '') => http.get('/api/classes' + (keyword ? `?keyword=${encodeURIComponent(keyword)}` : '')),
  create: (body: any) => http.post('/api/classes', body),
  update: (id: string, body: any) => http.put(`/api/classes/${id}`, body),
  remove: (id: string) => http.del(`/api/classes/${id}`),
  detail: (id: string) => http.get(`/api/classes/${id}`),
  invite: (id: string) => http.get(`/api/classes/${id}/invite`),
  resetInvite: (id: string, type: 'teacher' | 'parent') => http.post(`/api/classes/${id}/invite/reset?type=${type}`, {}),
  join: (code: string) => http.post('/api/classes/join', { code }),
  removeMember: (id: string, uid: string) => http.del(`/api/classes/${id}/members/${uid}`),
  leave: (id: string) => http.post(`/api/classes/${id}/leave`, {}),
  groups: (id: string) => http.get(`/api/classes/${id}/groups`),
  addGroup: (id: string, body: any) => http.post(`/api/classes/${id}/groups`, body),
  updateGroup: (gid: string, body: any) => http.put(`/api/groups/${gid}`, body),
  removeGroup: (gid: string) => http.del(`/api/groups/${gid}`)
}

export const studentApi = {
  list: (classId: string, keyword = '', groupId = '') =>
    http.get(`/api/students?classId=${classId}&keyword=${encodeURIComponent(keyword)}&groupId=${groupId}`),
  create: (body: any) => http.post('/api/students', body),
  batch: (classId: string, students: any[]) => http.post('/api/students/batch', { classId, students }),
  update: (id: string, body: any) => http.put(`/api/students/${id}`, body),
  remove: (id: string) => http.del(`/api/students/${id}`),
  removeBatch: (ids: string[]) => http.post('/api/students/delete-batch', { ids }),
  assignGroup: (ids: string[], groupId: string | null) => http.post('/api/students/assign-group', { ids, groupId }),
  integral: (id: string) => http.get(`/api/students/${id}/integral`)
}

export const workApi = {
  kinds: () => http.get('/api/work-kinds'),
  addKind: (body: any) => http.post('/api/work-kinds', body),
  updateKind: (id: string, body: any) => http.put(`/api/work-kinds/${id}`, body),
  removeKind: (id: string) => http.del(`/api/work-kinds/${id}`),
  subjects: () => http.get('/api/work-subjects'),
  addSubject: (body: any) => http.post('/api/work-subjects', body),
  removeSubject: (id: string) => http.del(`/api/work-subjects/${id}`),
  tagGroups: (classId?: string) => http.get('/api/tag-groups' + (classId ? `?classId=${classId}` : '')),
  addTagGroup: (body: any) => http.post('/api/tag-groups', body),
  updateTagGroup: (id: string, body: any) => http.put(`/api/tag-groups/${id}`, body),
  removeTagGroup: (id: string) => http.del(`/api/tag-groups/${id}`),
  addTag: (gid: string, body: any) => http.post(`/api/tag-groups/${gid}/tags`, body),
  updateTag: (id: string, body: any) => http.put(`/api/tags/${id}`, body),
  removeTag: (id: string) => http.del(`/api/tags/${id}`),
  list: (classId: string, keyword = '') => http.get(`/api/works?classId=${classId}&keyword=${encodeURIComponent(keyword)}`),
  create: (body: any) => http.post('/api/works', body),
  update: (id: string, body: any) => http.put(`/api/works/${id}`, body),
  remove: (id: string) => http.del(`/api/works/${id}`),
  removeBatch: (ids: string[]) => http.post('/api/works/delete-batch', { ids }),
  detail: (id: string) => http.get(`/api/works/${id}`),
  saveChecks: (id: string, items: any[]) => http.put(`/api/works/${id}/checks`, { items })
}

export const behaviorApi = {
  list: (category = '') => http.get('/api/behaviors' + (category ? `?category=${encodeURIComponent(category)}` : '')),
  categories: () => http.get('/api/behaviors/categories'),
  summary: (classId: string) => http.get(`/api/behaviors/summary?classId=${classId}`),
  create: (body: any) => http.post('/api/behaviors', body),
  update: (id: string, body: any) => http.put(`/api/behaviors/${id}`, body),
  remove: (id: string) => http.del(`/api/behaviors/${id}`),
  bulk: (body: any) => http.post('/api/behaviors/bulk', body),
  clear: (body: any) => http.post('/api/behaviors/clear', body),
  apply: (body: any) => http.post('/api/behaviors/apply', body),
  records: (classId: string, studentId = '', extra: { category?: string; from?: string; to?: string } = {}) => {
    const q = new URLSearchParams({ classId, studentId })
    if (extra.category) q.set('category', extra.category)
    if (extra.from) q.set('from', extra.from)
    if (extra.to) q.set('to', extra.to)
    return http.get(`/api/behaviors/records?${q}`)
  },
  removeRecord: (id: string) => http.del(`/api/behaviors/records/${id}`),
  rank: (classId: string, from = '', to = '') =>
    http.get(`/api/behaviors/rank?classId=${classId}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`)
}

export const integralApi = {
  records: (classId: string, studentId = '') => http.get(`/api/integral/records?classId=${classId}&studentId=${studentId}`),
  summary: (classId: string) => http.get(`/api/integral/summary?classId=${classId}`),
  adjust: (body: any) => http.post('/api/integral/adjust', body),
  remove: (id: string) => http.del(`/api/integral/records/${id}`),
  clear: (classId: string, scope = 'all') => http.post('/api/integral/clear', { classId, scope })
}

export const statsApi = {
  overview: () => http.get('/api/stats/overview'),
  report: (classId: string, filters: { subject?: string; kindId?: string; from?: string; to?: string } = {}) => {
    const q = new URLSearchParams({ classId })
    if (filters.subject) q.set('subject', filters.subject)
    if (filters.kindId) q.set('kindId', filters.kindId)
    if (filters.from) q.set('from', filters.from)
    if (filters.to) q.set('to', filters.to)
    return http.get(`/api/stats/report?${q}`)
  }
}

export const systemApi = {
  addresses: () => http.get('/api/system/addresses')
}

export const syncApi = {
  status: () => http.get('/api/sync/status'),
  setup: (body: any = {}) => http.post('/api/sync/setup', body),
  join: (key: string) => http.post('/api/sync/join', { key }),
  off: () => http.post('/api/sync/off'),
  run: () => http.post('/api/sync/run')
}

export const miscApi = {
  notes: (status = '') => http.get('/api/notes' + (status ? `?status=${status}` : '')),
  addNote: (body: any) => http.post('/api/notes', body),
  updateNote: (id: string, body: any) => http.put(`/api/notes/${id}`, body),
  removeNote: (id: string) => http.del(`/api/notes/${id}`),
  seats: (classId: string) => http.get(`/api/classes/${classId}/seats`),
  saveSeats: (classId: string, body: any) => http.put(`/api/classes/${classId}/seats`, body),
  schedules: (classId: string) => http.get(`/api/classes/${classId}/schedules`),
  saveSchedules: (classId: string, body: any) => http.put(`/api/classes/${classId}/schedules`, body),
  announcements: () => http.get('/api/announcements'),
  meta: () => http.get('/api/meta')
}
