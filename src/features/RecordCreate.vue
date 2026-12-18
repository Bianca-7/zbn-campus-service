<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Camera, ChevronLeft, Crosshair, ImagePlus, X } from 'lucide-vue-next'
import { canEditRecord, createErrand, createRecord, records, sections, updateErrand, updateRecord } from '../state/community.js'
import { capture, locate, nativeDevice, uploadImage } from '../state/device.js'
import { deletePhoto, photoUrl, savePhoto } from '../state/lostPhotos.js'
import { currentUser, notify } from '../state/session.js'
import { balanceOf } from '../state/wallet.js'

const props = defineProps({ section: String, record: Object })
const router = useRouter()
const info = computed(() => sections[props.section])
const isEditing = computed(() => props.record !== null)
const canEdit = computed(() => !isEditing.value || canEditRecord(props.section, props.record))
const draft = reactive({ title: '', description: '', category: info.value.categories[0], pickup: '', dropoff: '', reward: 5, kind: '拾物', place: '', eventAt: '', itemImage: '', locationImage: '' })
const photoFields = [
  { field: 'itemImage', label: '物品实物图片', help: '清晰展示物品外观和特征。' },
  { field: 'locationImage', label: '捡到／遗失地点图片', help: '拍摄周边环境或明显地标，便于找到位置。' },
]
const cameraInputs = reactive({ itemImage: null, locationImage: null })
const galleryInputs = reactive({ itemImage: null, locationImage: null })
const previews = reactive({ itemImage: '', locationImage: '' })
const originalPhotos = reactive({ itemImage: '', locationImage: '' })
const pendingLocation = ref('')
const loadingPhoto = ref('')
const error = ref('')
const deviceError = ref('')
const balance = computed(() => balanceOf(currentUser.value.id))
watch(currentUser, () => { error.value = '' })
watch(() => props.record, record => {
  if (!record) return
  Object.assign(draft, {
    title: record.title,
    description: record.description,
    category: record.category,
    pickup: record.pickup ?? '',
    dropoff: record.dropoff ?? '',
    reward: record.reward ?? 5,
    kind: record.kind ?? '拾物',
    place: record.place ?? '',
    eventAt: inputDateTime(record.eventAt),
    itemImage: record.itemImage ?? '',
    locationImage: record.locationImage ?? '',
  })
  originalPhotos.itemImage = record.itemImage ?? ''
  originalPhotos.locationImage = record.locationImage ?? ''
  previews.itemImage = ''
  previews.locationImage = ''
}, { immediate: true })

function inputDateTime(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

async function fillLocation(field) {
  pendingLocation.value = field
  deviceError.value = ''
  try { draft[field] = await locate() } catch (problem) { deviceError.value = problem.message }
  finally { pendingLocation.value = '' }
}

async function takePhoto(field) {
  if (loadingPhoto.value) return
  if (!nativeDevice) { cameraInputs[field]?.click(); return }
  loadingPhoto.value = field
  deviceError.value = ''
  try { await applyPhoto(field, await capture()) }
  catch (problem) {
    if (!/cancel/i.test(problem.message)) deviceError.value = '无法拍照，请检查相机权限或改为选择图片。'
  } finally { loadingPhoto.value = '' }
}

async function selectPhoto(field, event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || loadingPhoto.value) return
  loadingPhoto.value = field
  deviceError.value = ''
  try { await applyPhoto(field, await uploadImage(file)) } catch (problem) { deviceError.value = problem.message }
  finally { loadingPhoto.value = '' }
}

async function applyPhoto(field, dataUrl) {
  const previous = draft[field]
  previews[field] = dataUrl
  draft[field] = await savePhoto(dataUrl)
  if (previous && previous !== draft[field] && previous !== originalPhotos[field]) deletePhoto(previous)
}

function clearPhoto(field) {
  if (draft[field] !== originalPhotos[field]) deletePhoto(draft[field])
  draft[field] = ''
  previews[field] = ''
}

async function submit() {
  if (loadingPhoto.value || pendingLocation.value) return
  error.value = ''
  const title = draft.title.trim()
  const description = draft.description.trim()
  if (!title || !description) { error.value = '请填写标题和说明。'; return }
  let fields
  if (props.section === 'errands') {
    const pickup = draft.pickup.trim()
    const dropoff = draft.dropoff.trim()
    const reward = Math.round(Number(draft.reward) * 100) / 100
    if (!pickup || !dropoff || !Number.isFinite(reward) || reward < 0 || reward > 1000) { error.value = '请填写取送地点与有效酬谢金额。'; return }
    if (!isEditing.value && reward > balance.value) { error.value = `钱包余额不足，当前余额 ${balance.value.toFixed(2)} 元，请先到我的钱包充值。`; return }
    fields = { pickup, dropoff, reward }
  } else if (props.section === 'lost') {
    const eventAt = new Date(draft.eventAt)
    const place = draft.place.trim()
    if (!place || !Number.isFinite(eventAt.getTime()) || eventAt.getTime() > Date.now()) { error.value = '请填写地点，并选择已经发生的时间。'; return }
    fields = { place, eventAt: eventAt.toISOString(), kind: draft.kind, itemImage: draft.itemImage, locationImage: draft.locationImage }
    if (!isEditing.value) Object.assign(fields, { status: 'open', claims: [] })
  } else {
    fields = isEditing.value ? {} : { best: '', answers: [] }
  }
  if (isEditing.value && !canEdit.value) { error.value = '当前身份或记录状态不可编辑。'; return }
  const expected = { title, category: draft.category, description, ...fields }
  let id
  if (props.section === 'errands') {
    try {
      if (isEditing.value) {
        await updateErrand(props.record.id, title, draft.category, description, fields)
        id = props.record.id
      } else {
        id = await createErrand(title, draft.category, description, fields)
      }
    } catch (exception) {
      error.value = exception.message || '发布未能保存，请稍后重试。'
      return
    }
  } else if (isEditing.value) {
    id = props.record.id
    if (!await updateRecord(props.section, id, title, draft.category, description, fields)) { error.value = '当前身份或记录状态不可编辑。'; return }
  } else {
    id = createRecord(props.section, title, draft.category, description, fields)
  }
  await nextTick()
  if (props.section !== 'errands') {
    const saved = records[props.section].value.find(item => item.id === id)
    const persisted = saved && Object.entries(expected).every(([key, value]) => JSON.stringify(saved[key]) === JSON.stringify(value))
    if (!persisted) {
      error.value = `本机存储空间不足，${isEditing.value ? '修改' : '发布'}未保存。请删除旧记录或清空本机数据后重试。`
      return
    }
  }
  if (isEditing.value && props.section === 'lost') {
    for (const field of ['itemImage', 'locationImage']) {
      if (originalPhotos[field] && originalPhotos[field] !== draft[field]) deletePhoto(originalPhotos[field])
    }
  }
  notify(isEditing.value ? '修改已保存' : '发布成功')
  router.push(`/${props.section}/${id}`)
}
</script>

<template>
  <section>
    <RouterLink class="back-link" :to="record ? `/${section}/${record.id}` : `/${section}`"><ChevronLeft :size="17" /> {{ info.title }}</RouterLink>
    <div class="page-heading"><div><h1>{{ isEditing ? '编辑记录' : info.post }}</h1><p class="muted">{{ isEditing ? '仅作者可修改已发布内容' : `以 ${currentUser.name} 的身份发布` }}</p></div></div>
    <form v-if="canEdit" class="panel form-panel" @submit.prevent="submit">
      <label class="field"><span class="field-label">标题</span><input v-model="draft.title" class="input" required maxlength="65"></label>
      <div class="form-grid">
        <label class="field"><span class="field-label">{{ section === 'questions' ? '话题' : '分类' }}</span><select v-model="draft.category" class="input"><option v-for="category in info.categories" :key="category">{{ category }}</option></select></label>
        <label v-if="section === 'errands'" class="field"><span class="field-label">酬谢金额（元）</span><input v-model.number="draft.reward" class="input" type="number" min="0" max="1000" step="0.01" required><small>发布后从钱包余额托管，确认送达后转给接单人。当前余额 ¥{{ balance.toFixed(2) }}。</small></label>
        <label v-if="section === 'lost'" class="field"><span class="field-label">发布类型</span><select v-model="draft.kind" class="input"><option>拾物</option><option>失物</option></select></label>
      </div>
      <template v-if="section === 'errands'">
        <div v-for="[field, label] in [['pickup', '取件地点'], ['dropoff', '送达地点']]" :key="field" class="field">
          <label class="field-label" :for="`place-${field}`">{{ label }}</label>
          <div class="location-row"><input :id="`place-${field}`" v-model="draft[field]" class="input" required maxlength="100" placeholder="填写楼栋，或使用定位"><button type="button" class="btn btn-secondary" :disabled="!!pendingLocation" @click="fillLocation(field)"><Crosshair :size="16" /> {{ pendingLocation === field ? '定位中…' : '使用定位' }}</button></div>
        </div>
        <p class="muted helper">设备定位会填入当前位置的经纬度，也可手动填写具体楼栋。</p>
      </template>
      <template v-if="section === 'lost'">
        <div class="form-grid">
          <label class="field"><span class="field-label">{{ draft.kind === '拾物' ? '拾到地点' : '遗失地点' }}</span><input v-model="draft.place" class="input" required maxlength="80"></label>
          <label class="field"><span class="field-label">{{ draft.kind === '拾物' ? '拾到时间' : '遗失时间' }}</span><input v-model="draft.eventAt" class="input" type="datetime-local" required></label>
        </div>
      </template>
      <label class="field"><span class="field-label">{{ section === 'questions' ? '问题描述' : '详细说明' }}</span><textarea v-model="draft.description" class="input" required maxlength="1500" /></label>
      <div v-if="section === 'lost'" class="lost-photo-grid">
        <section v-for="{ field, label, help } in photoFields" :key="field" class="photo-uploader panel">
          <div class="photo-heading"><Camera :size="18" /><strong>{{ label }}<span class="optional-label">选填</span></strong></div>
          <p class="muted photo-help">{{ help }}</p>
          <input :ref="element => cameraInputs[field] = element" :aria-label="`用相机拍摄${label}`" class="hidden-input" type="file" accept="image/*" capture="environment" @change="selectPhoto(field, $event)">
          <input :ref="element => galleryInputs[field] = element" :aria-label="`从相册选择${label}`" class="hidden-input" type="file" accept="image/*" @change="selectPhoto(field, $event)">
          <div class="actions">
            <button type="button" class="btn btn-secondary" :aria-label="`拍摄${label}`" :disabled="!!loadingPhoto" @click="takePhoto(field)"><Camera :size="16" /> 拍照</button>
            <button type="button" class="btn btn-secondary" :aria-label="`选择${label}`" :disabled="!!loadingPhoto" @click="galleryInputs[field]?.click()"><ImagePlus :size="16" /> 从相册选择</button>
            <button v-if="previews[field] || draft[field]" type="button" class="btn btn-secondary" :aria-label="`清除${label}`" :disabled="!!loadingPhoto" @click="clearPhoto(field)"><X :size="16" /> 清除</button>
          </div>
          <small v-if="loadingPhoto === field" role="status">图片处理中…</small>
          <figure v-if="previews[field] || draft[field]" class="photo-preview">
            <img :src="previews[field] || photoUrl(draft[field])" :alt="`${label}预览`">
            <figcaption>{{ label }}预览</figcaption>
          </figure>
        </section>
        <p class="muted privacy-note">图片会压缩后保存在本机。拍照时请避免包含他人面部、宿舍门牌或其他隐私信息。</p>
      </div>
      <p v-if="deviceError" class="error-text" role="alert">{{ deviceError }}</p>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <div><button type="submit" class="btn btn-primary" :disabled="loadingPhoto || !!pendingLocation">{{ isEditing ? '保存修改' : '确认发布' }}</button></div>
    </form>
    <div v-else class="panel empty-state">记录不存在、当前状态已锁定，或当前身份不可编辑。</div>
  </section>
</template>

<style scoped>
.location-row { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 8px; }
.helper, .photo-help, .privacy-note { font-size: 12px; }
.hidden-input { display: none; }
.lost-photo-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 11px; }
.photo-uploader { min-width: 0; padding: 13px; display: grid; gap: 8px; align-content: start; box-shadow: none; }
.photo-heading { display: flex; align-items: center; gap: 7px; font-size: 13px; color: #345841; }
.optional-label { margin-left: 6px; font-size: 11px; font-weight: 500; color: var(--muted); }
.photo-help { min-height: 36px; }
.photo-preview { margin: 2px 0 0; }
.photo-preview img { width: 100%; height: 148px; object-fit: cover; border-radius: 8px; }
.photo-preview figcaption { padding-top: 4px; font-size: 11px; color: var(--muted); }
.privacy-note { grid-column: 1 / -1; }
@media (max-width: 535px) { .lost-photo-grid { grid-template-columns: 1fr; } .photo-help { min-height: 0; } }
</style>
