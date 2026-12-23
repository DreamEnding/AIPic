import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PARAMS } from '../types'
import { callImageApi } from './api'
import { createDefaultOpenAIProfile, getActiveApiProfile, normalizeSettings, switchApiProfileProvider } from './apiProfiles'
import { convertGeminiMask, listGeminiModels } from './geminiImageApi'
import { DEFAULT_GEMINI_MODEL, GEMINI_URL } from './geminiModels'
import { normalizeParamsForSettings } from './paramCompatibility'

const profile = switchApiProfileProvider(createDefaultOpenAIProfile({ apiKey: 'original' }), 'gemini')
const settings = normalizeSettings({ profiles: [{ ...profile, apiKey: 'test-key', baseUrl: 'https://invalid.example' }] })
const opts = { settings, inputImageDataUrls: [], prompt: 'poster', params: DEFAULT_PARAMS }
const image = { type: 'image', mime_type: 'image/png', data: 'YQ==' }
const success = { steps: [{ type: 'thought', content: [image] }, { type: 'model_output', content: [image] }] }

afterEach(() => { vi.restoreAllMocks() })

describe('Google Gemini', () => {
  it('keeps credentials separate and pins Gemini to the unified chream.me upstream', () => {
    expect(GEMINI_URL).toBe('https://www.chream.me/v1beta')
    expect(profile.apiKey).toBe('')
    const active = getActiveApiProfile({ ...settings, apiKey: 'stale', model: 'stale' })
    expect(active).toMatchObject({ apiKey: 'test-key', model: DEFAULT_GEMINI_MODEL, baseUrl: GEMINI_URL, streamImages: false })
    expect(switchApiProfileProvider(active, 'openai').apiKey).toBe('')
  })

  it('paginates, filters and deduplicates image models with Banana 3 first', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ models: [{ name: 'models/gemini-3-pro-image' }, { name: 'models/gemini-3-pro' }], nextPageToken: 'a+b' }))
      .mockResolvedValueOnce(Response.json({ models: [{ name: 'models/gemini-3-pro-image' }, { name: 'models/gemini-nano-banana-3' }] }))
    expect(await listGeminiModels('test-key', new AbortController().signal)).toEqual([DEFAULT_GEMINI_MODEL, 'gemini-3-pro-image'])
    expect(fetch.mock.calls[1][0]).toBe(GEMINI_URL + '/models?pageSize=100&pageToken=a%2Bb')
    expect(fetch.mock.calls[0][1]?.headers).toEqual({ 'x-goog-api-key': 'test-key' })
  })

  it('posts reference images, resolution, ratio, thinking and alpha while excluding thought images', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(success))
    const result = await callImageApi({ ...opts, inputImageDataUrls: ['data:image/png;base64,YQ=='],
      params: { ...DEFAULT_PARAMS, background: 'transparent', output_format: 'jpeg', geminiSize: '8K', geminiRatio: '8:1', geminiThinking: 'high' } })
    expect(result.images).toEqual(['data:image/png;base64,YQ=='])
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe(GEMINI_URL + '/interactions')
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'test-key', 'Api-Revision': '2026-05-20' })
    expect(JSON.parse(String(init?.body))).toEqual({
      model: DEFAULT_GEMINI_MODEL, input: [image, { type: 'text', text: 'poster' }], store: false,
      generation_config: { thinking_level: 'high' },
      response_format: { type: 'image', image_size: '8K', aspect_ratio: '8:1', background: 'transparent', mime_type: 'image/png' },
    })
  })

  it('keeps successful versions and redacts errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(success))
      .mockResolvedValueOnce(Response.json({ error: { message: 'Invalid test-key' } }, { status: 403 }))
    const result = await callImageApi({ ...opts, params: { ...DEFAULT_PARAMS, n: 2 } })
    expect(result.images).toHaveLength(1)
    expect(result.warning).toContain('403')
    expect(result.warning).not.toContain('test-key')
  })

  it('converts transparent brush strokes to white and untouched pixels to black', () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 0, 255, 255, 255, 255])
    convertGeminiMask(pixels)
    expect([...pixels]).toEqual([255, 255, 255, 255, 0, 0, 0, 255])
    expect(() => convertGeminiMask(pixels)).toThrow('涂抹')
  })

  it('rejects invalid edits before submitting and clears unsupported options when switching models', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch')
    const legacy = normalizeSettings({ profiles: [{ ...profile, model: 'gemini-2.5-flash-image', apiKey: 'test' }] })
    expect(normalizeParamsForSettings({ ...DEFAULT_PARAMS, geminiSize: '8K', geminiRatio: '1:8', background: 'transparent' }, legacy))
      .toMatchObject({ geminiSize: '1K', geminiRatio: undefined, background: undefined })
    await expect(callImageApi({ ...opts, settings: legacy, maskDataUrl: 'mask' })).rejects.toThrow('Nano Banana 3')
    await expect(callImageApi({ ...opts, inputImageDataUrls: Array(15).fill('image') })).rejects.toThrow('14')
    expect(fetch).not.toHaveBeenCalled()
  })
})
