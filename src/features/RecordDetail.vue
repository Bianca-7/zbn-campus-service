<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, Check, ChevronLeft, Clock, MapPin, MessageCircle, Star } from 'lucide-vue-next'
import { abandonOrder, acceptAnswer, acceptOrder, cancelOrder, canEditRecord, claimStatus, confirmOrder, decideClaim, deleteRecord, deliverOrder, escrowStatus, isOrderParty, lostStatus, orderStatus, replyTo, requestClaim, reviewOrder, sections, sendOrderMessage, withdrawClaim } from '../state/community.js'
import { currentUser, notify, userName } from '../state/session.js'
import { formatDate } from '../state/storage.js'
import { lostPhotos, photoUrl } from '../state/lostPhotos.js'

const props = defineProps({ section: String, record: Object })
const router = useRouter()
const photos = computed(() => lostPhotos(props.record))
const submittedText = ref('')
const chatText = ref('')
const reviewText = ref('')
const stars = ref(5)
const error = ref('')
const confirmDelete = ref(false)
const info = computed(() => sections[props.section])
const author = computed(() => props.record?.author === currentUser.value.id)
const canDelete = computed(() => Boolean(props.record) && author.value && (props.section !== 'errands' || ['open', 'cancelled'].includes(props.record.status)))
const canEdit = computed(() => Boolean(props.record) && canEditRecord(props.section, props.record))
const orderParty = computed(() => props.section === 'errands' && props.record && isOrderParty(props.record))
const ownPendingClaim = computed(() => props.record?.claims?.some(item => item.user === currentUser.value.id && item.status === 'pending'))
const visibleClaims = computed(() => {
  const claims = props.record?.claims ?? []
  return author.value ? claims : claims.filter(item => item.user === currentUser.value.id)
})
const answers = computed(() => [...(props.record?.answers ?? [])].sort((a,b) => Number(b.id === props.record.best) - Number(a.id === props.record.best)))
watch(currentUser, () => { submittedText.value = ''; chatText.value = ''; reviewText.value = ''; stars.value = 5; error.value = ''; confirmDelete.value = false })

async function act(action, message) {
  error.value = ''
  try {
    if (!await action()) { error.value = '操作未能保存，请刷新后检查填写内容、身份和记录状态。'; return false }
    notify(message)
    return true
  } catch {
    error.value = '操作未能完成，请稍后重试。'
    return false
  }
}

function cancel() {
  if (window.confirm('确认取消这个跑腿订单吗？')) act(() => cancelOrder(props.record), '订单已取消')
}

function abandon() {
  if (window.confirm('放弃后订单会重新开放，聊天记录将清空。是否继续？')) act(() => abandonOrder(props.record), '已放弃接单')
}

function withdraw() {
  if (window.confirm('确认撤回这条认领申请吗？')) act(() => withdrawClaim(props.record), '认领申请已撤回')
}

async function remove() {
  confirmDelete.value = false
  if (!await deleteRecord(props.section, props.record)) { error.value = '当前身份无法删除此记录，或删除未能保存。'; return }
  notify('记录已删除')
  await router.replace(`/${props.section}`)
}

async function submitChat() {
  if (await act(() => sendOrderMessage(props.record, chatText.value), '消息已发送')) chatText.value = ''
}

async function submitReview() {
  if (await act(() => reviewOrder(props.record, stars.value, reviewText.value), '评价已提交')) reviewText.value = ''
}

async function submitClaim() {
  if (await act(() => requestClaim(props.record, submittedText.value), '已发送认领请求')) submittedText.value = ''
}

async function submitAnswer() {
  if (await act(() => replyTo(props.record, submittedText.value), '回答已发布')) submittedText.value = ''
}
</script>

<template>
  <section>
    <RouterLink class="back-link" :to="`/${section}`"><ChevronLeft :size="17" /> {{ info.title }}</RouterLink>
    <div v-if="!record" class="panel empty-state">该记录不存在。</div>
    <div v-else class="detail-stack">
      <article class="panel detail">
        <div class="row-between">
          <div class="actions">
            <span class="chip" :class="section === 'errands' ? 'amber' : section === 'lost' ? 'blue' : 'plum'">{{ record.category }}</span>
            <span v-if="record.kind" class="chip">{{ record.kind }}</span>
            <span v-if="section === 'errands'" class="chip">{{ orderStatus[record.status] }}</span>
            <span v-if="section === 'lost'" class="chip">{{ lostStatus[record.status] }}</span>
            <span v-if="section === 'questions' && record.best" class="chip"><Check :size="14" /> 已解决</span>
          </div>
          <strong v-if="section === 'errands'" class="reward">¥{{ record.reward.toFixed(2) }}</strong>
        </div>
        <h1>{{ record.title }}</h1>
        <p class="muted">{{ userName(record.author) }} · {{ formatDate(record.at, true) }}</p>
        <p class="body-text">{{ record.description }}</p>
        <div v-if="section === 'errands'" class="location-info">
          <span><MapPin :size="16" /><span><small>取件</small><strong>{{ record.pickup }}</strong></span></span><ArrowRight :size="17" /><span><MapPin :size="16" /><span><small>送达</small><strong>{{ record.dropoff }}</strong></span></span>
        </div>
        <p v-if="section === 'errands'" class="muted escrow-line">
          <template v-if="record.escrow">酬谢 ¥{{ record.escrow.amount.toFixed(2) }} · {{ escrowStatus[record.escrow.status] }}</template>
          <template v-else-if="record.reward > 0">该订单创建于钱包功能上线前，未托管酬谢金额，完成时不会自动转账。</template>
        </p>
        <template v-if="section === 'lost'">
          <div class="actions muted"><span><MapPin :size="16" /> {{ record.place }}</span><span><Clock :size="16" /> {{ formatDate(record.eventAt, true) }}</span></div>
          <div v-if="photos.item || photos.location" class="detail-photos" :class="{ 'has-both': photos.item && photos.location }">
            <figure v-if="photos.item">
              <figcaption>物品实物图片</figcaption>
              <img :src="photoUrl(photos.item)" :alt="`${record.title}的实物图片`" class="detail-photo">
            </figure>
            <figure v-if="photos.location">
              <figcaption>{{ record.kind === '拾物' ? '捡到地点图片' : '遗失地点图片' }}</figcaption>
              <img :src="photoUrl(photos.location)" :alt="`${record.place}的地点图片`" class="detail-photo">
            </figure>
          </div>
        </template>
        <div v-if="section === 'errands'" class="actions">
          <button v-if="record.status === 'open' && !author" class="btn btn-primary" @click="act(() => acceptOrder(record), '接单成功')">接下订单</button>
          <button v-if="record.status === 'accepted' && record.runner === currentUser.id" class="btn btn-primary" @click="act(() => deliverOrder(record), '已通知发布者确认')">标记已送达</button>
          <button v-if="record.status === 'delivered' && author" class="btn btn-primary" @click="act(() => confirmOrder(record), '已确认送达')">确认送达</button>
          <button v-if="author && ['open', 'accepted'].includes(record.status)" class="btn btn-danger" @click="cancel">取消订单</button>
          <button v-if="record.status === 'accepted' && record.runner === currentUser.id" class="btn btn-danger" @click="abandon">放弃接单</button>
          <p v-if="record.runner" class="muted">接单人 · {{ userName(record.runner) }}</p>
        </div>
      </article>

      <div v-if="canEdit || canDelete" class="actions delete-actions">
        <RouterLink v-if="canEdit" class="btn btn-secondary" :to="`/${section}/${record.id}/edit`">编辑这条记录</RouterLink>
        <template v-if="canDelete">
          <button v-if="!confirmDelete" type="button" class="btn btn-danger" @click="confirmDelete = true">删除这条记录</button>
          <template v-else>
            <button type="button" class="btn btn-danger" @click="remove">确认删除</button>
            <button type="button" class="btn btn-secondary" @click="confirmDelete = false">取消</button>
          </template>
        </template>
      </div>

      <template v-if="section === 'errands' && orderParty">
        <section class="panel detail">
          <h2><MessageCircle :size="18" /> 联系对方</h2>
          <p v-if="!record.chat.length" class="muted">暂无消息，可在这里确认交接细节。</p>
          <div v-for="message in record.chat" :key="message.id" class="chat-message">
            <small class="muted">{{ userName(message.author) }} · {{ formatDate(message.at, true) }}</small><p class="body-text">{{ message.text }}</p>
          </div>
          <form class="stack" @submit.prevent="submitChat">
            <label class="field"><span class="field-label">消息内容</span><input v-model="chatText" class="input" maxlength="240" required></label><div><button type="submit" class="btn btn-secondary">发送消息</button></div>
          </form>
        </section>
        <section v-if="record.status === 'completed'" class="panel detail">
          <h2><Star :size="18" /> 订单互评</h2>
          <div v-for="[id, review] in Object.entries(record.reviews)" :key="id" class="chat-message"><strong>{{ userName(id) }} · {{ review.score }}/5 星</strong><p class="body-text">{{ review.text || '未填写评语' }}</p></div>
          <form v-if="!record.reviews[currentUser.id]" class="stack" @submit.prevent="submitReview">
            <label class="field"><span class="field-label">评分</span><select v-model="stars" class="input"><option v-for="score in [5,4,3,2,1]" :key="score" :value="score">{{ score }} 星</option></select></label>
            <label class="field"><span class="field-label">评语（可选）</span><textarea v-model="reviewText" class="input" maxlength="200" /></label>
            <div><button type="submit" class="btn btn-primary">提交评价</button></div>
          </form>
        </section>
      </template>

      <section v-if="section === 'lost'" class="panel detail">
        <h2>认领进度</h2>
        <p class="muted">{{ lostStatus[record.status] }} · {{ record.claims.filter(item => item.status === 'pending').length }} 位申请人待确认</p>
        <form v-if="record.status !== 'completed' && !author && !ownPendingClaim" class="stack" @submit.prevent="submitClaim">
          <label class="field"><span class="field-label">交接说明</span><textarea v-model="submittedText" class="input" maxlength="400" placeholder="说明物品特征或交接细节" required /></label>
          <div><button type="submit" class="btn btn-primary">{{ visibleClaims.length ? '重新申请认领' : '申请认领' }}</button></div>
        </form>
        <div v-if="visibleClaims.length" class="stack">
          <article v-for="claim in visibleClaims" :key="claim.user" class="chat-message">
            <div class="row-between"><strong>申请人 · {{ userName(claim.user) }}</strong><span class="chip">{{ claimStatus[claim.status] }}</span></div>
            <p class="body-text">{{ claim.text }}</p><small class="muted">{{ formatDate(claim.at, true) }}</small>
            <div v-if="author && claim.status === 'pending'" class="actions">
              <button class="btn btn-primary" @click="act(() => decideClaim(record, claim.user, true), '已确认认领')">确认认领</button>
              <button class="btn btn-secondary" @click="act(() => decideClaim(record, claim.user, false), '已拒绝申请')">拒绝申请</button>
            </div>
            <button v-else-if="!author && claim.status === 'pending'" class="btn btn-danger" @click="withdraw">撤回申请</button>
          </article>
        </div>
        <p v-else class="muted">暂无认领申请。</p>
      </section>

      <section v-if="section === 'questions'" class="panel detail">
        <h2>{{ answers.length }} 条回答</h2>
        <p v-if="!answers.length" class="muted">还没有回答，欢迎分享经验。</p>
        <article v-for="answer in answers" :key="answer.id" class="answer" :class="{ chosen: record.best === answer.id }">
          <div class="row-between">
            <strong>{{ userName(answer.author) }}</strong>
            <span v-if="record.best === answer.id" class="chip"><Check :size="14" /> 最佳回答</span>
            <button v-else-if="author && !record.best && answer.author !== record.author" class="btn btn-secondary" @click="act(() => acceptAnswer(record, answer.id), '已采纳最佳回答')">采纳回答</button>
          </div>
          <p class="body-text">{{ answer.text }}</p><small class="muted">{{ formatDate(answer.at, true) }}</small>
        </article>
        <form class="stack" @submit.prevent="submitAnswer">
          <label class="field"><span class="field-label">我的回答</span><textarea v-model="submittedText" class="input" maxlength="1200" required /></label>
          <div><button type="submit" class="btn btn-primary">发布回答</button></div>
        </form>
      </section>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
    </div>
  </section>
</template>

<style scoped>
.location-info { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); align-items: center; gap: 10px; background: var(--soft); border-radius: 10px; padding: 12px; }
.location-info > span { display: flex; align-items: center; gap: 7px; min-width: 0; overflow-wrap: anywhere; }
.location-info small { display: block; color: var(--muted); }
.reward { color: #9b521a; font-size: 22px; }
.escrow-line { font-size: 13px; }
.detail-photos { display: grid; gap: 12px; }
.detail-photos.has-both { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.detail-photos figure { margin: 0; min-width: 0; }
.detail-photos figcaption { font-size: 13px; font-weight: 700; margin-bottom: 5px; }
.detail-photo { width: 100%; max-height: 380px; border-radius: 9px; background: #f6f8f4; object-fit: contain; }
@media (max-width: 535px) { .detail-photos.has-both { grid-template-columns: 1fr; } }
.chat-message, .answer { background: #f7f9f5; border: 1px solid var(--line); border-radius: 9px; padding: 10px 12px; }
.answer.chosen { border-color: #a9cfb3; background: var(--soft); }
.answer p { margin: 6px 0; }
.delete-actions { justify-content: flex-end; }
</style>
