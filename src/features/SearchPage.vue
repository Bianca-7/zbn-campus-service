<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { ArrowLeft, CalendarDays, ChevronRight, CircleHelp, Megaphone, PackageSearch, Search, Truck, X } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { records } from '../state/community.js'
import { notices } from '../state/notices.js'
import { myCourses, weekdays } from '../state/schedule.js'

const route = useRoute()
const router = useRouter()
const searchInput = ref(null)
const query = computed(() => typeof route.query.q === 'string' ? route.query.q.trim().slice(0, 80) : '')
const draft = ref(query.value)
const categories = {
  notices: { label: '校园公告', icon: Megaphone, tone: 'blue' },
  errands: { label: '校园跑腿', icon: Truck, tone: 'amber' },
  lost: { label: '失物招领', icon: PackageSearch, tone: 'green' },
  schedule: { label: '我的课表', icon: CalendarDays, tone: 'plum' },
  questions: { label: '校园问答', icon: CircleHelp, tone: 'plum' },
}
const suggestions = ['图书馆', '校园卡', '快递', '前端开发']
const activeCategory = computed(() => {
  const type = route.query.type
  return typeof type === 'string' && Object.prototype.hasOwnProperty.call(categories, type) ? type : ''
})

const entries = computed(() => [
  ...notices.map(item => ({ type: 'notices', to: `/notices/${item.id}`, title: item.title, body: item.text, details: [item.type, item.office] })),
  ...['errands', 'lost', 'questions'].flatMap(type => records[type].value.map(item => ({
    type,
    to: `/${type}/${item.id}`,
    title: item.title,
    body: item.description,
    details: [item.category, item.kind, item.place, item.pickup, item.dropoff].filter(Boolean),
  }))),
  ...myCourses.value.map(course => ({
    type: 'schedule', to: `/schedule/${course.id}/edit`, title: course.name, body: '',
    details: [weekdays[course.day], course.place, course.teacher].filter(Boolean),
  })),
])

const results = computed(() => {
  if (!query.value) return []
  const keywords = query.value.toLowerCase().split(/\s+/)
  return entries.value.filter(entry => {
    if (activeCategory.value && entry.type !== activeCategory.value) return false
    const content = [entry.title, ...entry.details, entry.body].join(' ').toLowerCase()
    return keywords.every(keyword => content.includes(keyword))
  })
})

watch(query, value => { draft.value = value })
onMounted(() => {
  if (!query.value) searchInput.value?.focus()
})

function submit(keyword = draft.value) {
  const q = keyword.trim()
  if (!q) {
    clear()
    return
  }
  draft.value = q
  router.push({ name: 'search', query: { q } })
}

function setCategory(type) {
  router.replace({ name: 'search', query: { q: query.value, type: type || undefined } })
}

function clear() {
  draft.value = ''
  router.replace({ name: 'search' })
  searchInput.value?.focus()
}
</script>

<template>
  <section class="campus-search" aria-labelledby="search-title">
    <RouterLink class="back-link" to="/"><ArrowLeft :size="16" /> 返回首页</RouterLink>
    <div class="page-heading"><div><h1 id="search-title">校园搜索</h1><p class="muted">查找公告、跑腿、失物招领、我的课程和校园问答。</p></div></div>
    <form class="panel search-form" role="search" @submit.prevent="submit()">
      <div class="search-field">
        <Search :size="19" aria-hidden="true" />
        <input ref="searchInput" v-model="draft" class="input" type="search" maxlength="80" enterkeyhint="search" aria-label="搜索关键词" placeholder="输入关键词，例如校园卡">
        <button v-if="draft" class="clear-search" type="button" aria-label="清空搜索" @click="clear"><X :size="17" /></button>
      </div>
      <button type="submit" class="btn btn-primary">搜索</button>
    </form>

    <section v-if="!query" class="suggestions" aria-labelledby="suggestions-title">
      <h2 id="suggestions-title">试试这些关键词</h2>
      <div class="actions"><button v-for="keyword in suggestions" :key="keyword" class="chip" type="button" @click="submit(keyword)">{{ keyword }}</button></div>
    </section>

    <section v-else class="results" aria-labelledby="results-title">
      <h2 id="results-title">搜索结果</h2>
      <div class="filters" role="group" aria-label="搜索分类">
        <button class="filter" :class="{ 'is-active': !activeCategory }" :aria-pressed="!activeCategory" type="button" @click="setCategory('')">全部</button>
        <button v-for="(category, key) in categories" :key="key" class="filter" :class="{ 'is-active': activeCategory === key }" :aria-pressed="activeCategory === key" type="button" @click="setCategory(key)">{{ category.label }}</button>
      </div>
      <p class="result-count muted" role="status">「{{ query }}」找到 {{ results.length }} 条结果</p>
      <ul v-if="results.length" class="result-list">
        <li v-for="entry in results" :key="entry.to">
          <RouterLink class="panel result-link" :to="entry.to">
            <span class="result-icon chip" :class="categories[entry.type].tone"><component :is="categories[entry.type].icon" :size="18" /></span>
            <span class="result-content">
              <small class="muted">{{ categories[entry.type].label }} · {{ entry.details.join(' · ') }}</small>
              <strong>{{ entry.title }}</strong>
              <span v-if="entry.body" class="result-excerpt muted">{{ entry.body }}</span>
            </span>
            <ChevronRight :size="17" class="muted" />
          </RouterLink>
        </li>
      </ul>
      <div v-else class="panel empty-state"><Search :size="24" /><p>没有找到匹配的内容，换个关键词试试。</p></div>
    </section>
  </section>
</template>

<style scoped>
.campus-search { max-width: 800px; }
.search-form { display: flex; gap: 10px; padding: 12px; }
.search-field { position: relative; flex: 1; min-width: 0; }
.search-field > svg { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
.search-field input { padding-left: 38px; padding-right: 38px; }
.search-field input::-webkit-search-cancel-button { display: none; }
.clear-search { position: absolute; top: 1px; bottom: 1px; right: 2px; display: grid; place-items: center; width: 33px; background: transparent; border: 0; color: var(--muted); border-radius: 8px; }
.search-form > button { min-width: 72px; }
.suggestions, .results { margin-top: 24px; }
.suggestions h2, .results h2 { font-size: 18px; margin-bottom: 10px; }
.result-count { margin-bottom: 10px; font-size: 13px; overflow-wrap: anywhere; }
.result-list { list-style: none; display: grid; gap: 8px; padding: 0; margin: 0; }
.result-link { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 11px; padding: 12px; }
.result-link:hover { border-color: #9ec9ab; }
.result-icon { justify-content: center; width: 36px; height: 36px; padding: 0; border-radius: 9px; }
.result-content { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.result-excerpt { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: 13px; }
</style>
