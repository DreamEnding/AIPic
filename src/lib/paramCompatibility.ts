import { DEFAULT_PARAMS, type AppSettings, type TaskParams } from '../types'
import { getActiveApiProfile } from './apiProfiles'
import { geminiParams } from './geminiModels'
import { normalizeCodexCliImageSize, normalizeImageSize } from './size'
import { isGenerationOnlyFormat, isLossyImageFormat, supportsExtendedImageQuality, supportsImage26Features, supportsMarkupEdits } from './imageModelCapabilities'

export const DEFAULT_FAL_IMAGE_SIZE = '1360x1024'
export const MAX_FAL_OUTPUT_IMAGES = 4
export const MAX_OPENAI_OUTPUT_IMAGES = 10

export function getOutputImageLimitForSettings(settings: AppSettings) {
  return getActiveApiProfile(settings).provider === 'fal' ? MAX_FAL_OUTPUT_IMAGES : MAX_OPENAI_OUTPUT_IMAGES
}

/** Preserve transparent backgrounds by selecting an output format that supports alpha. */
export function normalizeImageBackgroundParams(params: TaskParams): TaskParams {
  const background = params.background
  if (background === undefined) return params
  if (background !== 'auto' && background !== 'transparent' && background !== 'opaque') {
    return { ...params, background: undefined }
  }
  if (background === 'transparent' && params.output_format === 'jpeg') {
    return { ...params, output_format: 'png', output_compression: null }
  }
  return params
}

export function normalizeParamsForSettings(
  params: TaskParams,
  settings: AppSettings,
  options: { hasInputImages?: boolean; agent?: boolean } = {},
): TaskParams {
  const activeProfile = getActiveApiProfile(settings)
  const outputImageLimit = getOutputImageLimitForSettings(settings)
  params = completeTaskParams(params)
  const nextParams: TaskParams = {
    ...(activeProfile.provider === 'openai' ? normalizeImageBackgroundParams(params) : params),
    size: params.size,
    n: Math.min(outputImageLimit, Math.max(1, params.n || DEFAULT_PARAMS.n)),
  }

  if (!supportsImage26Features(activeProfile)) {
    nextParams.complexity = undefined
    nextParams.frame_count = undefined
    nextParams.frame_duration_ms = undefined
    if (isGenerationOnlyFormat(nextParams.output_format)) nextParams.output_format = 'png'
  }
  if (!supportsMarkupEdits(activeProfile)) nextParams.edit_mode = undefined
  if (!supportsExtendedImageQuality(activeProfile) && (nextParams.quality === 'xhigh' || nextParams.quality === 'max')) nextParams.quality = DEFAULT_PARAMS.quality
  if ((options.hasInputImages || options.agent) && isGenerationOnlyFormat(nextParams.output_format)) nextParams.output_format = 'png'
  if (nextParams.output_format === 'svg') nextParams.n = 1
  if (!options.hasInputImages) nextParams.edit_mode = undefined
  if (nextParams.output_format !== 'gif') {
    nextParams.frame_count = undefined
    nextParams.frame_duration_ms = undefined
  }

  if (activeProfile.provider === 'openai' && activeProfile.codexCli) {
    nextParams.size = normalizeCodexCliImageSize(nextParams.size)
    nextParams.quality = DEFAULT_PARAMS.quality
  }

  if (activeProfile.provider === 'gemini') {
    return {
      ...nextParams, ...geminiParams(activeProfile.model, nextParams),
      size: 'auto', quality: 'auto', moderation: 'auto', output_compression: null,
    }
  }

  if (activeProfile.provider === 'fal') {
    if (nextParams.background !== undefined) nextParams.background = undefined
    if (!options.hasInputImages && nextParams.size === 'auto') nextParams.size = DEFAULT_FAL_IMAGE_SIZE
    if (nextParams.quality === 'auto') nextParams.quality = 'high'
    nextParams.moderation = DEFAULT_PARAMS.moderation
    nextParams.output_compression = DEFAULT_PARAMS.output_compression
  }

  if (!isLossyImageFormat(nextParams.output_format)) {
    nextParams.output_compression = DEFAULT_PARAMS.output_compression
  }

  nextParams.size = normalizeImageSize(nextParams.size, nextParams.output_format) || DEFAULT_PARAMS.size

  return nextParams
}

export function completeTaskParams(params: Partial<TaskParams>): TaskParams {
  const next = { ...DEFAULT_PARAMS, ...params }
  // 上游旧配置用 auto 表示省略复杂度，并在所有格式中保存动画参数。
  if (String(next.complexity) === 'auto') delete next.complexity
  if (next.output_format !== 'gif') {
    delete next.frame_count
    delete next.frame_duration_ms
  }
  return next
}

export function getChangedParams(current: TaskParams, next: TaskParams): Partial<TaskParams> {
  const patch: Partial<TaskParams> = {}
  for (const key of Object.keys(next) as Array<keyof TaskParams>) {
    if (current[key] !== next[key]) {
      ;(patch as Record<keyof TaskParams, TaskParams[keyof TaskParams]>)[key] = next[key]
    }
  }
  return patch
}
