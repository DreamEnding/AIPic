import { useEffect, useRef, useState } from 'react'
import type { ApiProfile } from '../types'
import { listGeminiModels } from '../lib/geminiImageApi'
import { GEMINI_URL } from '../lib/geminiModels'

export default function GeminiModelPicker({ profile, onChange }: { profile: ApiProfile; onChange: (model: string) => void }) {
  const [models, setModels] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [refresh, setRefresh] = useState(0)
  const key = profile.apiKey.trim()
  const current = useRef({ model: profile.model, onChange })
  current.current = { model: profile.model, onChange }

  useEffect(() => {
    setModels([])
    setStatus('')
    if (!key) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setStatus('正在拉取模型列表…')
      try {
        const ids = await listGeminiModels(key, AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]))
        if (controller.signal.aborted) return
        setModels(ids)
        if (ids.length && !ids.includes(current.current.model)) current.current.onChange(ids[0])
        setStatus(ids.length ? `已找到 ${ids.length} 个图像模型` : '未找到支持的 Gemini 图像模型，请检查密钥权限。')
      } catch (error) {
        if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : '获取模型失败')
      }
    }, 600)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [key, refresh])

  return (
    <div className="apple-settings-field">
      <div className="mb-2 flex items-center justify-between text-sm">
        <label htmlFor="gemini-model">Gemini 图像模型</label>
        <button type="button" className="text-xs text-blue-600 disabled:opacity-50" disabled={!key} onClick={() => setRefresh(refresh + 1)}>刷新模型列表</button>
      </div>
      <select id="gemini-model" className="apple-settings-input w-full font-mono text-sm" disabled={!models.length}
        value={profile.model} onChange={event => onChange(event.target.value)}>
        {(models.length ? models : [profile.model]).map(id => <option key={id} value={id}>{id}</option>)}
      </select>
      <p role="status" className="mt-1 break-words text-xs text-[var(--apple-secondary)]">
        {status || '填写密钥后自动拉取图像模型。'} 请求由浏览器直连 {GEMINI_URL}。
      </p>
    </div>
  )
}
