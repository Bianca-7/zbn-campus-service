import { computed } from 'vue'
import { currentUser } from './session.js'
import { useStoredState } from './storage.js'

export const noticeCategories = ['全部公告', '教务通知', '校园活动', '生活服务', '图书馆']
export const notices = [
  { id: 'final-exam', type: '教务通知', title: '关于期末考试安排及考场查询的通知', day: '2026-12-14', office: '教务处', tone: 'blue', text: '本学期期末考试将于 2026 年 12 月 28 日起分批进行。请同学们在教务系统的「考试安排」中核对考试时间、地点和座位号。\n\n考试当天请携带校园卡或有效身份证件，并提前 15 分钟入场。如有课程冲突或信息有误，请联系所在学院教务办公室。' },
  { id: 'reading-room', type: '图书馆', title: '图书馆延长开放时间，助力期末复习', day: '2026-12-12', office: '图书馆', tone: 'green', text: '12 月 14 日至 12 月 27 日，图书馆一至三楼自习区开放时段调整为 07:30–23:00，借阅服务时间保持日常安排。\n\n请按需预约座位，离开时及时释放。夜间请通过图书馆东门离馆。' },
  { id: 'winter-market', type: '校园活动', title: '冬日校园市集摊位开始报名', day: '2026-12-10', office: '校团委', tone: 'amber', text: '冬日校园市集将于 12 月 19 日在校园中心广场举行。欢迎同学携带闲置书籍、文创和手工制品参与。\n\n请于 12 月 16 日前到学生活动中心服务台报名。申请时请说明摊位内容及用电需求。' },
  { id: 'shuttle', type: '生活服务', title: '周末校车临时停靠点调整', day: '2026-12-09', office: '后勤服务中心', tone: 'plum', text: '因南门道路维护，本周末校车的南门站临时调整至体育馆东侧。发车时间保持不变，请根据现场指示标识候车。' },
  { id: 'lab-hours', type: '教务通知', title: '开放实验室预约时段更新', day: '2026-12-08', office: '实验教学中心', tone: 'blue', text: '信息楼开放实验室新增工作日 18:30–20:30 的预约时段。请携带校园卡签到，离场时整理设备。' },
]

function normalizeReaderState(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid notices')
  return Object.fromEntries(Object.entries(value)
    .filter(([, state]) => state && typeof state === 'object' && !Array.isArray(state))
    .map(([userId, state]) => [userId, {
      read: Array.isArray(state.read) ? state.read.filter(id => typeof id === 'string') : [],
      favorites: Array.isArray(state.favorites) ? state.favorites.filter(id => typeof id === 'string') : [],
    }]))
}

const readerState = useStoredState('notices', () => ({}), normalizeReaderState)
const empty = { read: [], favorites: [] }
export const noticeState = computed(() => readerState.value[currentUser.value.id] ?? empty)
export const unreadNoticeCount = computed(() => notices.filter(item => !noticeState.value.read.includes(item.id)).length)

export function toggleNoticeFlag(key, id, enabled) {
  const state = readerState.value[currentUser.value.id] ??= { read: [], favorites: [] }
  const values = state[key]
  if (enabled && !values.includes(id)) state[key] = [...values, id]
  if (!enabled) state[key] = values.filter(item => item !== id)
}
