<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, Eye, EyeOff, GraduationCap, LockKeyhole, Sprout } from 'lucide-vue-next'
import { isSignedIn, loginAccount, notify, registerAccount, switchUser, users } from '../state/session.js'

const props = defineProps({ mode: String })
const route = useRoute()
const router = useRouter()
const registering = computed(() => props.mode === 'register')
const campusPhoto = `${import.meta.env.BASE_URL}carousel/campus.webp`
const supportsPassword = Boolean(globalThis.crypto?.subtle)
const form = reactive({ account: typeof route.query.account === 'string' ? route.query.account : '', name: '', college: '', password: '', confirm: '' })
const busy = ref(false)
const showPassword = ref(false)
const error = ref('')

function enterCampus() {
  const next = route.query.next
  if (typeof next === 'string' && /^\/(?![/\\])/.test(next)) {
    const destination = router.resolve(next)
    if (!destination.meta.authPage && destination.path !== '/account') return router.replace(destination.fullPath)
  }
  return router.replace('/')
}

async function submit() {
  if (busy.value || !supportsPassword) return
  error.value = ''
  if (registering.value && form.password !== form.confirm) {
    error.value = '两次输入的密码不一致。'
    return
  }
  busy.value = true
  try {
    if (registering.value) await registerAccount(form)
    else await loginAccount(form)
    notify(registering.value ? '注册成功，欢迎来到掌上校园' : '登录成功')
    await enterCampus()
  } catch (exception) {
    error.value = exception.message || '暂时无法完成操作，请稍后重试。'
  } finally {
    busy.value = false
  }
}

function enterDemo() {
  switchUser(users[0].id)
  void enterCampus()
}
</script>

<template>
  <main class="entry" aria-labelledby="entry-title">
    <div class="entry-shell">
      <div class="entry-layout">
        <figure class="campus-scene">
          <img :src="campusPhoto" alt="树荫下的校园步道通向图书馆" fetchpriority="high">
          <div class="scene-brand"><span><Sprout :size="22" /></span>掌上校园</div>
        </figure>

        <section class="entry-panel">
          <span class="entry-icon"><LockKeyhole :size="22" /></span>
          <h1 id="entry-title">{{ registering ? '创建校园账号' : '登录掌上校园' }}</h1>
          <p class="entry-description">{{ registering ? '创建账号后即可进入校园工作台。' : '登录后查看课程、公告和校园服务。' }}</p>

          <p v-if="!supportsPassword" class="info-note">请使用 HTTPS 地址、localhost 或 Android App 注册和登录。</p>
          <form class="entry-form" @submit.prevent="submit">
            <label class="field"><span class="field-label">校园账号</span><input v-model="form.account" class="input" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="4" maxlength="24" pattern="[A-Za-z0-9_\-]{4,24}" placeholder="4–24 位字母、数字、下划线或连字符" required></label>
            <template v-if="registering">
              <label class="field"><span class="field-label">姓名</span><input v-model="form.name" class="input" autocomplete="name" minlength="2" maxlength="24" placeholder="输入校园显示名称" required></label>
              <label class="field"><span class="field-label">所在学院（选填）</span><input v-model="form.college" class="input" maxlength="40" placeholder="例如计算机学院"></label>
            </template>
            <label class="field"><span class="field-label">登录密码</span><span class="password-field"><input v-model="form.password" class="input" :type="showPassword ? 'text' : 'password'" :autocomplete="registering ? 'new-password' : 'current-password'" :minlength="registering ? 8 : undefined" maxlength="72" :placeholder="registering ? '至少 8 个字符' : '输入密码'" required><button type="button" :aria-label="showPassword ? '隐藏密码' : '显示密码'" @click="showPassword = !showPassword"><EyeOff v-if="showPassword" :size="18" /><Eye v-else :size="18" /></button></span></label>
            <label v-if="registering" class="field"><span class="field-label">确认密码</span><input v-model="form.confirm" class="input" type="password" autocomplete="new-password" minlength="8" maxlength="72" placeholder="再次输入密码" required></label>
            <p v-if="error" class="error-text" role="alert">{{ error }}</p>
            <button class="btn btn-primary entry-submit" type="submit" :disabled="busy || !supportsPassword">{{ busy ? '请稍候…' : registering ? '注册并登录' : '登录' }} <ArrowRight :size="17" /></button>
          </form>

          <div class="entry-links">
            <RouterLink :to="{ name: registering ? 'login' : 'register', query: route.query }">{{ registering ? '返回登录' : '创建账号' }}</RouterLink>
            <RouterLink v-if="isSignedIn" to="/">返回工作台</RouterLink>
            <button v-if="!registering" type="button" :disabled="busy" @click="enterDemo">体验演示</button>
          </div>
          <p class="storage-note">账号和资料保存在此设备。密码经加盐处理后保存。</p>
        </section>
      </div>
      <footer class="study-motto"><GraduationCap :size="20" /> 业精于勤，荒于嬉。</footer>
    </div>
  </main>
</template>

<style scoped>
.entry { min-height: 100vh; min-height: 100dvh; padding: clamp(14px, 3.5vw, 48px); display: grid; align-items: center; background: radial-gradient(ellipse at 6% 0, #e4efe5, transparent 62%), #f8f8f1; }
.entry-shell { width: min(100%, 1090px); margin-inline: auto; }
.entry-layout { display: grid; grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr); background: #fffefa; border: 1px solid #e2ebe0; border-radius: 25px; box-shadow: 0 22px 68px #253f3020; overflow: hidden; }
.campus-scene { margin: 0; min-height: 480px; position: relative; background: #d9e6d7; }
.campus-scene img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 66% center; }
.scene-brand { position: absolute; top: 20px; left: 20px; display: flex; align-items: center; gap: 9px; padding: 8px 13px 8px 8px; background: #fffef4f0; border-radius: 13px; color: #1f4b39; font-weight: 800; }
.scene-brand span, .entry-icon { display: grid; place-items: center; background: #e2eee1; color: #21654f; border-radius: 10px; width: 34px; height: 34px; }
.entry-panel { min-width: 0; padding: clamp(22px, 4.3vw, 52px); align-self: center; }
.entry-icon { width: 44px; height: 44px; margin-bottom: 12px; }
.entry-panel h1 { font-size: clamp(27px, 3.4vw, 39px); line-height: 1.2; color: #203b2e; }
.entry-description { margin-top: 7px; color: var(--muted); font-size: 14px; }
.entry-panel .info-note { margin-top: 14px; }
.entry-form { display: grid; gap: 12px; margin-top: 20px; }
.entry-form .input { min-height: 45px; }
.password-field { display: flex; position: relative; }
.password-field input { padding-right: 44px; }
.password-field button { position: absolute; right: 3px; top: 4px; display: grid; place-items: center; width: 38px; height: 36px; color: var(--muted); background: none; border: 0; border-radius: 8px; }
.password-field button:hover { color: var(--green); }
.entry-submit { margin-top: 3px; min-height: 45px; }
.entry-links { display: flex; gap: 16px; flex-wrap: wrap; justify-content: space-between; margin-top: 15px; }
.entry-links a, .entry-links button { color: #205c47; font-size: 13px; font-weight: 750; }
.entry-links button { border: 0; background: none; padding: 0; }
.entry-links a:hover, .entry-links button:hover { text-decoration: underline; }
.storage-note { margin-top: 16px; font-size: 12px; color: var(--muted); }
.study-motto { display: flex; align-items: center; justify-content: center; gap: 10px; margin: 22px auto 0; color: #315e4b; font-size: 15px; letter-spacing: .12em; font-weight: 700; }
@media (max-width: 700px) {
  .entry { align-items: start; }
  .entry-layout { grid-template-columns: minmax(0, 1fr); border-radius: 18px; }
  .campus-scene { min-height: clamp(145px, 37vw, 225px); }
  .campus-scene img { object-position: center 55%; }
  .scene-brand { top: 12px; left: 12px; }
  .entry-panel { padding: 20px; }
  .study-motto { margin-top: 17px; }
}
</style>
