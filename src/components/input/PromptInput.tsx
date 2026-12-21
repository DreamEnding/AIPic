import type * as React from 'react'
import { getContentEditablePlainText, getContentEditableSelection, syncMentionTagSelection } from '../../services/prompt-editor'

interface Props {
  isComposingRef: React.RefObject<boolean>
  textareaRef: React.RefObject<HTMLDivElement | null>
  isUserInputRef: React.RefObject<boolean>
  setCursorPos: React.Dispatch<React.SetStateAction<number>>
  setPrompt: (p: string) => void
  setAtImageMenuIndex: React.Dispatch<React.SetStateAction<number>>
  setAtImageMenuDismissed: React.Dispatch<React.SetStateAction<boolean>>
  handleKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void
  handlePromptPaste: (e: React.ClipboardEvent<HTMLDivElement>) => void
  handlePromptCopy: (e: React.ClipboardEvent<HTMLDivElement>) => void
  promptPlaceholder: "写下修图指令：局部清理、生成式填充、色彩匹配、批量变体；输入 @ 引用参考图..."
}

export default function PromptInput({ isComposingRef, textareaRef, isUserInputRef, setCursorPos, setPrompt, setAtImageMenuIndex, setAtImageMenuDismissed, handleKeyDown, handlePromptPaste, handlePromptCopy, promptPlaceholder }: Props) {
  return (
    <div
      ref={textareaRef}
      contentEditable
      suppressContentEditableWarning
      onInput={(e) => {
        isUserInputRef.current = true
        const el = e.currentTarget
        const range = getContentEditableSelection(el)
        setCursorPos(range.start)
        syncMentionTagSelection(el)
        const text = getContentEditablePlainText(el)
        setPrompt(text)
        setAtImageMenuIndex(0)
        setAtImageMenuDismissed(false)
      }}
      onSelect={(e) => {
        const el = e.currentTarget
        const range = getContentEditableSelection(el)
        setCursorPos(range.start)
        syncMentionTagSelection(el)
        setAtImageMenuIndex(0)
        setAtImageMenuDismissed(false)
      }}
      onCompositionStart={() => { isComposingRef.current = true }}
      onCompositionEnd={() => { isComposingRef.current = false }}
      onKeyDown={handleKeyDown}
      onPaste={handlePromptPaste}
      onCopy={handlePromptCopy}
      onClick={(e) => {
        const el = textareaRef.current
        if (!el) return
        const target = e.target as HTMLElement
        if (target.classList.contains('mention-tag')) {
          const sel = window.getSelection()
          if (sel) {
            const range = document.createRange()
            range.selectNode(target)
            sel.removeAllRanges()
            sel.addRange(range)
            syncMentionTagSelection(el)
          }
          return
        }

        syncMentionTagSelection(el)
      }}
      aria-label={promptPlaceholder}
      className="studio-prompt-editor col-start-1 row-start-1 min-h-[42px] w-full overflow-hidden ios-rounded-scroll-fix whitespace-pre-wrap break-words pl-4 pr-10 py-3 text-sm leading-relaxed outline-none transition-colors"
    />
  )
}
