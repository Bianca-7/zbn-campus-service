import { STORAGE_PREFIX } from './storage.js'
import { getAllPhotos, replacePhotos } from './lostPhotos.js'

const FORMAT = 'zbn-campus-backup'
const VERSION = 1
const MAX_FILE_SIZE = 100 * 1024 * 1024
const IMAGE_DATA_URL = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i

function readEntries() {
  const entries = {}
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(STORAGE_PREFIX)) continue
    try {
      entries[key.slice(STORAGE_PREFIX.length)] = JSON.parse(localStorage.getItem(key))
    } catch {
      throw new Error('本机数据存在损坏，无法导出。请先清理异常数据。')
    }
  }
  return entries
}

function hasPhotoReferences(entries) {
  return Object.values(entries).some(value => JSON.stringify(value)?.includes('idb:'))
}

export async function createLocalBackup() {
  const entries = readEntries()
  let photos = []
  try {
    photos = await getAllPhotos()
  } catch {
    if (hasPhotoReferences(entries)) throw new Error('失物图片读取失败，备份未生成。请检查浏览器存储权限后重试。')
  }
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    entries,
    photos,
  }
}

export async function downloadLocalBackup() {
  const backup = await createLocalBackup()
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `掌上校园-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return { entries: Object.keys(backup.entries).length, photos: backup.photos.length }
}

function validateBackup(value) {
  if (!value || value.format !== FORMAT || value.version !== VERSION || !value.entries || typeof value.entries !== 'object' || Array.isArray(value.entries) || !Array.isArray(value.photos)) {
    throw new Error('这不是受支持的掌上校园备份文件。')
  }
  for (const [key, item] of Object.entries(value.entries)) {
    if (!/^[a-z0-9-]+$/.test(key) || item === undefined) throw new Error('备份文件包含无效数据。')
  }
  const photos = value.photos.map(photo => {
    if (!photo || typeof photo.id !== 'string' || !photo.id || photo.id.length > 200 || typeof photo.dataUrl !== 'string' || !IMAGE_DATA_URL.test(photo.dataUrl)) {
      throw new Error('备份文件包含无效图片。')
    }
    return { id: photo.id, dataUrl: photo.dataUrl }
  })
  return { entries: value.entries, photos }
}

function replaceRawEntries(entries) {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(STORAGE_PREFIX) && !entries.has(key)) localStorage.removeItem(key)
  }
  for (const [key, value] of entries) localStorage.setItem(key, value)
}

export async function restoreLocalBackup(file) {
  if (file.size > MAX_FILE_SIZE) throw new Error('备份文件超过 100 MB，无法导入。')
  let parsed
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error('备份文件不是有效的 JSON。')
  }
  const backup = validateBackup(parsed)
  const hasDatabase = Boolean(globalThis.indexedDB)
  if (!hasDatabase && backup.photos.length) throw new Error('当前浏览器无法恢复失物图片，请更换支持 IndexedDB 的浏览器。')

  const previousEntries = new Map()
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(STORAGE_PREFIX)) previousEntries.set(key, localStorage.getItem(key))
  }
  const previousPhotos = hasDatabase ? await getAllPhotos() : []
  const importedEntries = new Map(Object.entries(backup.entries).map(([key, value]) => [`${STORAGE_PREFIX}${key}`, JSON.stringify(value)]))

  try {
    if (hasDatabase) await replacePhotos(backup.photos)
    replaceRawEntries(importedEntries)
  } catch (error) {
    try {
      replaceRawEntries(previousEntries)
      if (hasDatabase) await replacePhotos(previousPhotos)
    } catch {
      throw new Error('导入失败，原数据恢复未完成。请不要继续修改数据，并立即导出当前备份。')
    }
    throw new Error(`导入失败，已恢复原数据。${error.message || '请稍后重试。'}`)
  }
  return { entries: importedEntries.size, photos: backup.photos.length }
}
