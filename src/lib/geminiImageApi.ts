import type { ApiProfile } from '../types'
import { loadImage } from './canvasImage'
import { GEMINI_URL, DEFAULT_GEMINI_MODEL, geminiOptions, geminiParams, isGeminiImageModel } from './geminiModels'
import type { CallApiOptions, CallApiResult } from './imageApiShared'

async function geminiRequest(path: string, key: string, signal: AbortSignal, body?: string) {
  if (!key.trim()) throw new Error('请填写 Gemini API 密钥')
  const response = await fetch(`${GEMINI_URL}/${path.replace(/^\/+/, '')}`, {
    method: body ? 'POST' : 'GET', signal, body, redirect: 'error',
    headers: {
      'x-goog-api-key': key.trim(),
      ...(body ? { 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' } : {}),
    },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data || data.error) {
    const message = String(data?.error?.message || response.statusText || '无效响应').split(key.trim()).join('***')
    throw new Error(`Gemini (${response.status})：${message}`)
  }
  return data
}

export async function listGeminiModels(key: string, signal: AbortSignal) {
  const ids = new Set<string>()
  const tokens = new Set<string>()
  let token = ''
  do {
    if (tokens.has(token)) throw new Error('Gemini 模型列表分页异常')
    tokens.add(token)
    const query = new URLSearchParams({ pageSize: '100' })
    if (token) query.set('pageToken', token)
    const page = await geminiRequest(`models?${query}`, key, signal)
    for (const model of page.models ?? []) {
      const id = String(model.name ?? '').replace(/^models\//, '')
      if (isGeminiImageModel(id)) ids.add(id)
    }
    token = page.nextPageToken
  } while (token)
  return [...ids].sort((a, b) => Number(b === DEFAULT_GEMINI_MODEL) - Number(a === DEFAULT_GEMINI_MODEL))
}

function imageInput(url: string, reference?: string) {
  const match = /^data:(image\/(?:png|jpeg|webp|heic|heif));base64,/i.exec(url)
  if (!match || !url.slice(match[0].length)) throw new Error('Gemini 参考图请使用 PNG、JPEG、WebP、HEIC 或 HEIF')
  return {
    type: 'image', mime_type: match[1], data: url.slice(match[0].length),
    annotations: reference ? [{ type: 'image_metadata', reference_type: reference }] : undefined,
  }
}

export function convertGeminiMask(data: Uint8ClampedArray) {
  let edited = false
  for (let i = 0; i < data.length; i += 4) {
    const value = data[i + 3] < 128 ? 255 : 0
    if (value) edited = true
    data[i] = data[i + 1] = data[i + 2] = value
    data[i + 3] = 255
  }
  if (!edited) throw new Error('请重新涂抹需要编辑的区域')
}

async function maskInput(url: string) {
  const mask = await loadImage(url)
  const canvas = document.createElement('canvas')
  canvas.width = mask.naturalWidth
  canvas.height = mask.naturalHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持 Canvas')
  ctx.drawImage(mask, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  convertGeminiMask(pixels.data)
  ctx.putImageData(pixels, 0, 0)
  return imageInput(canvas.toDataURL('image/png'), 'mask')
}

interface OutputStep {
  type: string
  content?: { type: string; mime_type?: string; data?: string; text?: string }[]
}

export async function callGeminiImageApi(opts: CallApiOptions, profile: ApiProfile): Promise<CallApiResult> {
  const { inputImageDataUrls, maskDataUrl, params, prompt } = opts
  const model = profile.model.trim()
  if (!isGeminiImageModel(model)) throw new Error('请选择 Gemini 图像模型')
  const { banana3, legacy } = geminiOptions(model)
  if (inputImageDataUrls.length > 14) throw new Error('Gemini 最多支持 14 张参考图')
  if (maskDataUrl && (!banana3 || !inputImageDataUrls.length)) throw new Error('遮罩编辑需要 Nano Banana 3 和一张主图')
  const images = inputImageDataUrls.map((url, i) => imageInput(url, maskDataUrl && !i ? 'base_image' : undefined))
  if (maskDataUrl) images.splice(1, 0, await maskInput(maskDataUrl))
  const config = geminiParams(model, params)
  const body = JSON.stringify({
    model, store: false,
    input: [...images, { type: 'text', text: prompt }],
    generation_config: config.geminiThinking ? { thinking_level: config.geminiThinking } : undefined,
    response_format: {
      type: 'image', aspect_ratio: config.geminiRatio,
      image_size: legacy ? undefined : config.geminiSize,
      mime_type: `image/${config.output_format}`, background: config.background,
    },
  })
  const timeout = config.geminiSize === '8K' ? Math.max(300, profile.timeout) : profile.timeout
  async function generate() {
    const data = await geminiRequest('interactions', profile.apiKey, AbortSignal.timeout(timeout * 1000), body)
    const steps: OutputStep[] = data.steps ?? []
    const parts = steps.filter(step => step.type === 'model_output').flatMap(step => step.content ?? [])
    const output = parts.flatMap(part => {
      const mime = part.mime_type ?? `image/${config.output_format}`
      return part.type === 'image' && part.data && /^image\/(png|jpeg|webp)$/.test(mime)
        ? [`data:${mime};base64,${part.data}`] : []
    })
    if (!output.length) throw new Error(parts.find(p => p.type === 'text')?.text || 'Gemini 未返回图片，请检查提示词或模型权限')
    return output
  }
  const count = Math.min(10, Math.max(1, params.n || 1))
  const results = await Promise.allSettled(Array.from({ length: count }, generate))
  const output = results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
  const failed = results.find(result => result.status === 'rejected')
  if (!output.length) throw failed?.reason
  return { images: output, warning: failed ? `部分 Gemini 请求失败：${failed.reason.message}` : undefined }
}
