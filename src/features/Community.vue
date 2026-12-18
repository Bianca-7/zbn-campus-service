<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowRight, Check, CircleHelp, MapPin, MessageCircle, PackageSearch, Plus, Search, Truck } from 'lucide-vue-next'
import { lostStatus, orderStatus, records, sections } from '../state/community.js'
import { currentUser, userName } from '../state/session.js'
import { formatDate } from '../state/storage.js'
import { lostPhotos, photoUrl } from '../state/lostPhotos.js'
import RecordCreate from './RecordCreate.vue'
import RecordDetail from './RecordDetail.vue'

const props = defineProps({ section: String, mode: String })
const route = useRoute()
const sectionInfo = computed(() => sections[props.section])
const record = computed(() => records[props.section].value.find(item => item.id === route.params.id))
const category = ref('全部')
const scope = ref('全部')
const query = ref('')
const icons = { errands: Truck, lost: PackageSearch, questions: CircleHelp }
const scopeOptions = computed(() => ({
  errands: ['全部','可接单','我发布的','我接的'],
  lost: ['全部','失物','拾物','待认领','已归还'],
  questions: ['全部','待回答','已解决'],
})[props.section])
const visible = computed(() => records[props.section].value.filter(item => {
  if (category.value !== '全部' && item.category !== category.value) return false
  const text = [item.title, item.description, item.place, item.pickup, item.dropoff].join(' ').toLowerCase()
  if (!text.includes(query.value.trim().toLowerCase())) return false
  switch (scope.value) {
    case '可接单': return item.status === 'open' && item.author !== currentUser.value.id
    case '我发布的': return item.author === currentUser.value.id
    case '我接的': return item.runner === currentUser.value.id
    case '失物': case '拾物': return item.kind === scope.value
    case '待认领': return item.status !== 'completed'
    case '已归还': return item.status === 'completed'
    case '待回答': return item.answers.length === 0
    case '已解决': return !!item.best
    default: return true
  }
}).map(item => ({ item, photos: props.section === 'lost' ? lostPhotos(item) : null })))
</script>

<template>
  <RecordCreate v-if="mode === 'new' || mode === 'edit'" :section="section" :record="mode === 'edit' ? record : null" />
  <RecordDetail v-else-if="mode === 'detail'" :section="section" :record="record" />
  <section v-else>
    <div class="page-heading">
      <div><h1>{{ sectionInfo.title }}</h1><p class="muted">{{ sectionInfo.description }}</p></div>
      <RouterLink :to="`/${section}/new`" class="btn btn-primary"><Plus :size="18" /> {{ sectionInfo.post }}</RouterLink>
    </div>
    <div class="panel filter-panel">
      <label class="search-field"><Search :size="17" /><input v-model="query" type="search" class="input" aria-label="搜索" :placeholder="section === 'lost' ? '搜索物品、地点或关键词' : '搜索标题或关键词'"></label>
      <div class="filters" aria-label="按分类筛选">
        <button v-for="tag in ['全部', ...sectionInfo.categories]" :key="tag" class="filter" :class="{ 'is-active': category === tag }" :aria-pressed="category === tag" @click="category = tag">{{ tag === '全部' ? '全部分类' : tag }}</button>
      </div>
      <label class="scope-picker"><span>状态</span><select class="input" v-model="scope"><option v-for="option in scopeOptions" :key="option">{{ option }}</option></select></label>
    </div>
    <div v-if="visible.length" class="grid-cards">
      <RouterLink v-for="{ item, photos } in visible" :key="item.id" :to="`/${section}/${item.id}`" class="panel item-card community-card">
        <div class="row-between">
          <div class="actions"><span class="chip" :class="section === 'errands' ? 'amber' : section === 'lost' ? 'blue' : 'plum'">{{ item.category }}</span><span v-if="item.kind" class="chip">{{ item.kind }}</span></div>
          <span v-if="section === 'errands'" class="reward">¥{{ item.reward.toFixed(2) }}</span>
          <span v-else-if="section === 'lost'" class="muted status">{{ lostStatus[item.status] }}</span>
          <span v-else-if="item.best" class="chip"><Check :size="13" /> 已解决</span>
        </div>
        <div v-if="photos && (photos.item || photos.location)" class="card-photos" :class="{ 'has-both': photos.item && photos.location }">
          <figure v-if="photos.item"><img class="card-photo" :src="photoUrl(photos.item)" alt="" loading="lazy"><figcaption>实物图</figcaption></figure>
          <figure v-if="photos.location"><img class="card-photo" :src="photoUrl(photos.location)" alt="" loading="lazy"><figcaption>{{ item.kind === '拾物' ? '捡到地点图' : '遗失地点图' }}</figcaption></figure>
        </div>
        <h2>{{ item.title }}</h2>
        <p v-if="item.description" class="muted summary">{{ item.description }}</p>
        <p v-if="section === 'errands'" class="muted meta"><MapPin :size="15" /> {{ item.pickup }} <ArrowRight :size="13" /> {{ item.dropoff }}</p>
        <p v-if="section === 'lost'" class="muted meta"><MapPin :size="15" /> {{ item.place }} · {{ formatDate(item.eventAt, true) }}</p>
        <div class="row-between card-foot">
          <small class="muted">{{ userName(item.author) }} · {{ formatDate(item.at) }}</small>
          <span v-if="section === 'errands'" class="chip">{{ orderStatus[item.status] }}</span>
          <small v-if="section === 'questions'" class="muted"><MessageCircle :size="14" /> {{ item.answers.length }} 条回答</small>
        </div>
      </RouterLink>
    </div>
    <div v-else class="panel empty-state"><component :is="icons[section]" :size="26" /><p>没有符合条件的记录。</p></div>
  </section>
</template>

<style scoped>
.filter-panel { padding: 14px; margin-bottom: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.search-field { flex: 1 1 235px; position: relative; }
.search-field svg { position: absolute; z-index: 1; top: 12px; left: 10px; color: var(--muted); }
.search-field input { padding-left: 34px; }
.filter-panel .filters { margin: 0; }
.scope-picker { display: flex; align-items: center; gap: 7px; font-size: 13px; color: var(--muted); }
.scope-picker .input { width: auto; }
.reward { font-weight: 800; color: #9b521a; }
.card-photos { display: grid; gap: 8px; }
.card-photos.has-both { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.card-photos figure { margin: 0; min-width: 0; position: relative; }
.card-photo { width: 100%; height: 138px; object-fit: cover; border-radius: 9px; }
.card-photos figcaption { position: absolute; left: 7px; bottom: 7px; border-radius: 5px; background: #172820e8; color: white; padding: 2px 6px; font-size: 11px; }
.card-foot { margin-top: 4px; padding-top: 9px; border-top: 1px solid var(--line); }
.summary { font-size: 13px; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.meta, .status { font-size: 12px; }
</style>
