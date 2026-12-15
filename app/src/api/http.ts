import { ElMessage } from 'element-plus'

const TOKEN_KEY = 'tk_token'

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || ''
}
export function setToken(t: string) {
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request<T = any>(method: string, url: string, body?: any): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  if (res.status === 401) {
    setToken('')
    if (!location.hash.includes('/login')) location.hash = '#/login'
    throw new Error('登录已过期，请重新登录')
  }
  const text = await res.text()
  let payload: any = {}
  try { payload = text ? JSON.parse(text) : {} } catch { payload = { code: 1, msg: text } }
  if (payload.code !== 0) {
    const msg = payload.msg || '请求失败'
    ElMessage.error(msg)
    throw new Error(msg)
  }
  return payload.data as T
}

export const http = {
  get: <T = any>(url: string) => request<T>('GET', url),
  post: <T = any>(url: string, body?: any) => request<T>('POST', url, body),
  put: <T = any>(url: string, body?: any) => request<T>('PUT', url, body),
  del: <T = any>(url: string) => request<T>('DELETE', url)
}

export async function download(url: string, filename: string) {
  const token = getToken()
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) { ElMessage.error('下载失败'); return }
  const blob = await res.blob()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}
