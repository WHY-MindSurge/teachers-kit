import { defineStore } from 'pinia'
import { authApi, classApi } from '@/api'
import { getToken, setToken } from '@/api/http'

export const useUserStore = defineStore('user', {
  state: () => ({
    token: getToken(),
    user: null as any,
    theme: (localStorage.getItem('tk_theme') || 'light') as 'light' | 'dark',
    currentClassId: localStorage.getItem('tk_class') || '',
    classes: [] as any[]
  }),
  getters: {
    currentClass(state) {
      return state.classes.find((c: any) => c.id === state.currentClassId) || null
    }
  },
  actions: {
    async login(account: string, password: string) {
      const data = await authApi.login(account, password)
      this.token = data.token
      setToken(data.token)
      this.user = data.user
      await this.loadClasses()
      return data
    },
    async register(account: string, password: string, name: string) {
      const data = await authApi.register(account, password, name)
      this.token = data.token
      setToken(data.token)
      this.user = data.user
      await this.loadClasses()
      return data
    },
    async loginCode(phone: string, code: string, role: 'teacher' | 'parent') {
      const data = await authApi.loginCode(phone, code, role)
      this.token = data.token
      setToken(data.token)
      this.user = data.user
      if (data.user?.role !== 'parent') await this.loadClasses()
      return data
    },
    /** 扫码确认 / 邀请码激活后直接用服务端发回的 token 登录 */
    async adopt(data: any) {
      this.token = data.token
      setToken(data.token)
      this.user = data.user
      if (data.user?.role !== 'parent') await this.loadClasses()
      return data
    },
    async fetchMe() {      this.user = await authApi.me()
      return this.user
    },
    async loadClasses() {
      this.classes = await classApi.list()
      if (!this.classes.find((c: any) => c.id === this.currentClassId)) {
        this.currentClassId = this.classes[0]?.id || ''
        localStorage.setItem('tk_class', this.currentClassId)
      }
      return this.classes
    },
    setClass(id: string) {
      this.currentClassId = id
      localStorage.setItem('tk_class', id)
    },
    setClasses(list: any[]) {
      this.classes = list
      if (!this.classes.find((c: any) => c.id === this.currentClassId)) {
        this.currentClassId = this.classes[0]?.id || ''
        localStorage.setItem('tk_class', this.currentClassId)
      }
    },
    setTheme(t: 'light' | 'dark') {
      this.theme = t
      localStorage.setItem('tk_theme', t)
      document.documentElement.classList.toggle('dark', t === 'dark')
    },
    toggleTheme() {
      this.setTheme(this.theme === 'dark' ? 'light' : 'dark')
    },
    logout() {
      this.token = ''
      this.user = null
      setToken('')
    }
  }
})

export function applyTheme(store: any) {
  document.documentElement.classList.toggle('dark', store.theme === 'dark')
}
