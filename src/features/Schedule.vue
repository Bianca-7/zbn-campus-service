<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, CalendarDays, ChevronLeft, ChevronRight, MapPin, Plus, Trash2 } from 'lucide-vue-next'
import { academicWeek, checkReminders, courses, currentCourse, enableSystemReminders, myCourses, refreshSystemReminderStatus, slots, systemReminderStatus, term, weekCourses, weekDate, weekdays } from '../state/schedule.js'
import { nativeDevice } from '../state/device.js'
import { currentUser, notify } from '../state/session.js'
import { formatDate, newId, STORAGE_PREFIX } from '../state/storage.js'

const props = defineProps({ mode: String })
const route = useRoute()
const router = useRouter()
const weekLimit = 30
const week = ref(Math.min(weekLimit, Math.max(1, academicWeek.value)))
const visible = computed(() => weekCourses(week.value))
const editing = computed(() => myCourses.value.find(course => course.id === route.params.id))
const draft = reactive({})
const startDraft = ref(term.value.start)
const settings = ref(false)
const error = ref('')
const confirmDelete = ref(false)
const colors = [['green','绿色'], ['blue','蓝色'], ['plum','紫色'], ['amber','橙色']]

onMounted(() => {
  if (props.mode === 'list') void refreshSystemReminderStatus()
})

async function enableReminders() {
  const status = await enableSystemReminders()
  if (status === 'granted') notify('系统提醒已开启')
  else if (status === 'denied') notify('系统通知权限未开启，请前往系统设置允许通知')
}

watch([editing, currentUser], ([course]) => {
  if (props.mode === 'list') return
  Object.assign(draft, course ?? { name: '', place: '', teacher: '', day: 0, slot: 0, tone: 'green', from: week.value, to: week.value, reminder: true })
  error.value = ''
  confirmDelete.value = false
}, { immediate: true })

function storedValue(key) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

async function changeTerm() {
  const date = new Date(`${startDraft.value}T12:00:00`)
  if (!Number.isFinite(date.getTime()) || date.getDay() !== 1) { error.value = '请选择一个周一作为开学日期。'; return }
  term.value.start = startDraft.value
  await nextTick()
  if (storedValue('term')?.start !== startDraft.value) { error.value = '学期设置未能保存，请检查浏览器存储权限或空间。'; return }
  week.value = Math.min(weekLimit, Math.max(1, academicWeek.value))
  settings.value = false
  error.value = ''
  checkReminders()
  notify('已更新学期起始日期')
}

async function save() {
  if (props.mode === 'edit' && !editing.value) return
  if (!draft.name.trim() || !draft.place.trim()) { error.value = '请填写课程名称和地点。'; return }
  if (draft.to < draft.from) { error.value = '结束周不能早于开始周。'; return }
  const conflict = myCourses.value.some(course => course.id !== editing.value?.id && course.day === draft.day && course.slot === draft.slot && course.from <= draft.to && draft.from <= course.to)
  if (conflict) { error.value = '所选周次内已有同一时段的课程。'; return }
  const values = { ...draft, name: draft.name.trim(), place: draft.place.trim(), teacher: draft.teacher.trim() }
  const id = editing.value?.id ?? newId()
  const expected = editing.value ? values : { ...values, id, user: currentUser.value.id }
  if (editing.value) Object.assign(editing.value, values)
  else courses.value.push(expected)
  await nextTick()
  const saved = storedValue('courses')?.find?.(course => course.id === id)
  if (!saved || !Object.entries(expected).every(([key, value]) => JSON.stringify(saved[key]) === JSON.stringify(value))) {
    error.value = '课程未能保存，请检查浏览器存储权限或空间。'
    return
  }
  notify('课程已保存')
  checkReminders()
  router.push('/schedule')
}

async function remove() {
  if (!editing.value) return
  const id = editing.value.id
  courses.value = courses.value.filter(course => course.id !== id)
  await nextTick()
  if (storedValue('courses')?.some?.(course => course.id === id)) { error.value = '课程删除未能保存，请检查浏览器存储权限或空间。'; return }
  checkReminders()
  notify('课程已删除')
  router.push('/schedule')
}
</script>

<template>
  <section v-if="mode === 'list'">
    <div class="page-heading">
      <div><h1>我的课表</h1><p class="muted">网页应用内提供上课前 10 分钟提醒，Android 可开启系统通知。</p></div>
      <div class="actions"><button v-if="nativeDevice" class="btn btn-secondary" @click="enableReminders">{{ systemReminderStatus === 'granted' ? '系统提醒已开启' : '开启系统提醒' }}</button><button class="btn btn-secondary" :aria-expanded="settings" @click="settings = !settings; error = ''">学期设置</button><RouterLink to="/schedule/new" class="btn btn-primary"><Plus :size="17" /> 添加课程</RouterLink></div>
    </div>
    <form v-if="settings" class="panel form-panel term-panel" @submit.prevent="changeTerm">
      <label class="field"><span class="field-label">第 1 周开始日期（周一）</span><input v-model="startDraft" type="date" class="input" required></label>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <div><button type="submit" class="btn btn-primary">保存学期</button></div>
    </form>
    <div class="panel calendar-panel">
      <div class="row-between week-bar">
        <div class="actions">
          <button class="icon-btn" aria-label="上一周" :disabled="week <= 1" @click="week--"><ChevronLeft :size="18" /></button>
          <strong>第 {{ week }} 周</strong>
          <button class="icon-btn" aria-label="下一周" :disabled="week >= weekLimit" @click="week++"><ChevronRight :size="18" /></button>
          <button v-if="academicWeek >= 1 && academicWeek <= weekLimit && week !== academicWeek" class="btn btn-secondary" @click="week = academicWeek">返回本周</button>
        </div>
        <span class="muted">{{ formatDate(weekDate(week, 0)) }} – {{ formatDate(weekDate(week, 6)) }}</span>
      </div>
      <div class="calendar-scroll" tabindex="0" aria-label="课表网格，窄屏可横向滚动">
        <table class="calendar">
          <thead><tr><th scope="col">时间</th><th v-for="(name, day) in weekdays" :key="name" scope="col"><strong>{{ name }}</strong><small>{{ formatDate(weekDate(week, day)) }}</small></th></tr></thead>
          <tbody><tr v-for="(slot, slotIndex) in slots" :key="slot.start">
            <th scope="row"><strong>{{ slot.label }}</strong><small>{{ slot.start }}–{{ slot.end }}</small></th>
            <td v-for="(name, day) in weekdays" :key="name">
              <RouterLink v-for="course in visible.filter(item => item.day === day && item.slot === slotIndex)" :key="course.id" :to="`/schedule/${course.id}/edit`" class="lesson" :class="[course.tone, { live: week === academicWeek && currentCourse?.id === course.id }]">
                <strong>{{ course.name }}</strong><small><MapPin :size="12" /> {{ course.place }}</small>
                <small v-if="week === academicWeek && currentCourse?.id === course.id">正在上课</small><Bell v-else-if="course.reminder" :size="12" aria-label="已开启提醒" />
              </RouterLink>
            </td>
          </tr></tbody>
        </table>
      </div>
      <p v-if="!visible.length" class="muted week-bar">本周暂无课程。可通过「添加课程」录入。</p>
    </div>
  </section>
  <section v-else>
    <RouterLink to="/schedule" class="back-link"><ChevronLeft :size="17" /> 我的课表</RouterLink>
    <div class="page-heading"><div><h1>{{ mode === 'edit' ? '编辑课程' : '添加课程' }}</h1></div></div>
    <form v-if="mode !== 'edit' || editing" class="panel form-panel" @submit.prevent="save">
      <label class="field"><span class="field-label">课程名称</span><input v-model="draft.name" class="input" maxlength="40" required placeholder="例如 Web 前端开发"></label>
      <div class="form-grid">
        <label class="field"><span class="field-label">上课地点</span><input v-model="draft.place" class="input" maxlength="40" required></label>
        <label class="field"><span class="field-label">授课教师（可选）</span><input v-model="draft.teacher" class="input" maxlength="30"></label>
        <label class="field"><span class="field-label">星期</span><select v-model="draft.day" class="input"><option v-for="(label, i) in weekdays" :key="label" :value="i">{{ label }}</option></select></label>
        <label class="field"><span class="field-label">节次</span><select v-model="draft.slot" class="input"><option v-for="(slot, i) in slots" :key="slot.start" :value="i">{{ slot.label }} · {{ slot.start }}–{{ slot.end }}</option></select></label>
        <label class="field"><span class="field-label">开始周</span><input v-model.number="draft.from" type="number" min="1" :max="weekLimit" class="input" required></label>
        <label class="field"><span class="field-label">结束周</span><input v-model.number="draft.to" type="number" min="1" :max="weekLimit" class="input" required></label>
        <label class="field"><span class="field-label">课程颜色</span><select v-model="draft.tone" class="input"><option v-for="[value, label] in colors" :key="value" :value="value">{{ label }}</option></select></label>
      </div>
      <label class="field-label"><input v-model="draft.reminder" type="checkbox"> 开启课前提醒</label>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <div class="actions"><button type="submit" class="btn btn-primary">保存课程</button><button v-if="editing && !confirmDelete" type="button" class="btn btn-danger" @click="confirmDelete = true"><Trash2 :size="16" /> 删除课程</button><button v-if="confirmDelete" type="button" class="btn btn-danger" @click="remove">确认删除</button><button v-if="confirmDelete" type="button" class="btn btn-secondary" @click="confirmDelete = false">保留课程</button></div>
    </form>
    <div v-else class="panel empty-state"><CalendarDays :size="25" /><p>当前身份无法查看此课程。</p></div>
  </section>
</template>

<style scoped>
.term-panel { margin-bottom: 14px; max-width: 500px; }
.calendar-panel { overflow: hidden; }
.week-bar { padding: 13px 15px; font-size: 13px; }
.calendar-scroll { overflow-x: auto; }
.calendar { text-align: center; border-collapse: collapse; table-layout: fixed; width: 100%; min-width: 735px; }
.calendar th, .calendar td { padding: 6px; border: 1px solid var(--line); font-size: 12px; }
.calendar th:first-child { width: 86px; }
.calendar th { background: #f7faf5; }
.calendar th small { display: block; color: var(--muted); font-weight: 500; }
.calendar td { height: 86px; vertical-align: top; }
.lesson { text-align: left; padding: 6px; min-height: 66px; border-radius: 7px; display: grid; gap: 2px; align-content: start; background: #e5f2e6; color: #266147; overflow-wrap: anywhere; }
.lesson.blue { background: #e8f0fa; color: #305e8b; }
.lesson.plum { background: #f1e9f8; color: #734da0; }
.lesson.amber { background: #fbf0dc; color: #885427; }
.lesson.live { background: #25684b; color: white; box-shadow: 0 0 0 2px #8fbea3; }
</style>
