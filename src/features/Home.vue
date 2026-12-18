<script setup>
import { ArrowRight, Bell, CalendarDays, ChevronRight, CircleHelp, MapPin, Megaphone, PackageSearch, Search, Truck } from 'lucide-vue-next'
import { computed } from 'vue'
import CampusCarousel from './CampusCarousel.vue'
import { currentUser } from '../state/session.js'
import { notices, noticeState, unreadNoticeCount } from '../state/notices.js'
import { academicWeek, clock, courseMoment, slots, weekCourses, weekdays } from '../state/schedule.js'
import { formatDate } from '../state/storage.js'

const services = [
  ['校园公告','了解校园最新通知','/notices',Megaphone,'green'],
  ['校园跑腿','代取、代买与代送','/errands',Truck,'amber'],
  ['失物招领','找失物，寻失主','/lost',PackageSearch,'blue'],
  ['我的课表','查看和管理课程','/schedule',CalendarDays,'plum'],
  ['校园问答','向同学提问与分享','/questions',CircleHelp,'rose'],
]
const date = computed(() => new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(clock.value))
const todayCourses = computed(() => {
  const day = (new Date(clock.value).getDay() + 6) % 7
  return weekCourses(academicWeek.value).filter(course => course.day === day).sort((a, b) => a.slot - b.slot)
})
</script>

<template>
  <header class="home-welcome">
    <div><h1>你好，{{ currentUser.name }}</h1><p class="muted">查看今天的课程和校园动态。</p></div>
    <span class="welcome-date"><CalendarDays :size="16" /> {{ date }}<template v-if="academicWeek >= 1 && academicWeek <= 30"> · 第 {{ academicWeek }} 周</template></span>
  </header>
  <CampusCarousel />

  <RouterLink to="/search" class="panel home-search">
    <span class="search-icon"><Search :size="22" /></span>
    <span class="search-copy"><strong>搜索校园内容</strong><small class="muted">公告、跑腿、失物、课程和问答</small></span>
    <span class="search-go" aria-hidden="true">搜索 <ArrowRight :size="16" /></span>
  </RouterLink>

  <section class="home-section" aria-labelledby="services-title">
    <h2 id="services-title">常用服务</h2>
    <div class="service-grid">
      <RouterLink v-for="[title, description, to, icon, tone] in services" :key="to" :to="to" class="panel service-card">
        <span class="service-icon" :class="tone"><component :is="icon" :size="22" /></span>
        <ChevronRight :size="15" class="service-arrow" />
        <strong>{{ title }}</strong><small>{{ description }}</small>
      </RouterLink>
    </div>
  </section>

  <div class="home-columns">
    <section class="panel home-box">
      <header class="row-between"><h2><Megaphone :size="20" /> 最新公告 <span v-if="unreadNoticeCount" class="chip">{{ unreadNoticeCount }} 条未读</span></h2><RouterLink to="/notices" class="more-link">全部公告 <ChevronRight :size="15" /></RouterLink></header>
      <RouterLink v-for="item in notices.slice(0, 3)" :key="item.id" :to="`/notices/${item.id}`" class="preview-row">
        <span class="chip" :class="item.tone">{{ item.type }}</span><span class="preview-title">{{ item.title }} <i v-if="!noticeState.read.includes(item.id)" class="unread-dot" aria-label="未读"></i></span><small>{{ formatDate(item.day) }}</small>
      </RouterLink>
    </section>
    <section class="panel home-box">
      <header class="row-between"><h2><CalendarDays :size="20" /> 今日课程</h2><RouterLink to="/schedule" class="more-link">课表 <ChevronRight :size="15" /></RouterLink></header>
      <RouterLink v-for="course in todayCourses" :key="course.id" :to="`/schedule/${course.id}/edit`" class="course-preview" :class="{ live: clock >= courseMoment(course, academicWeek) && clock < courseMoment(course, academicWeek, true) }">
        <span class="time-stamp">{{ slots[course.slot].start }}</span>
        <span><strong>{{ course.name }}</strong><small><MapPin :size="12" /> {{ course.place }}</small></span>
        <Bell v-if="course.reminder" :size="15" class="reminder-icon" />
      </RouterLink>
      <p v-if="!todayCourses.length" class="empty-state">今天没有安排课程。</p>
    </section>
  </div>
</template>

<style scoped>
.home-welcome { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:18px; }
.home-welcome h1 { font-size:clamp(26px,4vw,40px); letter-spacing:-.035em; line-height:1.25; }
.home-welcome p { font-size:13px; margin-top:5px; }
.welcome-date { display:inline-flex; align-items:center; gap:7px; background:#edf4ed; padding:8px 12px; border-radius:12px; font-size:12px; color:#34594d; }
.home-search { display: flex; align-items: center; gap: 13px; padding: 12px 16px; margin-top: 16px; color: var(--green); }
.search-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 13px; background: var(--soft); flex: none; }
.search-copy { display: grid; gap: 1px; min-width: 0; }
.home-search small { font-size: 12px; }
.home-search:hover { border-color: #9ec9ab; }
.search-go { display: flex; align-items: center; gap: 8px; margin-left: auto; font-size: 13px; font-weight: 750; }
.home-section, .home-columns { margin-top: 28px; }
h2 { font-size: 19px; letter-spacing: -.025em; }
.service-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-top: 10px; }
.service-card { padding: 15px; display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 7px; transition: border-color .15s, transform .15s; }
.service-card:hover { border-color: #a8c7ac; transform: translateY(-2px); }
.service-card strong, .service-card small { grid-column: 1/-1; }
.service-card small { color: var(--muted); font-size: 11px; }
.service-icon { display: inline-grid; place-items: center; width: 42px; height: 42px; border-radius: 10px; background: #e6f2e7; color: #297b54; margin-bottom: 5px; }
.service-icon.amber { background: #fcf1d9; color: #aa752d; }
.service-icon.blue { background: #eaf0fa; color: #4a6c9c; }
.service-icon.plum { background: #f0ebf8; color: #7b5fae; }
.service-icon.rose { background: #faeae7; color: #a75c53; }
.service-arrow, .reminder-icon { color: #6b7c70; }
.home-columns { display: grid; grid-template-columns: 1.25fr 1fr; gap: 15px; }
.home-box { padding: 18px 19px; min-width: 0; }
.home-box h2 { display: flex; align-items: center; gap: 8px; }
.home-box h2 svg, .more-link { color: var(--green); }
.home-box header { padding-bottom: 10px; }
.more-link { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 700; }
.preview-row { min-width: 0; display: flex; align-items: center; gap: 8px; padding: 10px 0; border-top: 1px solid var(--line); }
.preview-title { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 13px; font-weight: 650; }
.preview-row small, .course-preview small { color: var(--muted); font-size: 11px; }
.preview-row small { white-space: nowrap; }
.course-preview { display: flex; align-items: center; gap: 12px; border-top: 1px solid var(--line); padding: 8px 0; font-size: 13px; }
.course-preview small { display: block; }
.time-stamp { font-variant-numeric: tabular-nums; color: #25674b; padding: 6px 8px; background: var(--soft); border-radius: 7px; font-weight: 800; }
.course-preview.live .time-stamp { background: var(--green); color: white; }
.reminder-icon { margin-left: auto; }
@media (max-width: 1050px) { .home-columns { grid-template-columns: 1fr; } }
@media (max-width: 600px) { .home-search { padding: 10px 12px; gap: 10px; } .search-go { font-size: 0; } .service-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; } .service-card { padding: 11px 9px; font-size: 13px; } .service-arrow { display: none; } .home-box { padding: 13px 10px; } .preview-row { gap: 6px; } }
</style>
