import type { TaskParams } from '../types'
import { geminiOptions, geminiParams } from '../lib/geminiModels'

interface Props {
  model: string
  params: TaskParams
  setParams: (patch: Partial<TaskParams>) => void
}

export default function GeminiOptions({ model, params, setParams }: Props) {
  const { sizes, ratios, banana3, thinking } = geminiOptions(model)
  const config = geminiParams(model, params)
  return (
    <div className="retouch-request-options-grid">
      <label>
        <span>分辨率</span>
        <select value={config.geminiSize} disabled={sizes.length === 1} onChange={e => setParams({ geminiSize: e.target.value })}>
          {sizes.map(size => <option key={size} value={size}>{size === '512' ? '512px' : size}</option>)}
        </select>
      </label>
      <label>
        <span>画幅比例</span>
        <select value={config.geminiRatio ?? ''} onChange={e => setParams({ geminiRatio: e.target.value || undefined })}>
          <option value="">自动</option>
          {ratios.map(ratio => <option key={ratio}>{ratio}</option>)}
        </select>
      </label>
      <label>
        <span>输出格式</span>
        <select value={config.output_format} onChange={e => setParams({ output_format: e.target.value as TaskParams['output_format'] })}>
          <option value="png">PNG</option>
          <option value="jpeg" disabled={config.background === 'transparent'}>JPEG</option>
        </select>
      </label>
      {banana3 && (
        <label>
          <span>背景</span>
          <select value={config.background ?? 'auto'} onChange={e => setParams({ background: e.target.value as TaskParams['background'] })}>
            <option value="auto">自动</option>
            <option value="transparent">透明 PNG</option>
            <option value="opaque">不透明</option>
          </select>
        </label>
      )}
      {thinking.length > 0 && (
        <label>
          <span>思考级别</span>
          <select value={config.geminiThinking ?? ''} onChange={e => setParams({ geminiThinking: (e.target.value || undefined) as TaskParams['geminiThinking'] })}>
            <option value="">模型默认</option>
            <option value="minimal">最低</option>
            {thinking.includes('medium') && <option value="medium">中等</option>}
            <option value="high">高</option>
          </select>
        </label>
      )}
    </div>
  )
}
