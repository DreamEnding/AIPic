import { supportsImage26Features, supportsMarkupEdits } from '../lib/imageModelCapabilities'
import { useStore } from '../store'
import type { ApiProfile, TaskParams } from '../types'

export default function Image26Options({ profile, params, setParams, isTextToImage }: { profile: ApiProfile; params: TaskParams; setParams: (params: Partial<TaskParams>) => void; isTextToImage: boolean }) {
  const maskDraft = useStore((s) => s.maskDraft)
  const image26 = supportsImage26Features(profile)
  const showMarkup = !isTextToImage && supportsMarkupEdits(profile)
  if (!image26 && !showMarkup) return null

  return (
    <section className="retouch-request-options" aria-label={image26 ? 'GPT Image 2.6 参数' : '标注引导编辑'}>
      <div className="retouch-request-options-heading"><strong>{image26 ? 'GPT Image 2.6' : '标注引导编辑'}</strong></div>
      <div className="retouch-request-options-grid">
        {image26 && <label>
          <span>复杂度</span>
          <select value={params.complexity ?? 'default'} onChange={(event) => setParams({ complexity: event.target.value === 'default' ? undefined : event.target.value as TaskParams['complexity'] })}>
            <option value="default">模型默认（高）</option>
            <option value="low">低 · 简单改动</option>
            <option value="medium">中 · 平衡</option>
            <option value="high">高 · 文字与复杂构图</option>
          </select>
          <small>控制绘制前的规划；高复杂度可能增加耗时</small>
        </label>}
        {showMarkup && <label>
          <span>局部编辑方式</span>
          <select value={params.edit_mode ?? 'mask'} disabled={!maskDraft} onChange={(event) => setParams({ edit_mode: event.target.value as TaskParams['edit_mode'] })}>
            <option value="mask">遮罩编辑</option>
            <option value="markup">标注引导</option>
          </select>
          <small>先打开局部编辑绘制区域；标注模式将涂抹转为独立红色标注层，请在提示词中说明改动</small>
        </label>}
        {image26 && params.output_format === 'gif' && <>
          <label>
            <span>动画帧数</span>
            <input type="number" min={2} max={64} step={1} value={params.frame_count ?? 9} onChange={(event) => setParams({ frame_count: event.target.value === '' ? undefined : Number(event.target.value) })} />
            <small>2–64 帧；尺寸与帧数共同受服务商像素预算限制</small>
          </label>
          <label>
            <span>每帧时长（毫秒）</span>
            <input type="number" min={20} max={2000} step={10} value={params.frame_duration_ms ?? 200} onChange={(event) => setParams({ frame_duration_ms: event.target.value === '' ? undefined : Number(event.target.value) })} />
            <small>20–2000 毫秒，API 按 10 毫秒取整；在提示词中描述动作和循环</small>
          </label>
        </>}
      </div>
      {image26 && params.output_format === 'svg' && <p>SVG 仅支持文生图，每次 1 张，保留可编辑矢量内容。</p>}
      {image26 && (params.output_format === 'svg' || params.output_format === 'gif') && <p>此格式自动关闭流式预览，不使用压缩质量参数。</p>}
    </section>
  )
}
