import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PARAMS } from '../types'
import { callImageApi } from './api'
import { createDefaultOpenAIProfile, DEFAULT_SETTINGS, getActiveApiProfile, normalizeSettings } from './apiProfiles'
import { normalizeParamsForSettings } from './paramCompatibility'
import { callFlyreqImageApi } from './flyreqImageApi'
import * as canvasImage from './canvasImage'

function settings(model = 'gpt-image-2.6-sunburst') {
  const profile = createDefaultOpenAIProfile({ model, apiKey: 'test-key', streamImages: true })
  return normalizeSettings({ ...DEFAULT_SETTINGS, profiles: [profile], activeProfileId: profile.id })
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })

describe('GPT Image 2.6', () => {
  it.each([['', 'gpt-6.1-sol'], ['custom-writer', 'custom-writer']])('selects the SVG writer %s without streaming', async (svgModel, expected) => {
    const current = settings()
    current.profiles[0].svgModel = svgModel
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: [{ b64_json: 'AA==' }] }))
    await callImageApi({ settings: current, prompt: 'logo', params: { ...DEFAULT_PARAMS, output_format: 'svg' }, inputImageDataUrls: [] })
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body.svg).toEqual({ model: expected })
    expect(body.stream).toBeUndefined()
  })

  it('keeps Responses reasoning on the text model and chooses a separate image model', async () => {
    const profile = createDefaultOpenAIProfile({ apiMode: 'responses', apiKey: 'test-key', model: 'text-model', imageGenerationModel: 'gpt-image-2.6-flare', reasoningEffort: 'high' })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ output: [{ type: 'image_generation_call', result: 'AA==' }] }))
    await callImageApi({ settings: normalizeSettings({ profiles: [profile] }), prompt: 'test', params: DEFAULT_PARAMS, inputImageDataUrls: [] })
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body).toMatchObject({ model: 'text-model', reasoning: { effort: 'high' }, tools: [{ type: 'image_generation', model: 'gpt-image-2.6-flare' }] })
  })

  it.each([2, 64])('preserves %i GIF frames through normalization and submission', async frame_count => {
    const current = settings()
    const params = normalizeParamsForSettings({ ...DEFAULT_PARAMS, output_format: 'gif', frame_count }, current)
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: [{ b64_json: 'AA==' }] }))
    await callImageApi({ settings: current, prompt: 'test', params, inputImageDataUrls: [] })
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).frame_count).toBe(frame_count)
  })

  it.each(['gpt-image-2.6', 'gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'])('sends complexity and extended quality to %s', async (model) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: [{ b64_json: 'AA==' }], complexity: 'medium', quality: 'max' }))
    const result = await callImageApi({ settings: settings(model), prompt: 'test', params: { ...DEFAULT_PARAMS, complexity: 'medium', quality: 'max' }, inputImageDataUrls: [] })
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ model, complexity: 'medium', quality: 'max', stream: true })
    expect(result.actualParams).toMatchObject({ complexity: 'medium', quality: 'max' })
  })

  it.each(['svg', 'gif'] as const)('preserves %s output bytes and disables streaming and compression', async (output_format) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: [{ b64_json: 'AA==' }] }))
    const result = await callImageApi({ settings: settings(), prompt: 'test', params: { ...DEFAULT_PARAMS, output_format, output_compression: 75, ...(output_format === 'gif' ? { frame_count: 12, frame_duration_ms: 150 } : {}) }, inputImageDataUrls: [] })
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body).not.toHaveProperty('stream')
    expect(body).not.toHaveProperty('partial_images')
    expect(body).not.toHaveProperty('output_compression')
    if (output_format === 'gif') expect(body).toMatchObject({ frame_count: 12, frame_duration_ms: 150 })
    expect(result.images).toEqual([`data:image/${output_format === 'svg' ? 'svg+xml' : 'gif'};base64,AA==`])
  })

  it.each([
    { output_format: 'svg', n: 2 },
    { output_format: 'gif', frame_count: 65 },
    { output_format: 'gif', frame_count: 1 },
    { output_format: 'gif', frame_duration_ms: 19 },
    { output_format: 'gif', frame_duration_ms: 2001 },
    { complexity: 'auto' },
    { frame_count: 9 },
  ])('rejects invalid feature parameters before fetching: %j', async (patch) => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    await expect(callImageApi({ settings: settings(), prompt: 'test', params: { ...DEFAULT_PARAMS, ...patch } as any, inputImageDataUrls: [] })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['svg', 'gif'] as const)('rejects %s image edits', async (output_format) => {
    await expect(callImageApi({ settings: settings(), prompt: 'test', params: { ...DEFAULT_PARAMS, output_format }, inputImageDataUrls: ['data:image/png;base64,AA=='] })).rejects.toThrow('文生图')
  })

  it('rejects SVG inputs and unsupported model features', async () => {
    await expect(callImageApi({ settings: settings(), prompt: 'test', params: DEFAULT_PARAMS, inputImageDataUrls: ['data:image/svg+xml;base64,AA=='] })).rejects.toThrow('SVG')
    await expect(callImageApi({ settings: settings('gpt-image-2'), prompt: 'test', params: { ...DEFAULT_PARAMS, complexity: 'low' }, inputImageDataUrls: [] })).rejects.toThrow('2.6')
  })

  it('clears unsupported features on model switch and preserves old model selection', () => {
    const old = settings('gpt-image-2')
    expect(old.profiles[0].model).toBe('gpt-image-2')
    expect(normalizeParamsForSettings({ ...DEFAULT_PARAMS, output_format: 'gif', quality: 'max', complexity: 'low', frame_count: 12, frame_duration_ms: 150, edit_mode: 'markup' }, old)).toMatchObject({ output_format: 'png', quality: 'auto', complexity: undefined, frame_count: undefined, frame_duration_ms: undefined, edit_mode: undefined })
  })

  it('keeps small GIF frame sizes and the API default animation parameters', async () => {
    const params = normalizeParamsForSettings({ ...DEFAULT_PARAMS, size: '512x512', output_format: 'gif' }, settings())
    expect(params.size).toBe('512x512')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: [{ b64_json: 'AA==' }] }))
    await callImageApi({ settings: settings(), prompt: 'test', params, inputImageDataUrls: [] })
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body.size).toBe('512x512')
    expect(body).not.toHaveProperty('frame_count')
    expect(body).not.toHaveProperty('frame_duration_ms')
  })

  it('returns to PNG when adding edit inputs to a GIF or SVG workflow', () => {
    expect(normalizeParamsForSettings({ ...DEFAULT_PARAMS, output_format: 'gif', frame_count: 12 }, settings(), { hasInputImages: true })).toMatchObject({ output_format: 'png', frame_count: undefined })
  })

  it('submits new GIF parameters through the task backend without streaming or compression', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ status: 'failed', error: 'fixture complete' }))
    fetchMock.mockResolvedValueOnce(Response.json({ taskId: 'gif-task' }))
    const current = settings()
    await expect(callFlyreqImageApi({ settings: current, prompt: 'test', params: { ...DEFAULT_PARAMS, output_format: 'gif', complexity: 'low', frame_count: 12, frame_duration_ms: 150, output_compression: 75 }, inputImageDataUrls: [] }, getActiveApiProfile(current))).rejects.toThrow('fixture complete')
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body).toMatchObject({ gptImageComplexity: 'low', gptImageFrameCount: 12, gptImageFrameDurationMs: 150, streamImages: false })
    expect(body).not.toHaveProperty('gptImageOutputCompression')
  })

  it.each(['gpt-image-2.6', 'gpt-image-2.6-sunburst', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.5-flare-2026-09-08'])('sends markup as a separate PNG for %s without unsupported complexity', async (model) => {
    vi.spyOn(canvasImage, 'imageDataUrlToPngBlob').mockResolvedValue(new Blob(['primary'], { type: 'image/png' }))
    vi.spyOn(canvasImage, 'dataUrlToBlob').mockResolvedValue(new Blob(['reference'], { type: 'image/jpeg' }))
    const markup = vi.spyOn(canvasImage, 'maskDataUrlToMarkupBlob').mockResolvedValue(new Blob(['overlay'], { type: 'image/png' }))
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ data: [{ b64_json: 'AA==' }] }))
    const complexity = model === 'gpt-image-2.6' || model.startsWith('gpt-image-2.6-') ? 'low' as const : undefined
    await callImageApi({ settings: settings(model), prompt: 'recolor circled vase', params: { ...DEFAULT_PARAMS, edit_mode: 'markup', complexity }, inputImageDataUrls: ['primary-data', 'reference-data'], maskDataUrl: 'mask-data' })
    const body = fetchMock.mock.calls[0][1]?.body as FormData
    expect(body.get('mask')).toBeNull()
    expect(body.getAll('complexity')).toEqual(complexity ? [complexity] : [])
    expect(await (body.get('markup') as Blob).text()).toBe('overlay')
    expect(await Promise.all(body.getAll('image[]').map((image) => (image as Blob).text()))).toEqual(['primary', 'reference'])
    expect(markup).toHaveBeenCalledWith('mask-data', 'primary-data')
  })
})
