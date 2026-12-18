<script setup>
import { computed, ref, watch } from 'vue'
import { Bell, Bookmark, CalendarDays, ChevronRight } from 'lucide-vue-next'
import { alerts, currentUser, logoutAccount, notify, switchUser, updateProfile, users } from '../state/session.js'
import { clearLocalData, formatDate } from '../state/storage.js'
import { clearPhotos } from '../state/lostPhotos.js'
import { downloadLocalBackup, restoreLocalBackup } from '../state/backup.js'
import { clearSystemReminders } from '../state/schedule.js'
import { balanceOf } from '../state/wallet.js'

defineProps({ mode: String })
const mine = computed(() => alerts.value.filter(item => item.to === currentUser.value.id))
const balance = computed(() => balanceOf(currentUser.value.id))
const name = ref('')
const college = ref('')
const error = ref('')
const confirmReset = ref(false)
const backupBusy = ref(false)
const backupError = ref('')
watch(currentUser, (user) => { name.value = user.name; college.value = user.college ?? ''; error.value = '' }, { immediate: true })

async function saveProfile() {
  error.value = ''
  try {
    await updateProfile({ name: name.value, college: college.value })
    notify('资料已保存')
  } catch (exception) {
    error.value = exception.message
  }
}

async function exportData() {
  backupBusy.value = true
  backupError.value = ''
  try {
    await downloadLocalBackup()
    notify('备份文件已下载')
  } catch (exception) {
    backupError.value = exception.message || '导出备份失败。'
  } finally {
    backupBusy.value = false
  }
}

async function importData(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!window.confirm('导入将覆盖本机当前数据，建议先导出备份。是否继续？')) return
  backupBusy.value = true
  backupError.value = ''
  try {
    await restoreLocalBackup(file)
    location.reload()
  } catch (exception) {
    backupError.value = exception.message || '导入备份失败。'
    backupBusy.value = false
  }
}

async function resetAll() {
  confirmReset.value = false
  await clearSystemReminders()
  await clearPhotos()
  clearLocalData()
  location.reload()
}
</script>

<template>
  <section v-if="mode === 'profile'">
    <div class="page-heading"><div><h1>个人中心</h1><p class="muted">管理账户和演示身份，查看收藏和提醒。</p></div></div>
    <div class="panel form-panel">
      <div class="row-between"><h2>{{ currentUser.name }}</h2><span class="avatar" :style="{ background: currentUser.color }">{{ currentUser.initial }}</span></div>
      <template v-if="currentUser.registered">
        <p class="muted">本机账户 · {{ currentUser.account }}</p>
        <form class="stack" @submit.prevent="saveProfile">
          <label class="field"><span class="field-label">姓名</span><input v-model="name" class="input" required minlength="2" maxlength="24" autocomplete="name"></label>
          <label class="field"><span class="field-label">所在学院（选填）</span><input v-model="college" class="input" maxlength="40"></label>
          <p v-if="error" class="error-text" role="alert">{{ error }}</p>
          <div class="actions"><button type="submit" class="btn btn-primary">保存资料</button><button type="button" class="btn btn-secondary" @click="logoutAccount">退出账户</button></div>
        </form>
      </template>
      <template v-else>
        <div class="actions"><button v-for="user in users" :key="user.id" class="btn" :class="user.id === currentUser.id ? 'btn-primary' : 'btn-secondary'" :aria-pressed="user.id === currentUser.id" @click="switchUser(user.id)">{{ user.name }}</button><RouterLink class="btn btn-secondary" to="/account">登录现有账户</RouterLink></div>
        <p class="info-note">活动记录与课程保存在当前设备。</p>
      </template>
      <div class="actions">
        <RouterLink class="btn btn-secondary" to="/notices/favorites"><Bookmark :size="16" /> 收藏公告</RouterLink>
        <RouterLink class="btn btn-secondary" to="/messages"><Bell :size="16" /> 校园消息</RouterLink>
        <RouterLink class="btn btn-secondary" to="/schedule"><CalendarDays :size="16" /> 我的课表</RouterLink>
      </div>
    </div>
    <div class="panel form-panel">
      <div class="row-between"><h2>我的钱包</h2><strong class="wallet-total">¥{{ balance.toFixed(2) }}</strong></div>
      <p class="muted">跑腿酬谢从余额托管，确认送达后转给接单人，也可以在钱包中提现。</p>
      <div class="actions"><RouterLink class="btn btn-secondary" to="/wallet">查看钱包与提现</RouterLink></div>
    </div>
    <div class="panel form-panel">
      <h2>本机数据</h2>
      <p class="muted">账号、课程、跑腿、失物、问答和图片都保存在此设备。备份文件包含账户与图片，请妥善保管。</p>
      <div class="actions">
        <button type="button" class="btn btn-secondary" :disabled="backupBusy" @click="exportData">{{ backupBusy ? '处理中…' : '导出备份' }}</button>
        <label class="btn btn-secondary" :class="{ disabled: backupBusy }">导入备份<input type="file" accept="application/json,.json" hidden :disabled="backupBusy" @change="importData"></label>
      </div>
      <p class="info-note">导入会覆盖当前设备的数据，建议先导出当前备份。清空后无法恢复。</p>
      <p v-if="backupError" class="error-text" role="alert">{{ backupError }}</p>
      <div class="actions">
        <button v-if="!confirmReset" type="button" class="btn btn-danger" :disabled="backupBusy" @click="confirmReset = true">清空本机数据</button>
        <template v-else>
          <button type="button" class="btn btn-danger" @click="resetAll">确认清空</button>
          <button type="button" class="btn btn-secondary" @click="confirmReset = false">取消</button>
        </template>
      </div>
    </div>
  </section>
  <section v-else>
    <div class="page-heading"><div><h1>校园消息</h1><p class="muted">课程提醒、订单与认领进展。</p></div><button v-if="mine.some(item => !item.read)" class="btn btn-secondary" @click="mine.forEach(item => { item.read = true })">全部标为已读</button></div>
    <div v-if="mine.length" class="stack">
      <RouterLink v-for="item in mine" :key="item.id" class="panel item-card" :to="item.href" @click="item.read = true">
        <div class="row-between"><h2><span v-if="!item.read" class="unread-dot" aria-label="未读"></span> {{ item.message }}</h2><ChevronRight :size="17" /></div>
        <small class="muted">{{ formatDate(item.time, true) }}</small>
      </RouterLink>
    </div>
    <div v-else class="panel empty-state"><Bell :size="25" /><p>暂无消息。</p></div>
  </section>
</template>

<style scoped>
.form-panel + .form-panel { margin-top: 14px; }
.wallet-total { font-size: 22px; color: #1f4b39; font-variant-numeric: tabular-nums; }
</style>
