import { ref, watch } from 'vue'

export const storageError = ref('')
export const STORAGE_PREFIX = 'zbn-campus-v1:'
// 记录、钱包等本机数据共用同一把跨标签写锁，避免多标签同时改写。
export const WRITE_LOCK = 'zbn-campus-records-write'
const stores = new Map()
let writeFailedStore = ''

function serialize(value) {
  try {
    return JSON.stringify(value)
  } catch {
    return null
  }
}

export function textValue(value, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

export function timestampValue(value, fallback = Date.now()) {
  if (value === '' || value === null || value === undefined) return fallback
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

export function normalizeList(value, normalizeItem) {
  if (!Array.isArray(value)) throw new Error('invalid list')
  const items = value.filter(item => item && typeof item === 'object' && !Array.isArray(item))
  if (value.length > 0 && items.length === 0) throw new Error('invalid list items')
  return items.map(normalizeItem)
}

export function useStoredState(key, initial, normalize) {
  if (stores.has(key)) return stores.get(key)
  const storeKey = `${STORAGE_PREFIX}${key}`
  const readValue = () => {
    let saved
    try {
      const text = localStorage.getItem(storeKey)
      if (text !== null) saved = JSON.parse(text)
    } catch {
      storageError.value = '读取本地记录失败，已载入示例数据。'
    }
    try {
      return saved === undefined ? initial() : normalize ? normalize(saved) : saved
    } catch {
      storageError.value = '读取本地记录失败，已载入示例数据。'
      return initial()
    }
  }
  const state = ref(readValue())
  let lastSaved = serialize(state.value)
  watch(state, value => {
    const text = serialize(value)
    if (text === null) {
      storageError.value = '当前数据无法序列化，本次修改未能保存。'
      return
    }
    if (text === lastSaved) return
    try {
      localStorage.setItem(storeKey, text)
      lastSaved = text
      if (writeFailedStore === key) {
        writeFailedStore = ''
        storageError.value = ''
      }
    } catch {
      writeFailedStore = key
      storageError.value = '设备存储空间不足，本次修改未能保存。可在个人中心清空本机数据后重试。'
      if (lastSaved) state.value = JSON.parse(lastSaved)
    }
  }, { deep: true })
  const syncFromStorage = event => {
    if (event.key !== storeKey && event.key !== null) return
    const next = readValue()
    const text = serialize(next)
    if (text === null || text === lastSaved) return
    lastSaved = text
    state.value = next
  }
  window.addEventListener('storage', syncFromStorage)
  import.meta.hot?.dispose(() => window.removeEventListener('storage', syncFromStorage))
  stores.set(key, state)
  return state
}

export function clearLocalData() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key)
    }
  } catch {
    storageError.value = '清理本机记录失败，请检查浏览器存储设置。'
  }
}

export function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function localDate(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export function formatDate(value, includeTime = false) {
  const date = new Date(typeof value === 'string' && value.length === 10 ? `${value}T12:00:00` : value)
  if (!Number.isFinite(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric', day: 'numeric', ...(includeTime && { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
  }).format(date)
}
