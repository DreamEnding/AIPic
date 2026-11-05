import { afterEach, describe, expect, it, vi } from 'vitest'
import { maskDataUrlToMarkupBlob } from './canvasImage'

afterEach(() => vi.unstubAllGlobals())

function mockCanvas(alpha: number[]) {
  const pixels = { data: new Uint8ClampedArray(alpha.flatMap((value) => [255, 255, 255, value])) }
  const putImageData = vi.fn()
  vi.stubGlobal('Image', class {
    naturalWidth = alpha.length
    naturalHeight = 1
    onload?: () => void
    set src(_value: string) { queueMicrotask(() => this.onload?.()) }
  })
  vi.stubGlobal('document', { createElement: () => ({
    getContext: () => ({ drawImage: vi.fn(), getImageData: () => pixels, putImageData }),
    toBlob: (callback: (blob: Blob) => void) => callback(new Blob(['png'], { type: 'image/png' })),
  }) })
  return putImageData
}

describe('transparent markup layer', () => {
  it('turns only the brushed area red and keeps the rest transparent', async () => {
    const putImageData = mockCanvas([255, 0, 128])
    expect((await maskDataUrlToMarkupBlob('mask', 'source')).type).toBe('image/png')
    expect([...putImageData.mock.calls[0][0].data]).toEqual([239, 68, 68, 0, 239, 68, 68, 255, 239, 68, 68, 127])
  })

  it.each([[255, 255], [0, 0]])('rejects an empty or fully painted annotation: %j', async (...alpha) => {
    mockCanvas(alpha)
    await expect(maskDataUrlToMarkupBlob('mask', 'source')).rejects.toThrow('透明区域')
  })
})
