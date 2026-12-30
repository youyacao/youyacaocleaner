import { useEffect, useState } from 'react'

export default function SettingsPanel() {
  const [masked, setMasked] = useState('')
  const [configured, setConfigured] = useState(false)
  const [input, setInput] = useState('')
  const [showPlain, setShowPlain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  async function refresh() {
    const info = await window.cleaner.getDeepseekKey()
    setConfigured(info.configured)
    setMasked(info.masked)
  }

  useEffect(() => {
    void refresh()
  }, [])

  async function save() {
    setBusy(true)
    setError(false)
    try {
      const info = await window.cleaner.saveDeepseekKey(input)
      setConfigured(info.configured)
      setMasked(info.masked)
      setInput('')
      setMessage('已保存。Key 仅加密存放在本机用户目录，不会写入开源仓库。')
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function clear() {
    setBusy(true)
    setError(false)
    try {
      await window.cleaner.clearDeepseekKey()
      setConfigured(false)
      setMasked('')
      setInput('')
      setMessage('已清除本机 DeepSeek Key。')
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel">
      <div className="settings-card">
        <h3>DeepSeek 智能分析</h3>
        <p className="settings-desc">
          每个用户填写自己的 DeepSeek API Key。Key 使用本机派生密钥 AES-GCM 加密后，仅保存在 Electron
          `userData` 目录，界面只显示脱敏结果。开源仓库不会、也不能提交你的 Key。
        </p>

        <div className="settings-row">
          <span>当前状态</span>
          <b>{configured ? `已配置 · ${masked}` : '未配置'}</b>
        </div>

        <label className="settings-label">
          DeepSeek API Key
          <div className="settings-input-row">
            <input
              type={showPlain ? 'text' : 'password'}
              value={input}
              placeholder={configured ? '输入新 Key 以覆盖（不会回显原文）' : 'sk-...'}
              onChange={(e) => setInput(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <button className="btn ghost" type="button" onClick={() => setShowPlain((v) => !v)}>
              {showPlain ? '隐藏' : '显示'}
            </button>
          </div>
        </label>

        <div className="scan-actions">
          <button className="btn primary" disabled={busy || !input.trim()} onClick={save}>
            保存 Key
          </button>
          <button
            className="btn ghost"
            disabled={busy || !configured}
            onClick={async () => {
              setBusy(true)
              setError(false)
              try {
                const result = await window.cleaner.testDeepseek()
                setError(!result.ok)
                setMessage(result.message)
              } catch (err) {
                setError(true)
                setMessage(err instanceof Error ? err.message : String(err))
              } finally {
                setBusy(false)
              }
            }}
          >
            校验 Key
          </button>
          <button className="btn danger" type="button" disabled={!busy} onClick={() => void window.cleaner.stopOps()}>
            停止
          </button>
          <button className="btn danger" type="button" onClick={() => void window.cleaner.forceStopOps()}>
            强制停止
          </button>
          <button className="btn ghost" disabled={busy || !configured} onClick={clear}>
            清除 Key
          </button>
          <button
            className="btn ghost"
            type="button"
            onClick={() => void window.cleaner.openExternal('https://platform.deepseek.com/api_keys')}
          >
            获取 DeepSeek Key
          </button>
        </div>

        {message && <div className={`status ${error ? 'err' : 'ok'}`}>{message}</div>}

        <div className="settings-tips">
          <div>使用说明：</div>
          <ul>
            <li>保存后点「校验 Key」，确认 DeepSeek 连通。</li>
            <li>在软件 / 插件 / 大文件 / C 盘条目旁可点「AI 分析」或「AI 联网分析」。</li>
            <li>联网分析会先检索公开信息再研判，通常需等待 15–60 秒。</li>
            <li>AI 弹窗置顶且可拖动；建议仅供参考，删除前请自行确认。</li>
          </ul>
        </div>
      </div>
    </section>
  )
}
