<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Bookmark, ChevronLeft, ChevronRight, Megaphone } from 'lucide-vue-next'
import { currentUser, notify } from '../state/session.js'
import { formatDate } from '../state/storage.js'
import { notices, noticeCategories, noticeState, toggleNoticeFlag, unreadNoticeCount } from '../state/notices.js'

const props = defineProps({ mode: String })
const route = useRoute()
const category = ref(noticeCategories[0])
const onlyUnread = ref(false)
const selected = computed(() => notices.find(item => item.id === route.params.id))
const visible = computed(() => notices.filter(item =>
  (props.mode !== 'favorites' || noticeState.value.favorites.includes(item.id)) &&
  (category.value === noticeCategories[0] || item.type === category.value) &&
  (!onlyUnread.value || !noticeState.value.read.includes(item.id)),
))
watch([selected, currentUser], ([item]) => {
  if (item && props.mode === 'detail') toggleNoticeFlag('read', item.id, true)
}, { immediate: true })

function favorite(item) {
  const enabled = !noticeState.value.favorites.includes(item.id)
  toggleNoticeFlag('favorites', item.id, enabled)
  notify(enabled ? '已收藏公告' : '已取消收藏')
}
</script>

<template>
  <section v-if="mode === 'detail'">
    <RouterLink class="back-link" to="/notices"><ChevronLeft :size="17" /> 公告列表</RouterLink>
    <article v-if="selected" class="panel detail">
      <div class="row-between"><span class="chip" :class="selected.tone">{{ selected.type }}</span><span class="muted">{{ selected.day }}</span></div>
      <h1>{{ selected.title }}</h1>
      <p class="muted">发布单位 · {{ selected.office }}</p>
      <p class="body-text">{{ selected.text }}</p>
      <div class="actions">
        <button class="btn btn-secondary" :aria-pressed="noticeState.favorites.includes(selected.id)" @click="favorite(selected)"><Bookmark :size="16" /> {{ noticeState.favorites.includes(selected.id) ? '取消收藏' : '收藏公告' }}</button>
        <button class="btn btn-secondary" @click="toggleNoticeFlag('read', selected.id, !noticeState.read.includes(selected.id))">{{ noticeState.read.includes(selected.id) ? '标为未读' : '标为已读' }}</button>
      </div>
    </article>
    <div v-else class="panel empty-state">此公告已不存在。</div>
  </section>
  <section v-else>
    <div class="page-heading">
      <div><h1>{{ mode === 'favorites' ? '收藏公告' : '校园公告' }}</h1><p class="muted">{{ mode === 'favorites' ? '查看已收藏的校园通知。' : `教务、活动与校园服务通知 · ${unreadNoticeCount} 条未读` }}</p></div>
      <RouterLink :to="mode === 'favorites' ? '/notices' : '/notices/favorites'" class="btn btn-secondary"><Bookmark :size="16" /> {{ mode === 'favorites' ? '全部公告' : '我的收藏' }}</RouterLink>
    </div>
    <div class="filters" aria-label="公告筛选">
      <button v-for="label in noticeCategories" :key="label" class="filter" :class="{ 'is-active': category === label }" :aria-pressed="category === label" @click="category = label">{{ label }}</button>
      <button v-if="mode !== 'favorites'" class="filter" :class="{ 'is-active': onlyUnread }" :aria-pressed="onlyUnread" @click="onlyUnread = !onlyUnread">仅未读</button>
    </div>
    <div v-if="visible.length" class="stack">
      <RouterLink v-for="item in visible" :key="item.id" :to="`/notices/${item.id}`" class="panel item-card">
        <div class="row-between"><span class="chip" :class="item.tone">{{ item.type }}</span><span class="muted">{{ formatDate(item.day) }}</span></div>
        <div class="row-between"><h2><span v-if="!noticeState.read.includes(item.id)" class="unread-dot" aria-label="未读"></span> {{ item.title }}</h2><ChevronRight :size="17" class="muted" /></div>
        <p class="muted">{{ item.office }} <Bookmark v-if="noticeState.favorites.includes(item.id)" :size="14" /></p>
      </RouterLink>
    </div>
    <div v-else class="panel empty-state"><Megaphone :size="25" /><p>这里还没有公告。</p></div>
  </section>
</template>
