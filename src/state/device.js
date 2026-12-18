import { Capacitor } from '@capacitor/core'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Geolocation } from '@capacitor/geolocation'

export const nativeDevice = Capacitor.isNativePlatform()

export async function locate() {
  if (nativeDevice) {
    const { location, coarseLocation } = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] })
    if (location !== 'granted' && coarseLocation !== 'granted') throw new Error('位置权限未开启，请在系统设置中授权或手动填写。')
  } else if (!window.isSecureContext || !navigator.geolocation) {
    throw new Error('请使用 HTTPS 或 localhost 定位，或手动填写地点。')
  }
  try {
    const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 12000, maximumAge: 30000 })
    const { latitude, longitude } = position.coords
    return `纬度 ${latitude.toFixed(5)}，经度 ${longitude.toFixed(5)}`
  } catch (error) {
    if (error.code === 1 || error.code === 'OS-PLUG-GLOC-0003') throw new Error('位置权限未开启，请授权或手动填写。')
    throw new Error('暂时无法取得位置，请检查设备定位服务，或手动填写地点。')
  }
}

const MAX_CAPTURE_LENGTH = 1500000

export async function capture() {
  const photo = await Camera.getPhoto({ source: CameraSource.Camera, resultType: CameraResultType.DataUrl, quality: 72, width: 760, height: 760, correctOrientation: true })
  if (!photo.dataUrl) throw new Error('无法读取相机照片，请重试。')
  return photo.dataUrl.length > MAX_CAPTURE_LENGTH ? compressImage(photo.dataUrl) : photo.dataUrl
}

export async function uploadImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif', 'image/heic', 'image/heif'].includes(file.type)) throw new Error('请选择相机照片或常见图片格式。')
  if (file.size > 15 * 1024 * 1024) throw new Error('图片大小应小于 15 MB。')
  const url = URL.createObjectURL(file)
  try { return await compressImage(url) } finally { URL.revokeObjectURL(url) }
}

async function compressImage(src) {
  const image = new Image()
  image.src = src
  try { await image.decode() } catch { throw new Error('无法读取此图片，请换一张。') }
  const scale = Math.min(1, 760 / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.64)
}
