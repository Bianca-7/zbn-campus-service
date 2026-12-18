<script setup>
import { computed, ref } from 'vue'
import { ArrowDownLeft, ArrowUpRight, Landmark, Wallet as WalletIcon } from 'lucide-vue-next'
import { currentUser, notify } from '../state/session.js'
import { formatDate } from '../state/storage.js'
import { INITIAL_BALANCE, TOP_UP_AMOUNT, balanceOf, topUp, transactionTypes, transactionsOf, withdraw, withdrawChannels } from '../state/wallet.js'

const userId = computed(() => currentUser.value.id)
const balance = computed(() => balanceOf(userId.value))
const list = computed(() => transactionsOf(userId.value))
const withdrawTotal = computed(() => list.value.filter(item => item.type === 'withdraw').reduce((sum, item) => sum - item.amount, 0))
const amount = ref('')
const channel = ref('alipay')
const error = ref('')
const busy = ref('')

async function submitWithdrawal() {
  if (busy.value) return
  error.value = ''
  busy.value = 'withdraw'
  const value = Number(amount.value)
  try {
    await withdraw(userId.value, value, channel.value)
    notify(`已提交提现 ¥${value.toFixed(2)}`)
    amount.value = ''
  } catch (exception) {
    error.value = exception.message || '提现未能提交，请稍后重试。'
  } finally {
    busy.value = ''
  }
}

async function recharge() {
  if (busy.value) return
  error.value = ''
  busy.value = 'topup'
  try {
    await topUp(userId.value)
    notify(`演示余额已增加 ¥${TOP_UP_AMOUNT.toFixed(2)}`)
  } catch (exception) {
    error.value = exception.message || '充值未能保存，请稍后重试。'
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <section>
    <div class="page-heading"><div><h1>我的钱包</h1><p class="muted">跑腿酬谢在这里托管、结算，并可以提现到本机账户。</p></div><RouterLink class="btn btn-secondary" to="/errands">去校园跑腿</RouterLink></div>
    <div class="wallet-grid">
      <section class="panel wallet-card">
        <span class="wallet-icon"><WalletIcon :size="22" /></span>
        <p class="muted">可用余额</p>
        <strong class="wallet-balance">¥{{ balance.toFixed(2) }}</strong>
        <p class="muted wallet-meta">初始额度 ¥{{ INITIAL_BALANCE.toFixed(2) }} · 累计提现 ¥{{ withdrawTotal.toFixed(2) }}</p>
        <div class="actions"><button type="button" class="btn btn-secondary" :disabled="!!busy" @click="recharge">{{ busy === 'topup' ? '处理中…' : `演示充值 ¥${TOP_UP_AMOUNT}` }}</button></div>
      </section>

      <section class="panel form-panel">
        <h2><Landmark :size="18" /> 提现</h2>
        <form class="stack" @submit.prevent="submitWithdrawal">
          <div class="form-grid">
            <label class="field"><span class="field-label">提现金额（元）</span><input v-model="amount" class="input" type="number" step="0.01" placeholder="至少 1.00" required></label>
            <label class="field"><span class="field-label">提现方式</span><select v-model="channel" class="input"><option v-for="(label, key) in withdrawChannels" :key="key" :value="key">{{ label }}</option></select></label>
          </div>
          <p v-if="error" class="error-text" role="alert">{{ error }}</p>
          <div class="actions"><button type="submit" class="btn btn-primary" :disabled="!!busy || balance < 1">{{ busy === 'withdraw' ? '提交中…' : '提交提现' }}</button><span class="muted">当前可提现 ¥{{ balance.toFixed(2) }}</span></div>
        </form>
        <p class="info-note">本机演示钱包：余额、托管、结算和提现都是保存在这台设备上的模拟记录，不涉及真实资金，也不会发起真实转账。</p>
      </section>
    </div>

    <section class="panel form-panel wallet-history">
      <h2>交易流水</h2>
      <p v-if="!list.length" class="muted">暂无流水。发布带酬谢的跑腿后，会在这里看到托管记录。</p>
      <ul v-else class="flow-list">
        <li v-for="item in list" :key="item.id">
          <span class="flow-icon" :class="item.amount > 0 ? 'in' : 'out'"><ArrowDownLeft v-if="item.amount > 0" :size="16" /><ArrowUpRight v-else :size="16" /></span>
          <span class="flow-copy"><strong>{{ item.title }}</strong><small class="muted">{{ transactionTypes[item.type] }} · {{ formatDate(item.at, true) }}</small></span>
          <strong class="flow-amount" :class="item.amount > 0 ? 'in' : 'out'">{{ item.amount > 0 ? '+' : '−' }}¥{{ Math.abs(item.amount).toFixed(2) }}</strong>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.wallet-grid { display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr); gap: 14px; align-items: start; }
.wallet-card { padding: clamp(16px, 4vw, 27px); display: grid; gap: 6px; align-content: start; background: linear-gradient(150deg, #eef6ea, #fbfcf6 62%); }
.wallet-icon { display: inline-grid; place-items: center; width: 44px; height: 44px; border-radius: 13px; background: #e0efdf; color: #28654a; }
.wallet-balance { font-size: clamp(32px, 5vw, 42px); line-height: 1.15; letter-spacing: -.04em; color: #1f4b39; font-variant-numeric: tabular-nums; }
.wallet-meta { font-size: 12px; }
.wallet-card .actions { margin-top: 8px; }
.wallet-history { margin-top: 14px; }
.flow-list { list-style: none; margin: 0; padding: 0; display: grid; }
.flow-list li { display: flex; align-items: center; gap: 11px; padding: 11px 0; border-top: 1px solid var(--line); }
.flow-list li:first-child { border-top: 0; padding-top: 2px; }
.flow-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; flex: none; background: #f3e9e5; color: #a4512f; }
.flow-icon.in { background: #e5f1e4; color: #29704f; }
.flow-copy { display: grid; gap: 1px; min-width: 0; flex: 1; }
.flow-copy strong { font-size: 13px; overflow-wrap: anywhere; }
.flow-copy small { font-size: 11px; }
.flow-amount { font-variant-numeric: tabular-nums; color: #9b521a; white-space: nowrap; }
.flow-amount.in { color: #29704f; }
@media (max-width: 780px) { .wallet-grid { grid-template-columns: 1fr; } }
</style>
