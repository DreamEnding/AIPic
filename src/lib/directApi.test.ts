import { afterEach, describe, expect, it, vi } from 'vitest'
import { callImageApi } from './api'
import { createDefaultOpenAIProfile, DEFAULT_SETTINGS, getActiveApiProfile, normalizeSettings } from './apiProfiles'
import { isApiProxyAvailable, isApiProxyLocked, shouldUseApiProxy } from './devProxy'
import { DEFAULT_PARAMS } from '../types'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('fixed direct API requests', () => {
  it('ignores proxy environment flags and enabled development proxy configuration', () => {
    vi.stubEnv('VITE_API_PROXY_AVAILABLE', 'true')
    vi.stubEnv('VITE_API_PROXY_LOCKED', 'true')
    const proxy = { enabled: true, prefix: '/api-proxy', target: 'https://www.chream.me', changeOrigin: true, secure: true }

    expect(isApiProxyAvailable(proxy)).toBe(false)
    expect(isApiProxyLocked(proxy)).toBe(false)
    expect(shouldUseApiProxy(true, proxy)).toBe(false)
    expect(shouldUseApiProxy(false, proxy)).toBe(false)
  })

  it('disables forwarding in saved profiles, provider drafts and legacy settings', () => {
    const profile = {
      ...DEFAULT_SETTINGS.profiles[0],
      apiProxy: true,
      providerDrafts: { openai: { apiProxy: true } },
    }
    const saved = { ...DEFAULT_SETTINGS, apiProxy: true, profiles: [profile] }
    const normalized = normalizeSettings(saved)

    expect(normalized.apiProxy).toBe(false)
    expect(normalized.profiles[0].apiProxy).toBe(false)
    expect(normalized.profiles[0].providerDrafts?.openai?.apiProxy).toBe(false)
    expect(getActiveApiProfile(saved).apiProxy).toBe(false)
    expect(normalizeSettings({ apiProxy: true }).apiProxy).toBe(false)
    expect(createDefaultOpenAIProfile({ apiProxy: true }).apiProxy).toBe(false)
  })

  it.each(['images', 'responses'] as const)('sends %s requests directly even with Docker task backend and forced proxy flags', async apiMode => {
    vi.stubEnv('VITE_TASK_BACKEND', 'flyreq')
    vi.stubEnv('VITE_API_PROXY_AVAILABLE', 'true')
    vi.stubEnv('VITE_API_PROXY_LOCKED', 'true')
    const endpoint = apiMode === 'images' ? 'images/generations' : 'responses'
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      expect(url).toBe(`https://www.chream.me/v1/${endpoint}`)
      const headers = new Headers(init?.headers)
      expect(headers.get('authorization')).toBe('Bearer test-key')
      expect(headers.has('x-aipic-upstream')).toBe(false)
      expect(headers.has('x-aipic-proxy-stream')).toBe(false)
      return Response.json(apiMode === 'images'
        ? { data: [{ b64_json: 'aW1hZ2U=' }] }
        : { output: [{ type: 'image_generation_call', result: 'aW1hZ2U=' }] })
    })

    const result = await callImageApi({
      settings: {
        ...DEFAULT_SETTINGS, apiKey: 'test-key', apiMode, apiProxy: true,
        profiles: [{ ...DEFAULT_SETTINGS.profiles[0], apiKey: 'test-key', apiMode, apiProxy: true }],
      },
      prompt: 'test', params: { ...DEFAULT_PARAMS }, inputImageDataUrls: [],
    })

    expect(result.images).toEqual(['data:image/png;base64,aW1hZ2U='])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
