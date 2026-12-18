<script setup>
import { computed, onErrorCaptured, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRightLeft, Bell, CalendarDays, ChevronDown, ChevronRight, CircleHelp, House, Megaphone, PackageSearch, Search, Sprout, Truck, UserRound, Wallet, X } from 'lucide-vue-next'
import { accountUsers, alerts, currentUser, isSignedIn, logoutAccount, switchUser, toast, users } from './state/session.js'
import { storageError } from './state/storage.js'
import { checkReminders, clearSystemReminders } from './state/schedule.js'

const route = useRoute()
const router = useRouter()
const mainContent = ref(null)
const showAccounts = ref(false)
const accountEl = ref(null)
const pageError = ref('')
const nav = [
  { label: '校园首页', to: '/', icon: House },
  { label: '校园公告', to: '/notices', icon: Megaphone },
  { label: '校园跑腿', to: '/errands', icon: Truck },
  { label: '失物招领', to: '/lost', icon: PackageSearch },
  { label: '我的课表', to: '/schedule', icon: CalendarDays },
  { label: '校园问答', to: '/questions', icon: CircleHelp },
]
const unread = computed(() => alerts.value.filter(item => item.to === currentUser.value.id && !item.read).length)
const active = to => to === '/' ? route.path === '/' : route.path.startsWith(to)
watch(() => route.fullPath, () => { showAccounts.value = false; pageError.value = '' })
let timer
function checkSignedInReminders() { if (isSignedIn.value) checkReminders() }
function reloadPage() { location.reload() }
onErrorCaptured((error, instance, info) => {
  console.error('[掌上校园] 页面渲染失败：', info, error)
  pageError.value = '页面内容加载失败，可能是本机数据格式异常。'
  return false
})
function openAccount(account) {
  showAccounts.value = false
  if (account.id === currentUser.value.id) return
  void router.replace({ name: 'login', query: { account: account.account } })
}
function closeAccounts(event) {
  if (showAccounts.value && !accountEl.value?.contains(event.target)) showAccounts.value = false
}
watch(isSignedIn, active => {
  if (active) checkSignedInReminders()
  else {
    void clearSystemReminders()
    if (!route.meta.authPage) void router.replace({ name: 'login' })
  }
})
onMounted(() => {
  if (isSignedIn.value) checkSignedInReminders()
  else void clearSystemReminders()
  timer = setInterval(checkSignedInReminders, 15000)
  document.addEventListener('pointerdown', closeAccounts)
})
onUnmounted(() => {
  clearInterval(timer)
  document.removeEventListener('pointerdown', closeAccounts)
})
</script>

<template>
  <template v-if="route.meta.authPage">
    <div v-if="storageError" class="storage-warning auth-warning" role="alert"><span>{{ storageError }}</span><button type="button" class="icon-btn" aria-label="关闭提示" @click="storageError = ''"><X :size="17" /></button></div>
    <RouterView :key="route.path" />
  </template>
  <template v-else-if="isSignedIn && route.matched.length">
  <a class="skip-link" href="#main-content" @click.prevent="mainContent?.focus()">跳至正文</a>
  <aside class="sidebar">
    <RouterLink to="/" class="brand" aria-label="掌上校园首页">
      <span class="brand-icon"><Sprout :size="25" stroke-width="2" /></span>
      <strong>掌上校园</strong>
    </RouterLink>
    <nav aria-label="校园服务" class="sidebar-nav">
      <div class="nav-caption">校园工作台</div>
      <RouterLink v-for="item in nav" :key="item.to" :to="item.to" class="nav-item" :class="{ 'is-active': active(item.to) }">
        <component :is="item.icon" :size="19" /><span>{{ item.label }}</span><ChevronRight v-if="active(item.to)" :size="15" class="nav-arrow" />
      </RouterLink>
      <div class="nav-caption personal-caption">个人服务</div>
      <RouterLink to="/wallet" class="nav-item" :class="{ 'is-active': active('/wallet') }"><Wallet :size="19" /> 我的钱包</RouterLink>
      <RouterLink to="/me" class="nav-item" :class="{ 'is-active': active('/me') }"><UserRound :size="19" /> 个人中心</RouterLink>
    </nav>
  </aside>

  <div class="app-body">
    <header class="topbar">
      <RouterLink to="/" class="mobile-brand"><span class="brand-icon"><Sprout :size="20" /></span> 掌上校园</RouterLink>
      <div class="breadcrumb"><RouterLink to="/">校园工作台</RouterLink><ChevronRight :size="14" /><strong>{{ route.meta.title }}</strong></div>
      <div class="header-actions">
        <RouterLink to="/search" class="header-icon header-search" title="校园搜索" aria-label="校园搜索"><Search :size="20" /></RouterLink>
        <RouterLink to="/messages" class="header-icon" title="校园消息" aria-label="校园消息"><Bell :size="20" /><span v-if="unread" class="notification-dot"></span></RouterLink>
        <div ref="accountEl" class="account" @keydown.esc="showAccounts = false">
          <button type="button" class="account-toggle" aria-label="切换身份" :aria-expanded="showAccounts" @click="showAccounts = !showAccounts">
            <span class="avatar" :style="{ background: currentUser.color }">{{ currentUser.initial }}</span>
            <strong>{{ currentUser.name }}</strong><ChevronDown :size="14" />
          </button>
          <div v-if="showAccounts" class="account-menu panel">
            <p class="muted"><ArrowRightLeft :size="14" /> 切换身份</p>
            <button v-for="user in users" :key="user.id" type="button" :aria-pressed="currentUser.id === user.id" @click="switchUser(user.id); showAccounts = false">
              <span class="avatar" :style="{ background: user.color }">{{ user.initial }}</span>{{ user.name }}<small v-if="currentUser.id === user.id">当前</small>
            </button>
            <template v-if="accountUsers.length">
              <p class="muted"><ArrowRightLeft :size="14" /> 本机账户</p>
              <button v-for="account in accountUsers" :key="account.id" type="button" :aria-pressed="currentUser.id === account.id" @click="openAccount(account)">
                <span class="avatar" :style="{ background: account.color }">{{ account.initial }}</span>{{ account.name }}<small v-if="currentUser.id === account.id">当前</small>
              </button>
            </template>
            <RouterLink to="/me">个人中心 <ChevronRight :size="15" /></RouterLink>
            <RouterLink to="/account">切换账户 <ChevronRight :size="15" /></RouterLink>
            <button type="button" @click="logoutAccount(); showAccounts = false">退出账户</button>
          </div>
        </div>
      </div>
    </header>

    <main id="main-content" ref="mainContent" tabindex="-1" class="main-content">
      <div v-if="storageError" class="storage-warning" role="alert"><span>{{ storageError }}</span><button type="button" class="icon-btn" aria-label="关闭提示" @click="storageError = ''"><X :size="17" /></button></div>
      <div v-if="pageError" class="panel empty-state page-error" role="alert">
        <p>{{ pageError }}</p>
        <div class="actions"><button type="button" class="btn btn-primary" @click="reloadPage">重新加载</button><RouterLink to="/" class="btn btn-secondary" @click="pageError = ''">返回首页</RouterLink></div>
      </div>
      <RouterView v-else v-slot="{ Component, route: pageRoute }"><component :is="Component" :key="pageRoute.path" /></RouterView>
    </main>
    <footer class="app-footer"><span>掌上校园</span></footer>
  </div>

  <nav class="bottom-nav" aria-label="移动端校园服务">
    <RouterLink v-for="item in nav" :key="item.to" :to="item.to" :class="{ 'is-active': active(item.to) }">
      <component :is="item.icon" :size="19" /><span>{{ item.label.replace('校园', '').replace('我的', '').replace('失物招领', '招领') }}</span>
    </RouterLink>
  </nav>
  </template>
  <Transition><div v-if="toast" class="toast" role="status">{{ toast }}</div></Transition>
</template>

<style scoped>
.page-error { display: grid; gap: 12px; justify-items: center; }
.auth-warning { position: fixed; z-index: 20; top: 16px; left: 50%; width: min(560px, calc(100% - 32px)); margin: 0; transform: translateX(-50%); box-shadow: 0 10px 30px #2f4b3a1f; }
@media (max-width: 370px) { .header-actions { gap: 5px; } .header-icon { width: 32px; height: 32px; } }
</style>
