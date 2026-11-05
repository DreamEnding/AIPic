import type { ApiProfile, TaskParams } from '../types'

export function isGptImage26Model(model: string) {
  return /^gpt-image-2\.6-(sunburst|flare)$/.test(model)
}

export function supportsImage26Features(profile: ApiProfile) {
  return profile.provider === 'openai' && profile.apiMode === 'images' && !profile.codexCli && isGptImage26Model(profile.model)
}

export function supportsExtendedImageQuality(profile: ApiProfile) {
  return profile.provider === 'openai' && profile.apiMode === 'images' && !profile.codexCli && (isGptImage26Model(profile.model) || /^gpt-image-2\.5-(sunburst|flare)(?:-\d{4}-\d{2}-\d{2})?$/.test(profile.model))
}

export function supportsMarkupEdits(profile: ApiProfile) {
  return supportsExtendedImageQuality(profile)
}

export function isGenerationOnlyFormat(format: TaskParams['output_format']) {
  return format === 'svg' || format === 'gif'
}

export function isLossyImageFormat(format: TaskParams['output_format']) {
  return format === 'jpeg' || format === 'webp'
}

export function validateImageFeatureParams(params: TaskParams, profile: ApiProfile, images: string[], hasMask = false) {
  const specialFormat = isGenerationOnlyFormat(params.output_format)
  if ((specialFormat || params.complexity !== undefined || params.frame_count !== undefined || params.frame_duration_ms !== undefined) && !supportsImage26Features(profile)) {
    throw new Error('这些功能需要 GPT-Image-2.6 Sunburst / Flare 的 Images API，且需关闭 Codex 兼容模式。')
  }
  if (params.edit_mode === 'markup' && !supportsMarkupEdits(profile)) throw new Error('标注引导需要 GPT-Image-2.5 / 2.6 的 Images API，且需关闭 Codex 兼容模式。')
  if (params.complexity !== undefined && !['low', 'medium', 'high'].includes(params.complexity)) throw new Error('复杂度必须为 low、medium 或 high。')
  if (specialFormat && (images.length || hasMask)) throw new Error('SVG / GIF 仅支持文生图，请移除输入图片和遮罩。')
  if (params.output_format === 'svg' && params.n !== 1) throw new Error('SVG 每次仅支持生成 1 张。')
  if (images.some((image) => /^data:image\/svg\+xml[;,]/i.test(image))) throw new Error('SVG 不能作为图像编辑输入，请先转换为 PNG。')
  if (params.output_format !== 'gif' && (params.frame_count !== undefined || params.frame_duration_ms !== undefined)) throw new Error('动画帧参数仅适用于 GIF。')
  if (params.frame_count !== undefined && (!Number.isInteger(params.frame_count) || params.frame_count < 2 || params.frame_count > 64)) throw new Error('GIF 帧数必须为 2–64 的整数。')
  if (params.frame_duration_ms !== undefined && (!Number.isInteger(params.frame_duration_ms) || params.frame_duration_ms < 20 || params.frame_duration_ms > 2000)) throw new Error('GIF 每帧时长必须为 20–2000 毫秒的整数。')
  if (params.output_format === 'gif' && params.size !== 'auto') {
    const match = /^(\d+)x(\d+)$/.exec(params.size)
    if (!match || match.slice(1).some((value) => !Number.isSafeInteger(Number(value)) || Number(value) <= 0 || Number(value) % 16 !== 0)) throw new Error('GIF 帧尺寸必须为正整数，且宽高均为 16 的倍数。')
  }
  if (params.edit_mode === 'markup' && (!hasMask || !images.length)) throw new Error('标注引导编辑需要输入图片和已绘制的局部区域。')
}
