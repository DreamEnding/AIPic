import type { ApiProfile } from '../types'

export const DEFAULT_IMAGES_MODEL = 'gpt-image-2.6-sunburst'
/** Images API 生成 SVG 时必填的 svg.model（负责编写 SVG 的文本模型） */
export const DEFAULT_SVG_MODEL = 'gpt-6.1-sol'
export const DEFAULT_FAL_MODEL = 'openai/gpt-image-2'

export function getImageGenerationModel(profile: ApiProfile) {
  return profile.provider === 'openai' && profile.apiMode === 'responses'
    ? profile.imageGenerationModel?.trim() ?? ''
    : profile.model
}
