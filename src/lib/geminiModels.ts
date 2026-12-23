import type { TaskParams } from '../types'
import { FIXED_API_URL } from './devProxy'

export const GEMINI_URL = `${FIXED_API_URL}/v1beta`
export const DEFAULT_GEMINI_MODEL = 'gemini-nano-banana-3'

export function isGeminiImageModel(id: string) {
  return /^gemini-(?:nano-banana-\d+(?:\.\d+)?|\d+(?:\.\d+)?-(?:flash(?:-lite)?|pro)-image)(?:-[\w.-]+)?$/.test(id)
}

export function geminiOptions(model: string) {
  const banana3 = /^gemini-nano-banana-3(?:-|$)/.test(model)
  const flash = model.startsWith('gemini-3.1-flash-image')
  const legacy = model.startsWith('gemini-2.5-')
  const ratios = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']
  if (flash || model.startsWith('gemini-nano-banana-')) ratios.push('1:4', '4:1', '1:8', '8:1')
  const sizes = legacy ? ['1K'] : ['1K', '2K', '4K']
  if (banana3) sizes.push('8K')
  if (flash) sizes.unshift('512')
  const thinking = model.startsWith('gemini-nano-banana-') ? ['minimal', 'medium', 'high']
    : flash || model.startsWith('gemini-3.1-flash-lite-image') ? ['minimal', 'high'] : []
  return { banana3, legacy, ratios, sizes, thinking }
}

export function geminiParams(model: string, params: TaskParams) {
  const { banana3, ratios, sizes, thinking } = geminiOptions(model)
  const background = banana3 ? params.background : undefined
  return {
    geminiSize: params.geminiSize && sizes.includes(params.geminiSize) ? params.geminiSize : '1K',
    geminiRatio: params.geminiRatio && ratios.includes(params.geminiRatio) ? params.geminiRatio : undefined,
    geminiThinking: params.geminiThinking && thinking.includes(params.geminiThinking) ? params.geminiThinking : undefined,
    background,
    output_format: params.output_format === 'jpeg' && background !== 'transparent' ? 'jpeg' : 'png',
  } as const
}
