import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultOpenAIProfile, DEFAULT_SETTINGS, normalizeSettings } from '../lib/apiProfiles'
import { normalizeParamsForSettings } from '../lib/paramCompatibility'
import { validateImageFeatureParams } from '../lib/imageModelCapabilities'
import { DEFAULT_PARAMS, type ApiProfile, type TaskParams } from '../types'
import Image26Options from './Image26Options'
import RetouchOutputSettings from './retouch/OutputSettings'

vi.mock('../store', () => ({ useStore: () => null }))

function renderOutput(profile: ApiProfile, params: TaskParams = DEFAULT_PARAMS) {
  const props: ComponentProps<typeof RetouchOutputSettings> = {
    params, setParams: vi.fn(), outputSizeOptions: [], activeOutputSizeId: 'auto',
    setSelectedOutputRatio: vi.fn(), outputSizeRatio: '1:1', showToast: vi.fn(),
    showSizePicker: false, setShowSizePicker: vi.fn(), activeProfile: profile,
    qualityLocked: profile.codexCli, effectiveQuality: params.quality,
    isTextToImage: true, handleSubmit: async () => {}, submitLabel: '生成图像',
  }
  return renderToStaticMarkup(<RetouchOutputSettings {...props} />)
}

describe('model-specific image controls', () => {
  it('shows only the applicable Nano Banana controls', () => {
    const profile = createDefaultOpenAIProfile({ provider: 'gemini', model: 'gemini-nano-banana-3' })
    const html = renderOutput(profile)
    for (const label of ['8K', '透明 PNG', '1:8', '思考级别']) expect(html).toContain(label)
    for (const label of ['修图质量', '设置尺寸', 'SVG', 'GIF']) expect(html).not.toContain(label)
    const legacy = renderOutput({ ...profile, model: 'gemini-2.5-flash-image' })
    for (const label of ['8K', '透明 PNG', '1:8', '思考级别']) expect(legacy).not.toContain(label)
  })

  it.each(['gpt-image-2.6', 'gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'])('shows all supported generation controls for %s', (model) => {
    const html = renderOutput(createDefaultOpenAIProfile({ model }), { ...DEFAULT_PARAMS, output_format: 'gif' })
    for (const label of ['>SVG<', '>GIF<', '>超高<', '>极致<', '复杂度', '动画帧数', '每帧时长']) expect(html).toContain(label)
  })

  it('preserves GPT Image 2.6 feature parameters and shows markup controls for the base model', () => {
    const profile = createDefaultOpenAIProfile({ model: 'gpt-image-2.6' })
    const settings = normalizeSettings({ ...DEFAULT_SETTINGS, profiles: [profile], activeProfileId: profile.id })
    const params: TaskParams = { ...DEFAULT_PARAMS, output_format: 'gif', complexity: 'medium', frame_count: 12, frame_duration_ms: 150, quality: 'max' }
    expect(normalizeParamsForSettings(params, settings)).toMatchObject(params)
    expect(renderToStaticMarkup(<Image26Options profile={profile} params={DEFAULT_PARAMS} setParams={vi.fn()} isTextToImage={false} />)).toContain('标注引导')
    const editParams: TaskParams = { ...DEFAULT_PARAMS, edit_mode: 'markup', complexity: 'high', quality: 'max' }
    expect(normalizeParamsForSettings(editParams, settings, { hasInputImages: true })).toMatchObject(editParams)
    expect(() => validateImageFeatureParams(editParams, profile, ['data:image/png;base64,AA=='], true)).not.toThrow()
  })

  it.each(['gpt-image-2', 'gpt-image-2-2026-04-21', 'gpt-image-1.5', 'gpt-image-1-mini', 'gpt-image-1', 'gpt-image-2.60', 'gpt-image-2.6-unknown', 'grok-imagine-image', 'unknown-model'])('hides unsupported controls for %s even with stale 2.6 parameters', (model) => {
    const profile = createDefaultOpenAIProfile({ model })
    const params: TaskParams = { ...DEFAULT_PARAMS, output_format: 'gif', complexity: 'high', frame_count: 12, frame_duration_ms: 150, quality: 'max', edit_mode: 'markup' }
    const html = renderOutput(profile, params) + renderToStaticMarkup(<Image26Options profile={profile} params={params} setParams={vi.fn()} isTextToImage={false} />)
    for (const label of ['>SVG<', '>GIF<', '>超高<', '>极致<', '复杂度', '动画帧数', '每帧时长', '标注引导']) expect(html).not.toContain(label)
    const settings = normalizeSettings({ ...DEFAULT_SETTINGS, profiles: [profile], activeProfileId: profile.id })
    expect(normalizeParamsForSettings(params, settings, { hasInputImages: true })).toMatchObject({ output_format: 'png', quality: 'auto', complexity: undefined, frame_count: undefined, frame_duration_ms: undefined, edit_mode: undefined })
  })

  it.each(['gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst-2026-09-08', 'gpt-image-2.5-flare-2026-09-08'])('keeps 2.5 quality and markup but hides 2.6 generation controls for %s', (model) => {
    const profile = createDefaultOpenAIProfile({ model })
    const params: TaskParams = { ...DEFAULT_PARAMS, output_format: 'gif', complexity: 'medium', frame_count: 12, frame_duration_ms: 150, edit_mode: 'markup', quality: 'max' }
    const html = renderOutput(profile, params) + renderToStaticMarkup(<Image26Options profile={profile} params={params} setParams={vi.fn()} isTextToImage={false} />)
    for (const label of ['>SVG<', '>GIF<', '复杂度', '动画帧数', '每帧时长', '>GPT Image 2.6<']) expect(html).not.toContain(label)
    for (const label of ['>超高<', '>极致<', '标注引导']) expect(html).toContain(label)
    const settings = normalizeSettings({ ...DEFAULT_SETTINGS, profiles: [profile], activeProfileId: profile.id })
    const normalized = normalizeParamsForSettings(params, settings, { hasInputImages: true })
    expect(normalized).toMatchObject({ output_format: 'png', quality: 'max', edit_mode: 'markup', complexity: undefined, frame_count: undefined, frame_duration_ms: undefined })
    expect(() => validateImageFeatureParams(normalized, profile, ['data:image/png;base64,AA=='], true)).not.toThrow()
  })

  it.each([{ apiMode: 'responses' as const }, { codexCli: true }, { provider: 'custom-test' }])('hides special controls for unsupported API configurations: %j', (patch) => {
    const profile = createDefaultOpenAIProfile({ model: 'gpt-image-2.6-sunburst', ...patch })
    const html = renderOutput(profile, { ...DEFAULT_PARAMS, output_format: 'gif' })
    for (const label of ['>SVG<', '>GIF<', '>超高<', '>极致<', '复杂度', '动画帧数', '标注引导']) expect(html).not.toContain(label)
  })
})
