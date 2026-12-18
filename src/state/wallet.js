import { nextTick } from 'vue'
import { newId, normalizeList, STORAGE_PREFIX, textValue, timestampValue, useStoredState, WRITE_LOCK } from './storage.js'

// 本机演示钱包：余额 = 初始额度 + 全部流水，不接入真实支付通道。
export const INITIAL_BALANCE = 100
export const TOP_UP_AMOUNT = 100
export const MAX_BALANCE = 10000
export const transactionTypes = { escrow: '跑腿托管', release: '跑腿收入', refund: '退款', withdraw: '提现', topup: '演示充值' }
export const withdrawChannels = { alipay: '支付宝', wechat: '微信零钱', bank: '银行卡' }
const MAX_TRANSACTIONS = 400

function normalizeTransaction(value) {
  const user = textValue(value?.user)
  const type = textValue(value?.type)
  const total = Math.round(Number(value?.amount) * 100) / 100
  if (!user || !Object.prototype.hasOwnProperty.call(transactionTypes, type) || !Number.isFinite(total) || total === 0) return null
  return {
    id: textValue(value.id, newId()),
    user,
    type,
    amount: total,
    title: textValue(value.title, transactionTypes[type]),
    orderId: textValue(value.orderId),
    note: textValue(value.note),
    at: timestampValue(value.at),
  }
}

function normalizeTransactions(value) {
  return normalizeList(value, normalizeTransaction).filter(Boolean).slice(0, MAX_TRANSACTIONS)
}

export const transactions = useStoredState('wallet', () => [], normalizeTransactions)
const storeKey = `${STORAGE_PREFIX}wallet`

export function balanceOf(userId) {
  const total = transactions.value.reduce((sum, item) => item.user === userId ? sum + item.amount : sum, 0)
  return Math.round((INITIAL_BALANCE + total) * 100) / 100
}

export function transactionsOf(userId) {
  return transactions.value.filter(item => item.user === userId)
}

export function recordTransaction(userId, type, total, title, extra = {}) {
  const value = Math.round(Number(total) * 100) / 100
  if (!userId || !transactionTypes[type] || !Number.isFinite(value) || value === 0) return 0
  transactions.value.unshift({ id: newId(), user: userId, type, amount: value, title, at: Date.now(), ...extra })
  transactions.value = transactions.value.slice(0, MAX_TRANSACTIONS)
  return value
}

export function refreshWallet() {
  try {
    const raw = localStorage.getItem(storeKey)
    if (raw !== null) transactions.value = normalizeTransactions(JSON.parse(raw))
    return true
  } catch {
    return false
  }
}

async function withWalletLock(action) {
  const run = async () => {
    if (!refreshWallet()) throw new Error('钱包数据读取失败，请刷新后重试。')
    if (action() === false) return false
    const expected = JSON.stringify(transactions.value)
    await nextTick()
    let saved = false
    try {
      saved = localStorage.getItem(storeKey) === expected
    } catch {
      saved = false
    }
    if (!saved) throw new Error('钱包记录未能保存，请检查浏览器存储权限或空间。')
    return true
  }
  return globalThis.navigator?.locks?.request ? navigator.locks.request(WRITE_LOCK, run) : run()
}

function cleanAmount(raw, min) {
  const value = Math.round(Number(raw) * 100) / 100
  if (!Number.isFinite(value) || value < min) throw new Error(`提现金额须不少于 ${min.toFixed(2)} 元。`)
  return value
}

export async function withdraw(userId, rawAmount, channel) {
  const value = cleanAmount(rawAmount, 1)
  if (value > 5000) throw new Error('单次提现金额不能超过 5000 元。')
  const label = withdrawChannels[channel] ?? withdrawChannels.alipay
  return withWalletLock(() => {
    const balance = balanceOf(userId)
    if (value > balance) throw new Error(`余额不足，当前可提现 ${balance.toFixed(2)} 元。`)
    recordTransaction(userId, 'withdraw', -value, `提现到${label}`, { note: '本机模拟提现，不产生真实转账' })
    return true
  })
}

export async function topUp(userId) {
  return withWalletLock(() => {
    if (balanceOf(userId) + TOP_UP_AMOUNT > MAX_BALANCE) throw new Error(`钱包余额上限为 ${MAX_BALANCE} 元。`)
    recordTransaction(userId, 'topup', TOP_UP_AMOUNT, '演示充值')
    return true
  })
}
