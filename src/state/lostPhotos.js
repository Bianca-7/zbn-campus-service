import { ref } from 'vue'
import { newId } from './storage.js'

const folder = `${import.meta.env.BASE_URL}lost-examples/`
const examples = new Map([
  ['campus-card', ['campus-card.webp', 'library.webp']],
  ['umbrella', ['umbrella.webp', 'cafeteria.webp']],
  ['notebook', ['notebook.webp', 'classroom.webp']],
])

const DB_NAME = 'zbn-campus-photos'
const STORE = 'photos'
const PENDING = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const cache = new Map()
const version = ref(0)
let database

function openDatabase() {
  if (!globalThis.indexedDB) return Promise.reject(new Error('indexedDB unavailable'))
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('indexedDB blocked'))
  })
  return database
}

function withStore(mode, action) {
  return openDatabase().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode)
    const request = action(transaction.objectStore(STORE))
    transaction.oncomplete = () => resolve(request?.result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  }))
}

// 图片不放进 localStorage：它只有几 MB，几张压缩图就会写满。
// IndexedDB 不可用时回退为直接保存 data URL。
export async function savePhoto(dataUrl) {
  try {
    const id = newId()
    await withStore('readwrite', store => store.put(dataUrl, id))
    return `idb:${id}`
  } catch {
    return dataUrl
  }
}

export function getAllPhotos() {
  return openDatabase().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readonly')
    const store = transaction.objectStore(STORE)
    const keys = store.getAllKeys()
    const values = store.getAll()
    transaction.oncomplete = () => resolve(keys.result.map((key, index) => ({
      id: String(key),
      dataUrl: values.result[index],
    })).filter(photo => typeof photo.dataUrl === 'string'))
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  }))
}

export function replacePhotos(photos) {
  cache.clear()
  version.value++
  return withStore('readwrite', store => {
    store.clear()
    for (const photo of photos) store.put(photo.dataUrl, photo.id)
  })
}

export function deletePhoto(value) {
  if (typeof value !== 'string' || !value.startsWith('idb:')) return
  cache.delete(value)
  version.value++
  void withStore('readwrite', store => store.delete(value.slice(4))).catch(() => {})
}

export function clearPhotos() {
  cache.clear()
  version.value++
  return withStore('readwrite', store => store.clear()).catch(() => {})
}

function load(value) {
  cache.set(value, '')
  void withStore('readonly', store => store.get(value.slice(4))).then(data => {
    cache.set(value, typeof data === 'string' ? data : '')
  }).catch(() => {
    cache.set(value, '')
  }).finally(() => { version.value++ })
}

// 同步返回可用的图片地址，读取完成后自动触发一次重新渲染。
export function photoUrl(value) {
  void version.value
  if (!value) return ''
  if (!value.startsWith('idb:')) return value
  if (cache.has(value)) return cache.get(value) || PENDING
  load(value)
  return PENDING
}

// 原始示例记录（含旧版本已保存的副本）回退到内置图片。
export function lostPhotos(record) {
  const [item, location] = examples.get(record?.id) ?? []
  return {
    item: record?.itemImage || record?.image || (item ? folder + item : ''),
    location: record?.locationImage || (location ? folder + location : ''),
  }
}
