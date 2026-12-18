import { computed } from 'vue'
import { currentUser, addAlert } from './session.js'
import { newId, normalizeList, textValue, timestampValue, useStoredState } from './storage.js'
import { deletePhoto } from './lostPhotos.js'

export const sections = {
  errands: { title: '校园跑腿', description: '发布代取、代买、代送任务，和同学互相帮忙。', post: '发布跑腿', categories: ['代取快递', '代买', '代送', '其他'] },
  lost: { title: '失物招领', description: '发布丢失或拾到的物品，联系对方认领。', post: '发布信息', categories: ['证件卡片', '电子设备', '学习用品', '生活用品', '其他'] },
  questions: { title: '校园问答', description: '关于学习与校园生活的问题，可以在这里问问同学。', post: '我要提问', categories: ['学习交流', '校园生活', '校园设施', '选课考试', '其他'] },
}
export const orderStatus = { open: '待接单', accepted: '进行中', delivered: '待确认', completed: '已完成', cancelled: '已取消' }
export const lostStatus = { open: '待认领', requested: '认领待确认', completed: '已归还' }
export const claimStatus = { pending: '待确认', approved: '已确认', rejected: '未通过', withdrawn: '已撤回' }
const base = Date.now()
const seed = (id, author, title, category, description, fields = {}, hours = 2) => ({ id, author, title, category, description, at: base - 3600000 * hours, ...fields })
const order = (reward, pickup, dropoff) => ({ reward, pickup, dropoff, status: 'open', runner: '', chat: [], reviews: {} })
const item = (kind, place, hours) => ({ kind, place, eventAt: new Date(base - hours * 3600000).toISOString(), itemImage: '', locationImage: '', claims: [], status: 'open' })
const answer = (id, author, text) => ({ id, author, text, at: base - 3600000 })

function hasStatus(map, value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(map, value)
}

function amount(value) {
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : 0
}

function normalizeChat(value) {
  return Array.isArray(value) ? value.filter(item => item && typeof item === 'object').map(item => ({
    id: textValue(item.id, newId()),
    author: textValue(item.author),
    text: textValue(item.text),
    at: timestampValue(item.at),
  })) : []
}

function normalizeReviews(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value)
    .filter(([, review]) => review && typeof review === 'object' && [1, 2, 3, 4, 5].includes(Number(review.score)))
    .map(([id, review]) => [id, { score: Number(review.score), text: textValue(review.text) }]))
}

function normalizeErrand(value) {
  return {
    id: textValue(value.id, newId()),
    author: textValue(value.author),
    title: textValue(value.title, '未命名跑腿'),
    category: textValue(value.category, '其他'),
    description: textValue(value.description),
    at: timestampValue(value.at),
    reward: amount(value.reward),
    pickup: textValue(value.pickup),
    dropoff: textValue(value.dropoff),
    status: hasStatus(orderStatus, value.status) ? value.status : 'open',
    runner: textValue(value.runner),
    chat: normalizeChat(value.chat),
    reviews: normalizeReviews(value.reviews),
  }
}

function normalizeClaims(value, legacyClaim, fallbackAt) {
  const source = Array.isArray(value) ? value : legacyClaim ? [legacyClaim] : []
  const claims = source.filter(item => item && typeof item === 'object').map(item => ({
    user: textValue(item.user),
    text: textValue(item.text),
    at: timestampValue(item.at, fallbackAt),
    status: hasStatus(claimStatus, item.status) ? item.status : 'pending',
  })).filter(item => item.user)
  return claims.filter((item, index) => claims.findIndex(claim => claim.user === item.user) === index)
}

function normalizeLost(value) {
  const at = timestampValue(value.at)
  const status = hasStatus(lostStatus, value.status) ? value.status : 'open'
  const legacyClaim = value.claim && typeof value.claim === 'object' && textValue(value.claim.user)
    ? { ...value.claim, at, status: status === 'completed' ? 'approved' : 'pending' }
    : null
  const claims = normalizeClaims(value.claims, legacyClaim, at)
  return {
    id: textValue(value.id, newId()),
    author: textValue(value.author),
    title: textValue(value.title, '未命名记录'),
    category: textValue(value.category, '其他'),
    description: textValue(value.description),
    at,
    kind: value.kind === '失物' ? '失物' : '拾物',
    place: textValue(value.place),
    eventAt: typeof value.eventAt === 'string' && Number.isFinite(Date.parse(value.eventAt)) ? value.eventAt : new Date(at).toISOString(),
    itemImage: textValue(value.itemImage) || textValue(value.image),
    locationImage: textValue(value.locationImage),
    status: status === 'completed' || claims.some(item => item.status === 'approved') ? 'completed' : claims.some(item => item.status === 'pending') ? 'requested' : 'open',
    claims,
  }
}

function normalizeQuestion(value) {
  const answers = Array.isArray(value.answers) ? value.answers.filter(item => item && typeof item === 'object').map(item => ({
    id: textValue(item.id, newId()),
    author: textValue(item.author),
    text: textValue(item.text),
    at: timestampValue(item.at),
  })) : []
  return {
    id: textValue(value.id, newId()),
    author: textValue(value.author),
    title: textValue(value.title, '未命名提问'),
    category: textValue(value.category, '其他'),
    description: textValue(value.description),
    at: timestampValue(value.at),
    answers,
    best: answers.some(item => item.id === value.best) ? value.best : '',
  }
}

const normalizeErrands = value => normalizeList(value, normalizeErrand)
const normalizeLostRecords = value => normalizeList(value, normalizeLost)
const normalizeQuestions = value => normalizeList(value, normalizeQuestion)

export const records = {
  errands: useStoredState('errands', () => [
    seed('parcel', 'chen', '帮忙取一个小件快递', '代取快递', '快递不重，接单后我会在站内发取件码。送到宿舍楼下即可。', order(5, '北门菜鸟驿站', '兰苑 3 栋'), 1),
    seed('coffee', 'lin', '帮忙带一杯热拿铁', '代买', '要中杯，无糖。请聊天确认后再购买。', order(6, '图书馆一楼咖啡吧', '信息楼 A302'), 2),
    seed('books', 'chen', '代送两本复习资料', '代送', '资料已打包，送到教学楼大厅即可。', order(4, '文印中心', '教学楼 B 座'), 7),
  ], normalizeErrands),
  lost: useStoredState('lost', () => [
    seed('campus-card', 'chen', '图书馆拾到一张校园卡', '证件卡片', '校园卡装在绿色卡套里。申请认领时请描述卡套上的挂饰。', item('拾物', '图书馆二楼自习区', 2), 1),
    seed('umbrella', 'lin', '寻找一把深蓝色折叠伞', '生活用品', '伞柄上有一个白色星星贴纸，可能落在食堂靠窗座位。', item('失物', '第一食堂二楼', 24), 4),
    seed('notebook', 'chen', '教学楼拾到一本线圈笔记本', '学习用品', '封面是原木色，第一页写着课程名。', item('拾物', '教学楼 A203', 8), 6),
  ], normalizeLostRecords),
  questions: useStoredState('questions', () => [
    seed('study-spot', 'chen', '期末复习期间，哪里适合安静自习？', '校园设施', '想找一个晚上开放、有插座的地方，请问大家有什么推荐？', { answers: [answer('a1', 'lin', '图书馆三楼东侧有带插座的座位，建议提前预约。')], best: '' }, 2),
    seed('electives', 'lin', '下学期通识选修课怎么选？', '选课考试', '想选人文类的课程，欢迎分享上课体验。', { answers: [], best: '' }, 6),
    seed('volunteer', 'chen', '周末志愿活动在哪里报名？', '校园生活', '想参加校内志愿活动，有同学知道报名渠道吗？', { answers: [answer('a2','lin','可以去学生活动中心一楼服务台查看本周招募公告。')], best: 'a2' }, 16),
  ], normalizeQuestions),
}

const uid = computed(() => currentUser.value.id)
export function createRecord(section, title, category, description, fields) {
  const record = { id: newId(), author: uid.value, title, category, description, at: Date.now(), ...fields }
  records[section].value.unshift(record)
  return record.id
}

export function canEditRecord(section, record) {
  if (!record || record.author !== uid.value) return false
  if (section === 'errands') return record.status === 'open'
  if (section === 'lost') return record.status !== 'completed'
  return true
}

export function updateRecord(section, id, title, category, description, fields) {
  const record = records[section].value.find(item => item.id === id)
  if (!canEditRecord(section, record)) return false
  Object.assign(record, { title, category, description, ...fields })
  return true
}

export function deleteRecord(section, record) {
  if (!record || record.author !== uid.value) return false
  if (section === 'errands' && !['open', 'cancelled'].includes(record.status)) return false
  records[section].value = records[section].value.filter(item => item.id !== record.id)
  if (section === 'lost') {
    deletePhoto(record.itemImage)
    deletePhoto(record.locationImage)
  }
  return true
}

export function acceptOrder(record) {
  if (record.status !== 'open' || record.author === uid.value) return false
  record.runner = uid.value
  record.status = 'accepted'
  addAlert(`你的跑腿已被接单 · ${record.title}`, record.author, `/errands/${record.id}`)
  return true
}

export function cancelOrder(record) {
  if (record.author !== uid.value || !['open', 'accepted'].includes(record.status)) return false
  record.status = 'cancelled'
  if (record.runner) addAlert(`跑腿订单已取消 · ${record.title}`, record.runner, `/errands/${record.id}`)
  return true
}

export function abandonOrder(record) {
  if (record.status !== 'accepted' || record.runner !== uid.value) return false
  record.status = 'open'
  record.runner = ''
  record.chat = []
  addAlert(`接单人已放弃，订单重新开放 · ${record.title}`, record.author, `/errands/${record.id}`)
  return true
}

export function deliverOrder(record) {
  if (record.status !== 'accepted' || record.runner !== uid.value) return false
  record.status = 'delivered'
  addAlert(`请确认送达 · ${record.title}`, record.author, `/errands/${record.id}`)
  return true
}

export function confirmOrder(record) {
  if (record.status !== 'delivered' || record.author !== uid.value) return false
  record.status = 'completed'
  addAlert(`跑腿已确认送达 · ${record.title}`, record.runner, `/errands/${record.id}`)
  return true
}

export function isOrderParty(record) {
  return !!record.runner && [record.author, record.runner].includes(uid.value)
}

export function sendOrderMessage(record, text) {
  if (!isOrderParty(record) || !text.trim()) return false
  record.chat.push({ id: newId(), author: uid.value, text: text.trim(), at: Date.now() })
  addAlert(`收到跑腿消息 · ${record.title}`, record.author === uid.value ? record.runner : record.author, `/errands/${record.id}`)
  return true
}

export function reviewOrder(record, score, text) {
  if (!isOrderParty(record) || record.status !== 'completed' || record.reviews[uid.value] || ![1,2,3,4,5].includes(score)) return false
  record.reviews[uid.value] = { score, text: text.trim() }
  return true
}

export function requestClaim(record, text) {
  if (record.status === 'completed' || record.author === uid.value || !text.trim()) return false
  if (record.claims.some(item => item.user === uid.value && item.status === 'pending')) return false
  record.claims = record.claims.filter(item => item.user !== uid.value)
  record.claims.push({ user: uid.value, text: text.trim(), at: Date.now(), status: 'pending' })
  record.status = 'requested'
  addAlert(`收到认领请求 · ${record.title}`, record.author, `/lost/${record.id}`)
  return true
}

export function withdrawClaim(record) {
  const claim = record.claims.find(item => item.user === uid.value && item.status === 'pending')
  if (!claim) return false
  claim.status = 'withdrawn'
  record.status = record.claims.some(item => item.status === 'pending') ? 'requested' : 'open'
  addAlert(`认领申请已撤回 · ${record.title}`, record.author, `/lost/${record.id}`)
  return true
}

export function decideClaim(record, user, approved) {
  const claim = record.claims.find(item => item.user === user && item.status === 'pending')
  if (record.author !== uid.value || record.status !== 'requested' || !claim) return false
  if (approved) {
    for (const item of record.claims.filter(item => item.status === 'pending')) {
      item.status = item === claim ? 'approved' : 'rejected'
      addAlert(`${item === claim ? '认领已确认' : '认领未通过'} · ${record.title}`, item.user, `/lost/${record.id}`)
    }
    record.status = 'completed'
  } else {
    claim.status = 'rejected'
    record.status = record.claims.some(item => item.status === 'pending') ? 'requested' : 'open'
    addAlert(`认领未通过 · ${record.title}`, claim.user, `/lost/${record.id}`)
  }
  return true
}

export function replyTo(record, text) {
  if (!text.trim()) return false
  record.answers.push({ id: newId(), author: uid.value, text: text.trim(), at: Date.now() })
  if (record.author !== uid.value) addAlert(`你的提问有新回答 · ${record.title}`, record.author, `/questions/${record.id}`)
  return true
}

export function acceptAnswer(record, id) {
  const answer = record.answers.find(item => item.id === id)
  if (record.author !== uid.value || record.best || !answer || answer.author === record.author) return false
  record.best = id
  addAlert(`你的回答被采纳 · ${record.title}`, answer.author, `/questions/${record.id}`)
  return true
}
