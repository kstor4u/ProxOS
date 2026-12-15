import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../services/api'

export interface AuthUser { id: string; email: string; role: 'admin' | 'user' }
export interface SetupStatus { setupRequired: boolean; bootstrapEnabled: boolean }

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const ready = ref(false)
  const setupStatus = ref<SetupStatus | null>(null)

  async function loadSetupStatus() {
    const { data } = await api.get<SetupStatus>('/auth/setup-status')
    setupStatus.value = data
    return data
  }

  async function loadSession() {
    try { const { data } = await api.get<{ user: AuthUser }>('/auth/me'); user.value = data.user }
    catch { user.value = null } finally { ready.value = true }
  }
  async function login(email: string, password: string) {
    const { data } = await api.post<{ user: AuthUser }>('/auth/login', { email, password }); user.value = data.user
  }
  async function bootstrap(email: string, password: string) {
    const { data } = await api.post<{ user: AuthUser }>('/auth/bootstrap', { email, password }); user.value = data.user
  }
  async function logout() { await api.post('/auth/logout'); user.value = null }
  return { user, ready, setupStatus, loadSetupStatus, loadSession, login, bootstrap, logout }
})
