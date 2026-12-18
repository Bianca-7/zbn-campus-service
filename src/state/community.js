import { computed, nextTick } from 'vue'
import { currentUser, addAlert } from './session.js'
import { newId, normalizeList, STORAGE_PREFIX, textValue, timestampValue, useStoredState, WRITE_LOCK } from './storage.js'
import { deletePhoto } from './lostPhotos.js'
import { balanceOf, recordTransaction, refreshWallet, transactions } from './wallet.js'

export const sections = {
  errands: { title: '校园跑腿', description: '发布代取、代买、代送任务，和同学互相帮忙。', post: '发布跑腿', categories: ['代取快递', '代买', '代送', '其他'] },
  lost: { title: '失物招领', description: '发布丢失或拾到的物品，联系对方认领。', post: '发布信息', categories: ['证件卡片', '电子设备', '学习用品', '生活用品', '其他'] },
  questions: { title: '校园问答', description: '关于学习与校园生活的问题，可以在这里问问同学。', post: '我要提问', categories: ['学习交流', '校园生活', '校园设施', '选课考试', '其他'] },
}
export const orderStatus = { open: '待接单', accepted: '进行中', delivered: '待确认', completed: '已完成', cancelled: '已取消' }
export const lostStatus = { open: '待认领', requested: '认领待确认', completed: '已归还' }
export const claimStatus = { pending: '待确认', approved: '已确认', rejected: '未通过', withdrawn: '已撤回' }
export const escrowStatus = { held: '酬谢托管中', released: '已结算给接单人', refunded: '已退回发布者' }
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

function normalizeEscrow(value) {
  if (!value || typeof value !== 'object') return null
  const total = amount(value.amount)
  if (total <= 0) return null
  return {
    amount: total,
    status: hasStatus(escrowStatus, value.status) ? value.status : 'held',
    at: timestampValue(value.at),
  }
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
    escrow: normalizeEscrow(value.escrow),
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
const storeKeys = { errands: 'errands', lost: 'lost', questions: 'questions' }
const normalizers = { errands: normalizeErrands, lost: normalizeLostRecords, questions: normalizeQuestions }

async function refreshRecordState(section) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${storeKeys[section]}`)
    if (raw !== null) records[section].value = normalizers[section](JSON.parse(raw))
    await nextTick()
    return true
  } catch {
    return false
  }
}

// 同一浏览器的多个标签页通过 Web Locks 串行执行状态迁移，并在锁内重新读取最新记录。
async function withRecordLock(section, action) {
  const run = async () => {
    if (!await refreshRecordState(section)) return false
    const pendingAlerts = []
    const changed = action((...args) => pendingAlerts.push(args))
    const expected = JSON.stringify(records[section].value)
    await nextTick()
    if (!changed) return false
    let saved = false
    try {
      saved = localStorage.getItem(`${STORAGE_PREFIX}${storeKeys[section]}`) === expected
    } catch {
      return false
    }
    if (saved) for (const args of pendingAlerts) addAlert(...args)
    return saved
  }
  if (globalThis.navigator?.locks?.request) return navigator.locks.request(WRITE_LOCK, run)
  return run()
}

function heldEscrow(record) {
  return record?.escrow?.status === 'held' ? record.escrow.amount : 0
}

// 跑腿记录与钱包流水必须同时生效：任一写入失败时恢复两个存储到操作前的状态。
async function withPayment(action) {
  const run = async () => {
    if (!await refreshRecordState('errands') || !refreshWallet()) return false
    const previousRecords = JSON.stringify(records.errands.value)
    const previousWallet = JSON.stringify(transactions.value)
    const pendingAlerts = []
    const changed = action((...args) => pendingAlerts.push(args))
    if (!changed) return false
    const expectedRecords = JSON.stringify(records.errands.value)
    const expectedWallet = JSON.stringify(transactions.value)
    await nextTick()
    let saved = false
    try {
      saved = localStorage.getItem(`${STORAGE_PREFIX}errands`) === expectedRecords
        && localStorage.getItem(`${STORAGE_PREFIX}wallet`) === expectedWallet
    } catch {
      saved = false
    }
    if (!saved) {
      try {
        records.errands.value = JSON.parse(previousRecords)
        transactions.value = JSON.parse(previousWallet)
        localStorage.setItem(`${STORAGE_PREFIX}errands`, previousRecords)
        localStorage.setItem(`${STORAGE_PREFIX}wallet`, previousWallet)
      } catch {
        return false
      }
      return false
    }
    for (const args of pendingAlerts) addAlert(...args)
    return true
  }
  if (globalThis.navigator?.locks?.request) return navigator.locks.request(WRITE_LOCK, run)
  return run()
}

export function createRecord(section, title, category, description, fields) {
  const record = { id: newId(), author: uid.value, title, category, description, at: Date.now(), ...fields }
  records[section].value.unshift(record)
  return record.id
}

export async function createErrand(title, category, description, fields) {
  const reward = Math.round(Number(fields.reward) * 100) / 100
  if (!Number.isFinite(reward) || reward < 0 || reward > 1000) throw new Error('请填写 0–1000 元之间的酬谢金额。')
  const id = newId()
  const saved = await withPayment(() => {
    if (reward > balanceOf(uid.value)) throw new Error(`钱包余额不足，当前余额 ${balanceOf(uid.value).toFixed(2)} 元，请先到我的钱包充值。`)
    records.errands.value.unshift({
      id,
      author: uid.value,
      title,
      category,
      description,
      at: Date.now(),
      ...fields,
      reward,
      status: 'open',
      runner: '',
      chat: [],
      reviews: {},
      escrow: reward > 0 ? { amount: reward, status: 'held', at: Date.now() } : null,
    })
    if (reward > 0) recordTransaction(uid.value, 'escrow', -reward, `托管跑腿酬谢 · ${title}`, { orderId: id })
    return true
  })
  if (!saved) throw new Error('发布未能保存，请检查浏览器存储权限或空间。')
  return id
}

export async function updateErrand(id, title, category, description, fields) {
  const reward = Math.round(Number(fields.reward) * 100) / 100
  if (!Number.isFinite(reward) || reward < 0 || reward > 1000) throw new Error('请填写 0–1000 元之间的酬谢金额。')
  const saved = await withPayment(() => {
    const latest = records.errands.value.find(item => item.id === id)
    if (!canEditRecord('errands', latest)) return false
    const delta = Math.round((reward - heldEscrow(latest)) * 100) / 100
    if (delta > 0 && delta > balanceOf(uid.value)) throw new Error(`钱包余额不足，无法把酬谢提高到 ${reward.toFixed(2)} 元。`)
    Object.assign(latest, { title, category, description, ...fields, reward })
    if (delta !== 0) {
      if (delta > 0) recordTransaction(uid.value, 'escrow', -delta, `补托管跑腿酬谢 · ${title}`, { orderId: id })
      else recordTransaction(uid.value, 'refund', -delta, `下调酬谢退款 · ${title}`, { orderId: id })
      latest.escrow = reward > 0 ? { amount: reward, status: 'held', at: latest.escrow?.at ?? Date.now() } : null
    }
    return true
  })
  if (!saved) throw new Error('当前身份或记录状态不可编辑，修改未保存。')
}

export function canEditRecord(section, record) {
  if (!record || record.author !== uid.value) return false
  if (section === 'errands') return record.status === 'open'
  if (section === 'lost') return record.status !== 'completed'
  return true
}

export async function updateRecord(section, id, title, category, description, fields) {
  return withRecordLock(section, () => {
    const record = records[section].value.find(item => item.id === id)
    if (!canEditRecord(section, record)) return false
    Object.assign(record, { title, category, description, ...fields })
    return true
  })
}

export async function deleteRecord(section, record) {
  if (section === 'errands') {
    return withPayment(() => {
      const latest = records.errands.value.find(item => item.id === record?.id)
      if (!latest || latest.author !== uid.value || !['open', 'cancelled'].includes(latest.status)) return false
      const held = heldEscrow(latest)
      if (held > 0) recordTransaction(latest.author, 'refund', held, `删除跑腿退回酬谢 · ${latest.title}`, { orderId: latest.id })
      records.errands.value = records.errands.value.filter(item => item.id !== latest.id)
      return true
    })
  }
  return withRecordLock(section, () => {
    const latest = record && records[section].value.find(item => item.id === record.id)
    if (!latest || latest.author !== uid.value) return false
    records[section].value = records[section].value.filter(item => item.id !== latest.id)
    if (section === 'lost') {
      deletePhoto(latest.itemImage)
      deletePhoto(latest.locationImage)
    }
    return true
  })
}

export async function acceptOrder(record) {
  return withRecordLock('errands', emitAlert => {
    const latest = records.errands.value.find(item => item.id === record.id)
    if (!latest || latest.status !== 'open' || latest.author === uid.value) return false
    latest.runner = uid.value
    latest.status = 'accepted'
    emitAlert(`你的跑腿已被接单 · ${latest.title}`, latest.author, `/errands/${latest.id}`)
    return true
  })
}

export async function cancelOrder(record) {
  return withPayment(emitAlert => {
    const latest = records.errands.value.find(item => item.id === record.id)
    if (!latest || latest.author !== uid.value || !['open', 'accepted'].includes(latest.status)) return false
    latest.status = 'cancelled'
    const held = heldEscrow(latest)
    if (held > 0) {
      latest.escrow = { ...latest.escrow, status: 'refunded' }
      recordTransaction(latest.author, 'refund', held, `跑腿取消退款 · ${latest.title}`, { orderId: latest.id })
    }
    if (latest.runner) emitAlert(`跑腿订单已取消 · ${latest.title}`, latest.runner, `/errands/${latest.id}`)
    return true
  })
}

export async function abandonOrder(record) {
  return withRecordLock('errands', emitAlert => {
    const latest = records.errands.value.find(item => item.id === record.id)
    if (!latest || latest.status !== 'accepted' || latest.runner !== uid.value) return false
    latest.status = 'open'
    latest.runner = ''
    latest.chat = []
    emitAlert(`接单人已放弃，订单重新开放 · ${latest.title}`, latest.author, `/errands/${latest.id}`)
    return true
  })
}

export async function deliverOrder(record) {
  return withRecordLock('errands', emitAlert => {
    const latest = records.errands.value.find(item => item.id === record.id)
    if (!latest || latest.status !== 'accepted' || latest.runner !== uid.value) return false
    latest.status = 'delivered'
    emitAlert(`请确认送达 · ${latest.title}`, latest.author, `/errands/${latest.id}`)
    return true
  })
}

export async function confirmOrder(record) {
  return withPayment(emitAlert => {
    const latest = records.errands.value.find(item => item.id === record.id)
    if (!latest || latest.status !== 'delivered' || latest.author !== uid.value || !latest.runner) return false
    latest.status = 'completed'
    const held = heldEscrow(latest)
    if (held > 0) {
      latest.escrow = { ...latest.escrow, status: 'released' }
      recordTransaction(latest.runner, 'release', held, `跑腿酬谢到账 · ${latest.title}`, { orderId: latest.id })
      emitAlert(`收到跑腿酬谢 ¥${held.toFixed(2)} · ${latest.title}`, latest.runner, `/errands/${latest.id}`)
    }
    emitAlert(`跑腿已确认送达 · ${latest.title}`, latest.runner, `/errands/${latest.id}`)
    return true
  })
}

export function isOrderParty(record) {
  return !!record.runner && [record.author, record.runner].includes(uid.value)
}

export async function sendOrderMessage(record, text) {
  return withRecordLock('errands', emitAlert => {
    const latest = records.errands.value.find(item => item.id === record.id)
    if (!latest || !isOrderParty(latest) || !text.trim()) return false
    latest.chat.push({ id: newId(), author: uid.value, text: text.trim(), at: Date.now() })
    emitAlert(`收到跑腿消息 · ${latest.title}`, latest.author === uid.value ? latest.runner : latest.author, `/errands/${latest.id}`)
    return true
  })
}

export async function reviewOrder(record, score, text) {
  return withRecordLock('errands', emitAlert => {
    const latest = records.errands.value.find(item => item.id === record.id)
    if (!latest || !isOrderParty(latest) || latest.status !== 'completed' || latest.reviews[uid.value] || ![1,2,3,4,5].includes(score)) return false
    latest.reviews[uid.value] = { score, text: text.trim() }
    return true
  })
}

export async function requestClaim(record, text) {
  return withRecordLock('lost', emitAlert => {
    const latest = records.lost.value.find(item => item.id === record.id)
    if (!latest || latest.status === 'completed' || latest.author === uid.value || !text.trim()) return false
    if (latest.claims.some(item => item.user === uid.value && item.status === 'pending')) return false
    latest.claims = latest.claims.filter(item => item.user !== uid.value)
    latest.claims.push({ user: uid.value, text: text.trim(), at: Date.now(), status: 'pending' })
    latest.status = 'requested'
    emitAlert(`收到认领请求 · ${latest.title}`, latest.author, `/lost/${latest.id}`)
    return true
  })
}

export async function withdrawClaim(record) {
  return withRecordLock('lost', emitAlert => {
    const latest = records.lost.value.find(item => item.id === record.id)
    const claim = latest?.claims.find(item => item.user === uid.value && item.status === 'pending')
    if (!latest || !claim) return false
    claim.status = 'withdrawn'
    latest.status = latest.claims.some(item => item.status === 'pending') ? 'requested' : 'open'
    emitAlert(`认领申请已撤回 · ${latest.title}`, latest.author, `/lost/${latest.id}`)
    return true
  })
}

export async function decideClaim(record, user, approved) {
  return withRecordLock('lost', emitAlert => {
    const latest = records.lost.value.find(item => item.id === record.id)
    const claim = latest?.claims.find(item => item.user === user && item.status === 'pending')
    if (!latest || latest.author !== uid.value || latest.status !== 'requested' || !claim) return false
    if (approved) {
      for (const item of latest.claims.filter(item => item.status === 'pending')) {
        item.status = item === claim ? 'approved' : 'rejected'
        emitAlert(`${item === claim ? '认领已确认' : '认领未通过'} · ${latest.title}`, item.user, `/lost/${latest.id}`)
      }
      latest.status = 'completed'
    } else {
      claim.status = 'rejected'
      latest.status = latest.claims.some(item => item.status === 'pending') ? 'requested' : 'open'
      emitAlert(`认领未通过 · ${latest.title}`, claim.user, `/lost/${latest.id}`)
    }
    return true
  })
}

export async function replyTo(record, text) {
  return withRecordLock('questions', emitAlert => {
    const latest = records.questions.value.find(item => item.id === record.id)
    if (!latest || !text.trim()) return false
    latest.answers.push({ id: newId(), author: uid.value, text: text.trim(), at: Date.now() })
    if (latest.author !== uid.value) emitAlert(`你的提问有新回答 · ${latest.title}`, latest.author, `/questions/${latest.id}`)
    return true
  })
}

export async function acceptAnswer(record, id) {
  return withRecordLock('questions', emitAlert => {
    const latest = records.questions.value.find(item => item.id === record.id)
    const answer = latest?.answers.find(item => item.id === id)
    if (!latest || latest.author !== uid.value || latest.best || !answer || answer.author === latest.author) return false
    latest.best = id
    emitAlert(`你的回答被采纳 · ${latest.title}`, answer.author, `/questions/${latest.id}`)
    return true
  })
}
