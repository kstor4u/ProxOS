import axios from 'axios'
export const api = axios.create({ baseURL: '/api', withCredentials: true, headers: { 'Content-Type': 'application/json', 'X-ProxOS-Request': '1' }, timeout: 12000 })
export function apiError(error: unknown, fallback: string): string {
  return axios.isAxiosError(error) ? (error.response?.data?.error ?? fallback) : fallback
}
