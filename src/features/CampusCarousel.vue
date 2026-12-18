<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-vue-next'

const slides = [
  {
    title: '把校园生活，过成喜欢的样子',
    description: '从一条公告、一门课程开始，让今天的安排更有条理。',
    image: `${import.meta.env.BASE_URL}carousel/campus.webp`,
    alt: '阳光下的校园草坪与教学楼',
    tone: 'sage',
  },
  {
    title: '在书香里，找到片刻宁静',
    description: '查询图书馆公告、寻找自习地点，与同学共享校园信息。',
    image: `${import.meta.env.BASE_URL}carousel/library.webp`,
    alt: '摆放着阅读桌椅与书架的图书馆',
    tone: 'lavender',
  },
  {
    title: '让每一次相遇，都更温暖',
    description: '校园里的小帮忙、好问题，都能成为有用的连接。',
    image: `${import.meta.env.BASE_URL}carousel/cafe.webp`,
    alt: '自然光照亮的校园食堂桌椅',
    tone: 'peach',
  },
  {
    title: '收拾好心情，也收拾好课表',
    description: '一览今日课程和每周安排，从容奔赴下一堂精彩。',
    image: `${import.meta.env.BASE_URL}carousel/courtyard.webp`,
    alt: '树荫下的校园庭院与正在读书交流的同学',
    tone: 'blue',
  },
]

const index = ref(0)
const slide = computed(() => slides[index.value])
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const paused = ref(reduceMotion)
let timer

function goToSlide(nextIndex) {
  index.value = (nextIndex + slides.length) % slides.length
}
function next() { goToSlide(index.value + 1) }
function previous() { goToSlide(index.value - 1) }

function startTimer() {
  window.clearInterval(timer)
  if (paused.value) return
  timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') next()
  }, 6200)
}

watch(paused, startTimer)
onMounted(startTimer)
onUnmounted(() => window.clearInterval(timer))
</script>

<template>
  <section class="campus-carousel" :class="`tone-${slide.tone}`" aria-label="校园风景轮播图" aria-roledescription="carousel" >
    <article class="carousel-card" role="group" aria-roledescription="幻灯片" :aria-label="`${index + 1} / ${slides.length}`" aria-live="off">
      <div class="carousel-image" :key="slide.image">
        <img :src="slide.image" :alt="slide.alt" loading="eager" decoding="async">
      </div>
      <div class="carousel-wash" aria-hidden="true"></div>
      <div class="carousel-content" :key="slide.title">
        <h2>{{ slide.title }}</h2>
        <p class="carousel-description">{{ slide.description }}</p>
        <RouterLink to="/schedule" class="hero-link">打开我的课表 <ArrowRight :size="16" /></RouterLink>
      </div>
      <div class="carousel-arrows" aria-label="切换轮播图片">
        <button class="carousel-arrow" type="button" aria-label="上一张校园图片" @click="previous"><ArrowLeft :size="18" /></button>
        <button class="carousel-arrow" type="button" aria-label="下一张校园图片" @click="next"><ArrowRight :size="18" /></button>
      </div>
      <div class="carousel-bottom">
        <div class="carousel-dots" role="group" aria-label="选择校园图片">
          <button v-for="(item, itemIndex) in slides" :key="item.title" class="carousel-dot" :class="{ selected: index === itemIndex }" type="button" :aria-label="`第 ${itemIndex + 1} 张：${item.title}`" :aria-current="index === itemIndex ? 'true' : undefined" @click="goToSlide(itemIndex)"><span></span></button>
        </div>
        <button class="carousel-toggle" type="button" :aria-label="paused ? '继续自动播放' : '暂停自动播放'" :aria-pressed="paused" @click="paused = !paused"><Play v-if="paused" :size="13" /><Pause v-else :size="13" /></button>
      </div>
    </article>
  </section>
</template>

<style scoped>
.campus-carousel { --deck-accent: #688b73; --deck-tint: #ecf0db; margin-bottom: 18px; }
.tone-lavender { --deck-accent: #7c75a8; --deck-tint: #efecfa; }
.tone-peach { --deck-accent: #ad7865; --deck-tint: #faede3; }
.tone-blue { --deck-accent: #557d91; --deck-tint: #e7f1f4; }
.carousel-card { position: relative; isolation: isolate; min-height: 320px; overflow: hidden; border: 1px solid #ffffff8c; border-radius: 24px; background: var(--deck-tint); box-shadow: 0 14px 45px #60704d16; }
.carousel-image, .carousel-wash { position: absolute; z-index: -2; inset: 0; }
.carousel-image { animation: photograph-arrive 560ms cubic-bezier(.2,.65,.3,1) both; }
.carousel-image img { width: 100%; height: 100%; object-fit: cover; object-position: center 48%; }
.carousel-wash { z-index: -1; background: linear-gradient(90deg, #faf9f0fa 2%, #f7f7ecef 36%, #f7f7ecc9 53%, #f7f7ec25 78%), linear-gradient(0deg, #f8f7eb35, transparent 45%); }
.tone-lavender .carousel-wash { background: linear-gradient(90deg, #f5f2f9fa 2%, #f2eff8ea 36%, #f2eff8c0 54%, #f2eff828 78%); }
.tone-peach .carousel-wash { background: linear-gradient(90deg, #fcf4edfa 2%, #faeee4e9 36%, #faeee4c2 54%, #faeee42a 78%); }
.tone-blue .carousel-wash { background: linear-gradient(90deg, #eff6f5fa 2%, #edf5f1e9 36%, #edf5f1c2 54%, #edf5f12a 78%); }
.carousel-content { display: flex; position: relative; flex-direction: column; align-items: flex-start; width: min(65%, 710px); min-height: 320px; padding: clamp(26px, 3.8vw, 50px); animation: text-arrive 420ms ease both; }
.carousel-content h2 { max-width: 620px; margin-top: 8px; color: #283b32; font-size: clamp(27px,3.7vw,47px); font-weight: 800; line-height: 1.23; letter-spacing: -.045em; text-wrap: balance; }
.carousel-description { max-width: 470px; margin-top: 10px; color: #526359; font-size: 14px; }
.hero-link { display: inline-flex; align-items: center; gap: 12px; margin-top: 18px; padding: 9px 13px; border: 1px solid #e5ebdb; border-radius: 11px; color: #37533f; background: #fffdf6e8; box-shadow: 0 3px 12px #172f2310; font-size: 12px; font-weight: 750; transition: background .16s, transform .16s; }
.hero-link:hover { background: #fff; transform: translateY(-1px); }
.carousel-arrows { position: absolute; inset: 0 14px 52px; display: flex; align-items: center; justify-content: space-between; pointer-events: none; }
.carousel-arrow { display: inline-grid; place-items: center; width: 38px; height: 38px; padding: 0; border: 1px solid #ffffffba; border-radius: 50%; background: #fffaf0d9; color: #45584d; box-shadow: 0 3px 12px #30452916; cursor: pointer; pointer-events: auto; transition: background .15s, transform .15s; }
.carousel-arrow:hover { background: #fff; transform: scale(1.06); }
.carousel-bottom { position: absolute; right: 22px; bottom: 16px; left: clamp(20px,3.8vw,50px); display: flex; align-items: center; gap: 13px; }
.carousel-dots { display: flex; align-items: center; gap: 7px; }
.carousel-dot { display: inline-grid; place-items: center; height: 23px; min-width: 18px; padding: 0; border: 0; background: transparent; cursor: pointer; }
.carousel-dot span { display: block; width: 7px; height: 7px; border-radius: 10px; background: #64786c76; transition: width .2s ease, background .2s ease; }
.carousel-dot:hover span { background: var(--deck-accent); }
.carousel-dot.selected span { width: 26px; background: var(--deck-accent); }
.carousel-toggle { display: inline-grid; place-items: center; width: 27px; height: 27px; margin-left: auto; padding: 0; border: 1px solid #ffffffba; border-radius: 50%; background: #fffaf0d9; color: #45584d; box-shadow: 0 3px 12px #30452916; transition: background .15s; }
.carousel-toggle:hover { background: #fff; }
@keyframes photograph-arrive { from { opacity: .52; transform: scale(1.018); } to { opacity: 1; transform: scale(1); } }
@keyframes text-arrive { from { opacity: .55; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
@media (max-width: 700px) {
  .campus-carousel { margin-bottom: 13px; }
  .carousel-card { min-height: 330px; border-radius: 19px; }
  .carousel-image img { object-position: center; }
  .carousel-wash, .tone-lavender .carousel-wash, .tone-peach .carousel-wash, .tone-blue .carousel-wash { background: linear-gradient(90deg,#f8f6eeea 0%,#f8f6eed7 49%,#f8f6ee63 100%), linear-gradient(0deg,#f8f6ee4d,transparent 35%); }
  .carousel-content { width: 90%; min-height: 330px; padding: 22px 21px 47px; }
  .carousel-content h2 { max-width: 330px; font-size: clamp(25px,7.4vw,34px); }
  .carousel-description { max-width: 330px; font-size: 13px; }
  .carousel-arrows { inset: auto 12px 50px; align-items: center; justify-content: flex-end; gap: 7px; }
  .carousel-arrow { width: 33px; height: 33px; }
  .carousel-bottom { right: 14px; bottom: 10px; left: 16px; gap: 7px; }
  .carousel-dots { gap: 4px; }
  .carousel-toggle { width: 25px; height: 25px; }
}
@media (prefers-reduced-motion: reduce) { .carousel-image, .carousel-content { animation: none; } .hero-link, .carousel-arrow, .carousel-dot span { transition: none; } }
</style>
