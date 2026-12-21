import { getActiveApiProfile, getCustomProviderDefinition } from './apiProfiles'
import { callFlyreqImageApi, isFlyreqTaskBackendEnabled } from './flyreqImageApi'
import { callGeminiImageApi } from './geminiImageApi'
import { callOpenAICompatibleImageApi } from './openaiCompatibleImageApi'
import { shouldUseApiProxy } from './devProxy'
import type { CallApiOptions, CallApiResult } from './imageApiShared'

export type { CallApiOptions, CallApiResult } from './imageApiShared'
export { normalizeBaseUrl } from './devProxy'

export async function callImageApi(opts: CallApiOptions): Promise<CallApiResult> {
  const profile = getActiveApiProfile(opts.settings)
  if (profile.provider === 'gemini') return callGeminiImageApi(opts, profile)
  if (profile.provider === 'openai' && profile.apiMode === 'images' && shouldUseApiProxy(profile.apiProxy) && isFlyreqTaskBackendEnabled()) {
    return callFlyreqImageApi(opts, profile)
  }

  return callOpenAICompatibleImageApi(opts, profile, getCustomProviderDefinition(opts.settings, profile.provider))
}
