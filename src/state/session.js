import { computed, nextTick, ref } from 'vue'
import { newId, normalizeList, STORAGE_PREFIX, textValue, timestampValue, useStoredState } from './storage.js'

export const users = [
  { id: 'lin', name: '林同学', initial: '林', color: '#dceee0' },
  { id: 'chen', name: '陈同学', initial: '陈', color: '#e2ecf7' },
]

const PASSWORD_ITERATIONS = 210000
const MIN_PASSWORD_ITERATIONS = 10000
const MAX_PASSWORD_ITERATIONS = 1000000

function normalizeAccount(value) {
  const id = textValue(value.id)
  const account = textValue(value.account)
  const salt = textValue(value.salt)
  const passwordHash = textValue(value.passwordHash)
  if (!id || !account || !salt || !passwordHash) return null
  return {
    id,
    account,
    name: textValue(value.name, account),
    college: textValue(value.college),
    salt,
    passwordHash,
    iterations: Number.isInteger(value.iterations) && value.iterations > 0
      ? Math.min(MAX_PASSWORD_ITERATIONS, Math.max(MIN_PASSWORD_ITERATIONS, value.iterations))
      : PASSWORD_ITERATIONS,
  }
}

function normalizeAccounts(value) {
  const accounts = normalizeList(value, normalizeAccount).filter(Boolean)
  if (value.length > 0 && accounts.length === 0) throw new Error('invalid accounts')
  return accounts
}

function normalizeIdentity(value) {
  return typeof value === 'string' ? value : ''
}

function normalizeSessionActive(value) {
  return value === true
}

function normalizeAlert(value) {
  return {
    id: textValue(value.id, newId()),
    message: textValue(value.message, '校园提醒'),
    to: textValue(value.to),
    href: textValue(value.href, '/'),
    time: timestampValue(value.time),
    read: value.read === true,
  }
}

function normalizeAlerts(value) {
  return normalizeList(value, normalizeAlert)
}

const registeredAccounts = useStoredState('accounts', () => [], normalizeAccounts)
const activeId = useStoredState('identity', () => users[0].id, normalizeIdentity)
const sessionActive = useStoredState('session-active', () => false, normalizeSessionActive)
export const isSignedIn = computed(() => sessionActive.value === true && Boolean(getUser(activeId.value)))
const accountColor = ['#e9e9fb', '#e6f3f5', '#f7e9eb', '#f1eddc']
export const accountUsers = computed(() => registeredAccounts.value.map((account, index) => ({
  id: account.id,
  name: account.name,
  initial: [...account.name][0] || '同',
  color: accountColor[index % accountColor.length],
  registered: true,
  account: account.account,
  college: account.college,
})))
export const currentUser = computed(() => getUser(activeId.value) ?? users[0])
export const alerts = useStoredState('alerts', () => [], normalizeAlerts)
export const toast = ref('')
let timer

export function getUser(id) { return [...users, ...accountUsers.value].find(user => user.id === id) }
export function userName(id) { return getUser(id)?.name ?? '校园同学' }

export function notify(message) {
  toast.value = message
  clearTimeout(timer)
  timer = setTimeout(() => { toast.value = '' }, 3600)
}

export function switchUser(id) {
  const user = users.find(item => item.id === id)
  if (!user || (id === activeId.value && isSignedIn.value)) return
  activeId.value = id
  sessionActive.value = true
  notify(`已切换到${user.name}`)
}

export function logoutAccount() {
  sessionActive.value = false
  activeId.value = users[0].id
  notify('已退出校园账户')
}

function cleanProfile(name, college) {
  const displayName = String(name).trim()
  const faculty = String(college).trim()
  if ([...displayName].length < 2 || [...displayName].length > 24) throw new Error('姓名须为 2–24 个字符。')
  if ([...faculty].length > 40) throw new Error('学院名称请控制在 40 个字符以内。')
  return { name: displayName, college: faculty }
}

function storedValue(key) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

async function confirmSession(id) {
  await nextTick()
  if (storedValue('identity') !== id || storedValue('session-active') !== true) {
    throw new Error('登录状态未能保存，请检查浏览器存储权限或空间。')
  }
}

export async function updateProfile({ name, college }) {
  const account = registeredAccounts.value.find(item => item.id === activeId.value)
  if (!account) throw new Error('请先登录本机账户。')
  Object.assign(account, cleanProfile(name, college))
  await nextTick()
  const saved = storedValue('accounts')?.find?.(item => item.id === activeId.value)
  if (!saved || saved.name !== account.name || saved.college !== account.college) {
    throw new Error('资料未能保存，请检查浏览器存储权限或空间。')
  }
}

const bytesToHex = bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('')

async function derivePassword(password, salt, iterations = PASSWORD_ITERATIONS) {
  if (!globalThis.crypto?.subtle) throw new Error('当前浏览器不支持安全的本地密码处理，请在 HTTPS 或手机 App 中打开。')
  const rounds = Math.min(MAX_PASSWORD_ITERATIONS, Math.max(MIN_PASSWORD_ITERATIONS, Math.trunc(Number(iterations)) || PASSWORD_ITERATIONS))
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256)
}

export async function registerAccount({ account, name, college, password }) {
  const normalized = String(account).trim().toLowerCase()
  if (!/^[a-z0-9_-]{4,24}$/.test(normalized)) throw new Error('校园账号须为 4–24 位英文字母、数字、下划线或连字符。')
  const profile = cleanProfile(name, college)
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) throw new Error('密码须为 8–72 个字符。')
  if (registeredAccounts.value.some(item => item.account === normalized)) throw new Error('此校园账号已经注册，请直接登录。')
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const passwordHash = bytesToHex(await derivePassword(password, salt))
  if (registeredAccounts.value.some(item => item.account === normalized)) throw new Error('此校园账号已经注册，请直接登录。')
  const id = newId()
  registeredAccounts.value.push({ id, account: normalized, ...profile, salt: btoa(String.fromCharCode(...salt)), passwordHash, iterations: PASSWORD_ITERATIONS })
  activeId.value = id
  sessionActive.value = true
  await confirmSession(id)
  const saved = storedValue('accounts')
  if (!Array.isArray(saved) || !saved.some(item => item.id === id && item.account === normalized && item.passwordHash === passwordHash)) {
    throw new Error('账户未能保存，请检查浏览器存储权限或空间。')
  }
}

export async function loginAccount({ account, password }) {
  const normalized = String(account).trim().toLowerCase()
  const match = registeredAccounts.value.find(item => item.account === normalized)
  if (!match) throw new Error('校园账号或密码不正确。')
  let candidate
  try {
    const salt = Uint8Array.from(atob(match.salt), character => character.charCodeAt(0))
    candidate = bytesToHex(await derivePassword(password, salt, match.iterations))
  } catch (error) {
    if (error.message.includes('当前浏览器')) throw error
    throw new Error('无法验证本机账户，请重试。')
  }
  if (candidate.length !== match.passwordHash.length) throw new Error('校园账号或密码不正确。')
  let diff = 0
  for (let index = 0; index < candidate.length; index++) diff |= candidate.charCodeAt(index) ^ match.passwordHash.charCodeAt(index)
  if (diff !== 0) throw new Error('校园账号或密码不正确。')
  activeId.value = match.id
  sessionActive.value = true
  await confirmSession(match.id)
  return match.id
}

export function addAlert(message, to = currentUser.value.id, href = '/schedule') {
  alerts.value.unshift({ id: newId(), message, to, href, time: Date.now(), read: false })
  alerts.value = alerts.value.slice(0, 80)
}