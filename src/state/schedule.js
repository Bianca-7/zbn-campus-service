import { computed, nextTick, ref } from 'vue'
import { LocalNotifications } from '@capacitor/local-notifications'
import { addAlert, currentUser, notify } from './session.js'
import { nativeDevice } from './device.js'
import { newId, localDate, normalizeList, STORAGE_PREFIX, textValue, useStoredState } from './storage.js'

export const weekdays = ['周一','周二','周三','周四','周五','周六','周日']
export const slots = [
  { start: '08:00', end: '09:35', label: '第 1–2 节' },
  { start: '10:05', end: '11:40', label: '第 3–4 节' },
  { start: '14:00', end: '15:35', label: '第 5–6 节' },
  { start: '16:05', end: '17:40', label: '第 7–8 节' },
  { start: '19:00', end: '20:35', label: '第 9–10 节' },
]
const WEEK_LIMIT = 30
const SYSTEM_CHANNEL = 'course-reminders'
const FOUR_WEEKS = 28 * 86400000
const courseTones = ['green', 'blue', 'plum', 'amber']

function normalizeTerm(value) {
  const start = textValue(value.start)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(Date.parse(`${start}T12:00:00`))) throw new Error('invalid term')
  return { start }
}

function clampWeek(value, fallback) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return fallback
  return Math.min(WEEK_LIMIT, Math.max(1, number))
}

function normalizeCourse(value) {
  const from = clampWeek(value.from, 1)
  const to = clampWeek(value.to, 20)
  const day = Number(value.day)
  const slot = Number(value.slot)
  return {
    id: textValue(value.id, newId()),
    user: textValue(value.user, 'lin'),
    name: textValue(value.name, '未命名课程'),
    place: textValue(value.place),
    teacher: textValue(value.teacher),
    day: Number.isInteger(day) && day >= 0 && day < weekdays.length ? day : 0,
    slot: Number.isInteger(slot) && slot >= 0 && slot < slots.length ? slot : 0,
    tone: courseTones.includes(value.tone) ? value.tone : 'green',
    from: Math.min(from, to),
    to: Math.max(from, to),
    reminder: value.reminder !== false,
  }
}

function normalizeCourses(value) {
  return normalizeList(value, normalizeCourse)
}

function normalizeReminders(value) {
  if (!Array.isArray(value)) throw new Error('invalid reminders')
  return value.filter(item => typeof item === 'string').slice(-200)
}

const today = new Date()
const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7 - 14)
export const term = useStoredState('term', () => ({ start: localDate(monday) }), normalizeTerm)
export const clock = ref(Date.now())
const seed = [
  ['Web 前端开发', '信息楼 A302', '张老师', 0, 1, 'green'],
  ['大学英语', '教学楼 B204', '陈老师', 0, 3, 'blue'],
  ['离散数学', '教学楼 B301', '刘老师', 1, 0, 'plum'],
  ['数据库原理', '信息楼 A206', '周老师', 1, 2, 'amber'],
  ['计算机网络', '信息楼 A301', '赵老师', 2, 1, 'blue'],
  ['体育与健康', '东操场', '王老师', 3, 2, 'green'],
  ['Web 前端开发实训', '实验楼 C402', '张老师', 4, 1, 'green'],
]
export const courses = useStoredState('courses', () => seed.map(([name, place, teacher, day, slot, tone], index) => ({
  id: `demo-${index}`, user: 'lin', name, place, teacher, day, slot, tone, from: 1, to: 20, reminder: true,
})), normalizeCourses)
export const myCourses = computed(() => courses.value.filter(course => course.user === currentUser.value.id))
const sent = useStoredState('course-reminders', () => [], normalizeReminders)
export const systemReminderStatus = ref(nativeDevice ? 'prompt' : 'unsupported')
let systemSignature = ''
let systemSyncPromise = null

function dayNumber(date) { return Date.parse(localDate(date)) / 86400000 }
export function weekOf(date) {
  const firstDay = Date.parse(term.value.start) / 86400000
  return Math.floor((dayNumber(date) - firstDay) / 7) + 1
}
export function weekDate(week, day) {
  const date = new Date(`${term.value.start}T12:00:00`)
  date.setDate(date.getDate() + (week - 1) * 7 + day)
  return date
}
export const academicWeek = computed(() => weekOf(new Date(clock.value)))
export function weekCourses(week) { return myCourses.value.filter(course => course.from <= week && course.to >= week) }
export function courseMoment(course, week, end = false) {
  const date = weekDate(week, course.day)
  const [hour, minute] = slots[course.slot][end ? 'end' : 'start'].split(':').map(Number)
  date.setHours(hour, minute, 0, 0)
  return date.getTime()
}
export const currentCourse = computed(() => weekCourses(academicWeek.value).find(course => clock.value >= courseMoment(course, academicWeek.value) && clock.value < courseMoment(course, academicWeek.value, true)))

export async function refreshSystemReminderStatus() {
  if (!nativeDevice) {
    systemReminderStatus.value = 'unsupported'
    return systemReminderStatus.value
  }
  try {
    const { display } = await LocalNotifications.checkPermissions()
    systemReminderStatus.value = display
  } catch (error) {
    console.error('[掌上校园] 检查系统通知权限失败：', error)
  }
  return systemReminderStatus.value
}

function notificationId(value) {
  let hash = 2166136261
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) % 2147483647 + 1
}

function systemNotifications(now) {
  const notifications = []
  const horizon = now + FOUR_WEEKS
  const currentWeek = weekOf(new Date(now))
  for (let week = currentWeek; week <= currentWeek + 4; week++) {
    for (const course of weekCourses(week)) {
      if (!course.reminder) continue
      const start = courseMoment(course, week)
      const at = start - 600000
      if (at <= now || at > horizon) continue
      notifications.push({
        id: notificationId(`${currentUser.value.id}/${course.id}/${start}`),
        title: '上课提醒',
        body: `${course.name}将于 10 分钟后开始 · ${course.place}`,
        schedule: { at: new Date(at), allowWhileIdle: true },
        channelId: SYSTEM_CHANNEL,
        extra: { channelId: SYSTEM_CHANNEL },
      })
    }
  }
  return notifications
}

async function syncSystemReminders(force = false) {
  if (!nativeDevice || systemReminderStatus.value !== 'granted') return
  if (systemSyncPromise) {
    await systemSyncPromise
    return syncSystemReminders(force)
  }
  const now = Date.now()
  const signature = JSON.stringify({
    user: currentUser.value.id,
    term: term.value.start,
    day: localDate(new Date(now)),
    courses: myCourses.value,
  })
  if (!force && signature === systemSignature) return
  systemSyncPromise = (async () => {
    try {
      await LocalNotifications.createChannel({
        id: SYSTEM_CHANNEL,
        name: '课程提醒',
        description: '上课前 10 分钟提醒',
        importance: 4,
      })
      const { notifications: pending } = await LocalNotifications.getPending()
      const previous = pending.filter(item => item.channelId === SYSTEM_CHANNEL || item.extra?.channelId === SYSTEM_CHANNEL)
      if (previous.length) await LocalNotifications.cancel({ notifications: previous.map(({ id }) => ({ id })) })
      const notifications = systemNotifications(now)
      if (notifications.length) await LocalNotifications.schedule({ notifications })
      systemSignature = signature
    } catch (error) {
      console.error('[掌上校园] 同步系统课表提醒失败：', error)
    }
  })()
  try {
    await systemSyncPromise
  } finally {
    systemSyncPromise = null
  }
}

export async function clearSystemReminders() {
  systemSignature = ''
  if (!nativeDevice) return
  try {
    const { notifications } = await LocalNotifications.getPending()
    const previous = notifications.filter(item => item.channelId === SYSTEM_CHANNEL || item.extra?.channelId === SYSTEM_CHANNEL)
    if (previous.length) await LocalNotifications.cancel({ notifications: previous.map(({ id }) => ({ id })) })
  } catch (error) {
    console.error('[掌上校园] 清理系统课表提醒失败：', error)
  }
}

export async function enableSystemReminders() {
  if (!nativeDevice) {
    systemReminderStatus.value = 'unsupported'
    return systemReminderStatus.value
  }
  try {
    const { display } = await LocalNotifications.requestPermissions()
    systemReminderStatus.value = display
    if (display === 'granted') await syncSystemReminders(true)
  } catch (error) {
    console.error('[掌上校园] 开启系统课表提醒失败：', error)
  }
  return systemReminderStatus.value
}

async function checkSystemReminders() {
  const status = await refreshSystemReminderStatus()
  if (status === 'granted') await syncSystemReminders()
}

export function checkReminders() {
  const now = clock.value = Date.now()
  const week = academicWeek.value
  for (const course of weekCourses(week)) {
    const start = courseMoment(course, week)
    const distance = start - now
    const key = `${course.user}:${course.id}:${start}`
    if (!course.reminder || distance > 600000 || now >= courseMoment(course, week, true) || sent.value.includes(key)) continue
    sent.value = [...sent.value.slice(-199), key]
    const message = distance <= 0 ? `${course.name}已开始 · ${course.place}` : `${course.name}即将开始 · ${course.place}`
    addAlert(message)
    notify(message)
  }
  if (nativeDevice) void checkSystemReminders()
}
