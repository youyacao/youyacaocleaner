import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { riskLabel, type AiAnalyzeResult } from '../lib'
import { useOpsAbort } from '../ops'

interface Props {
  path: string
  sizeBytes: number
  mtime?: string
  category?: string
  reason?: string
  name?: string
}

export default function AiAnalyzeButton({ path, sizeBytes, mtime, category, reason, name }: Props) {
  const [loading, setLoading] = useState<'local' | 'online' | null>(null)
  const [result, setResult] = useState<AiAnalyzeResult | null>(null)
  const [open, setOpen] = useState(false)
  const [waitHint, setWaitHint] = useState('')
  const [pos, setPos] = useState({ x: 120, y: 80 })
  const dragRef = useRef<{ ox: number; oy: number; sx: number; sy: number } | null>(null)
  const opSeq = useRef(0)

  useOpsAbort(() => {
    opSeq.current += 1
    setLoading(null)
    setWaitHint('')
    setResult({
      ok: false,
      risk: 'unknown',
      summary: '分析已强制停止',
      advice: '已中断当前 AI 分析。',
    })
  })

  useEffect(() => {
    if (!loading) return
    if (loading === 'online') {
      setWaitHint('联网检索 + AI 综合研判中，通常需要 15–60 秒，请耐心等待…')
    } else {
      setWaitHint('AI 分析中，通常数秒内返回…')
    }
  }, [loading])

  async function run(mode: 'local' | 'online', e: ReactMouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    const seq = ++opSeq.current
    setLoading(mode)
    setOpen(true)
    setResult(null)
    setPos({ x: Math.max(40, window.innerWidth / 2 - 210), y: 72 })
    const payload = { path, sizeBytes, mtime, category, reason, name }
    try {
      const res =
        mode === 'online'
          ? await window.cleaner.analyzeOnlineWithAi(payload)
          : await window.cleaner.analyzeWithAi(payload)
      if (seq !== opSeq.current) return
      setResult(res)
    } catch (error) {
      if (seq !== opSeq.current) return
      setResult({
        ok: false,
        risk: 'unknown',
        summary: '分析失败',
        advice: error instanceof Error ? error.message : String(error),
        mode,
      })
    } finally {
      if (seq === opSeq.current) {
        setLoading(null)
        setWaitHint('')
      }
    }
  }

  async function stopAnalyze() {
    await window.cleaner.stopOps()
  }

  function onDragStart(e: ReactMouseEvent) {
    e.preventDefault()
    dragRef.current = { ox: e.clientX, oy: e.clientY, sx: pos.x, sy: pos.y }
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return
      const dx = ev.clientX - dragRef.current.ox
      const dy = ev.clientY - dragRef.current.oy
      setPos({
        x: Math.min(window.innerWidth - 80, Math.max(8, dragRef.current.sx + dx)),
        y: Math.min(window.innerHeight - 80, Math.max(8, dragRef.current.sy + dy)),
      })
    }
    const onUp = () => {
      dragRef.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const modal =
    open &&
    createPortal(
      <div className="ai-modal-root" onClick={(e) => e.stopPropagation()}>
        <div
          className="ai-modal-mask"
          onClick={() => {
            if (loading) void stopAnalyze()
            setOpen(false)
          }}
        />
        <div
          className={`ai-modal risk-${result?.risk || 'unknown'}`}
          style={{ left: pos.x, top: pos.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ai-modal-head" onMouseDown={onDragStart}>
            <strong>{result?.mode === 'online' ? 'DeepSeek 联网分析' : 'DeepSeek 智能分析'}</strong>
            <span className="ai-drag-hint">可拖动</span>
            <button
              type="button"
              className="ai-close"
              onClick={() => {
                if (loading) void stopAnalyze()
                setOpen(false)
              }}
            >
              ×
            </button>
          </div>
          {loading && (
            <div className="ai-wait">
              <div className="ai-wait-spin" />
              <div>{waitHint}</div>
              <div className="scan-actions" style={{ marginTop: 12, justifyContent: 'center' }}>
                <button className="btn danger" type="button" onClick={() => void stopAnalyze()}>
                  停止
                </button>
                <button className="btn danger" type="button" onClick={() => void window.cleaner.forceStopOps()}>
                  强制停止
                </button>
              </div>
            </div>
          )}
          {!loading && result && (
            <>
              <div className="ai-risk">{riskLabel(result.risk)}</div>
              <div className="ai-summary">{result.summary}</div>
              <div className="ai-advice">{result.advice}</div>
              {result.references && (
                <details className="ai-refs">
                  <summary>联网检索摘要</summary>
                  <pre>{result.references}</pre>
                </details>
              )}
              {typeof result.waitedMs === 'number' && (
                <div className="ai-waited">耗时 {(result.waitedMs / 1000).toFixed(1)} 秒</div>
              )}
              {!result.ok && result.error && <div className="ai-error">{result.error}</div>}
            </>
          )}
        </div>
      </div>,
      document.body,
    )

  return (
    <div className="ai-analyze">
      <button className="btn ghost ai-btn" type="button" disabled={Boolean(loading)} onClick={(e) => run('local', e)}>
        {loading === 'local' ? '分析中…' : 'AI 分析'}
      </button>
      <button className="btn ghost ai-btn" type="button" disabled={Boolean(loading)} onClick={(e) => run('online', e)}>
        {loading === 'online' ? '联网中…' : 'AI 联网分析'}
      </button>
      {modal}
    </div>
  )
}
