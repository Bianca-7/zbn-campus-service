import { createRouter, createWebHashHistory } from 'vue-router'
import Home from './features/Home.vue'
import Notices from './features/Notices.vue'
import Schedule from './features/Schedule.vue'
import Community from './features/Community.vue'
import Profile from './features/Profile.vue'
import AuthPage from './features/AuthPage.vue'
import { isSignedIn } from './state/session.js'

const communityRoutes = [
  ['errands', '校园跑腿', '跑腿详情', '发布跑腿'],
  ['lost', '失物招领', '物品详情', '发布信息'],
  ['questions', '校园问答', '问题详情', '我要提问'],
].flatMap(([section, title, detail, create]) => [
  { path: `/${section}`, component: Community, props: { section, mode: 'list' }, meta: { title } },
  { path: `/${section}/new`, component: Community, props: { section, mode: 'new' }, meta: { title: create } },
  { path: `/${section}/:id/edit`, component: Community, props: { section, mode: 'edit' }, meta: { title: '编辑记录' } },
  { path: `/${section}/:id`, component: Community, props: { section, mode: 'detail' }, meta: { title: detail } },
])

const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', component: Home, meta: { title: '校园首页' } },
    { path: '/search', name: 'search', component: () => import('./features/SearchPage.vue'), meta: { title: '校园搜索' } },
    { path: '/notices', component: Notices, props: { mode: 'list' }, meta: { title: '校园公告' } },
    { path: '/notices/favorites', component: Notices, props: { mode: 'favorites' }, meta: { title: '收藏公告' } },
    { path: '/notices/:id', component: Notices, props: { mode: 'detail' }, meta: { title: '公告详情' } },
    ...communityRoutes,
    { path: '/schedule', component: Schedule, props: { mode: 'list' }, meta: { title: '我的课表' } },
    { path: '/schedule/new', component: Schedule, props: { mode: 'new' }, meta: { title: '添加课程' } },
    { path: '/schedule/:id/edit', component: Schedule, props: { mode: 'edit' }, meta: { title: '编辑课程' } },
    { path: '/me', component: Profile, props: { mode: 'profile' }, meta: { title: '个人中心' } },
    { path: '/wallet', component: () => import('./features/Wallet.vue'), meta: { title: '我的钱包' } },
    { path: '/login', name: 'login', component: AuthPage, props: { mode: 'login' }, meta: { title: '登录', authPage: true } },
    { path: '/register', name: 'register', component: AuthPage, props: { mode: 'register' }, meta: { title: '注册', authPage: true } },
    { path: '/account', redirect: { name: 'login' } },
    { path: '/messages', component: Profile, props: { mode: 'messages' }, meta: { title: '校园消息' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(to => {
  if (!to.meta.authPage && !isSignedIn.value) {
    return { name: 'login', query: to.fullPath === '/' ? {} : { next: to.fullPath } }
  }
})

router.afterEach(to => { document.title = `${to.meta.title} · 掌上校园` })
export default router