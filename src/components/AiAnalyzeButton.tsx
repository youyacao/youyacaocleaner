import { useState, type MouseEvent } from 'react'
import { riskLabel, type AiAnalyzeResult } from '../lib'

interface Props {
  path: string
  sizeBytes: number
  mtime?: string
  category?: string
  reason?: string
}

export default function AiAnalyzeButton({ path, sizeBytes, mtime, category, reason }: Props) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<AiAnalyzeResult | null>(null)
  const [open, setOpen] = useState(false)

  async function run(e: MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setLoading(true)
    setOpen(true)
    try {
      const res = await window.cleaner.analyzeWithAi({ path, sizeBytes, mtime, category, reason })
      setResult(res)
    } catch (error) {
      setResult({
        ok: false,
        risk: 'unknown',
        summary: '分析失败',
        advice: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="ai-analyze">
      <button className="btn ghost ai-btn" type="button" disabled={loading} onClick={run}>
        {loading ? '分析中…' : 'AI 分析'}
      </button>
      {open && result && (
        <div className={`ai-popover risk-${result.risk}`}>
          <div className="ai-popover-head">
            <strong>DeepSeek 智能分析</strong>
            <button type="button" className="ai-close" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          <div className="ai-risk">{riskLabel(result.risk)}</div>
          <div className="ai-summary">{result.summary}</div>
          <div className="ai-advice">{result.advice}</div>
          {!result.ok && result.error && <div className="ai-error">{result.error}</div>}
        </div>
      )}
    </div>
  )
}
