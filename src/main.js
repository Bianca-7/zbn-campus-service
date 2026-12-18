import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import { notify } from './state/session.js'
import './styles.css'

const app = createApp(App)
app.config.errorHandler = (error, instance, info) => {
  console.error('[掌上校园] 未捕获错误：', info, error)
  notify('操作未完成，请重试。')
}
app.use(router).mount('#app')