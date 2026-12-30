import { useMemo, useRef, useState } from 'react'
import AiAnalyzeButton from '../components/AiAnalyzeButton'
import { formatBytes, type SoftwareItem } from '../lib'
import { useOpsAbort } from '../ops'

export default function SoftwarePanel() {
  const [items, setItems] = useState<SoftwareItem[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [keyword, setKeyword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const opSeq = useRef(0)

  useOpsAbort(() => {
    opSeq.current += 1
    setBusy(false)
    setError(true)
    setMessage('已强制停止当前操作。')
  })

  const visible = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.publisher.toLowerCase().includes(q) ||
        i.installLocation.toLowerCase().includes(q),
    )
  }, [items, keyword])

  const picked = useMemo(() => items.filter((i) => selected.has(i.id)), [items, selected])
  const size = picked.reduce((n, i) => n + i.estimatedSizeBytes, 0)

  async function scan() {
    const seq = ++opSeq.current
    setBusy(true)
    setError(false)
    setMessage('正在列出全部已安装软件及已知信息…')
    try {
      const result = await window.cleaner.scanAllSoftware()
      if (seq !== opSeq.current) return
      setItems(result)
      setSelected(new Set())
      setMessage(`扫描完成，共列出 ${result.length} 个已安装软件。`)
    } catch (err) {
      if (seq !== opSeq.current) return
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      if (seq === opSeq.current) setBusy(false)
    }
  }

  async function uninstall() {
    if (!picked.length) return
    const seq = ++opSeq.current
    setBusy(true)
    setError(false)
    const errors: string[] = []
    try {
      for (const item of picked) {
        if (seq !== opSeq.current) return
        setMessage(`正在处理：${item.name}`)
        const result = await window.cleaner.uninstallSoftware(item)
        if (!result.ok) errors.push(`${item.name}: ${result.error || '失败'}`)
      }
      if (seq !== opSeq.current) return
      setError(errors.length > 0)
      setMessage(errors.length ? errors.slice(0, 3).join('；') : '已提交卸载。部分软件会弹出系统卸载窗口。')
      await scan()
    } catch (err) {
      if (seq !== opSeq.current) return
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      if (seq === opSeq.current) setBusy(false)
    }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <label className="range">
          搜索
          <input
            type="text"
            value={keyword}
            placeholder="名称 / 发布者 / 路径"
            onChange={(e) => setKeyword(e.target.value)}
            style={{ width: 180 }}
          />
        </label>
        <div className="scan-actions">
          <button className="btn ghost" disabled={busy} onClick={scan}>
            扫描全部软件
          </button>
          <button className="btn danger" disabled={!busy} onClick={() => void window.cleaner.stopOps()}>
            停止
          </button>
          <button className="btn danger" type="button" onClick={() => void window.cleaner.forceStopOps()}>
            强制停止
          </button>
          <button className="btn danger" disabled={busy || picked.length === 0} onClick={uninstall}>
            卸载选中项
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span>软件总数</span>
          <b>{items.length}</b>
        </div>
        <div className="stat">
          <span>当前显示</span>
          <b>{visible.length}</b>
        </div>
        <div className="stat">
          <span>已选 / 估计体积</span>
          <b>
            {picked.length} / {formatBytes(size)}
          </b>
        </div>
      </div>

      <div className="list">
        {items.length === 0 && <div className="empty">点击「扫描全部软件」，列出本机已安装软件及已知信息。</div>}
        {visible.map((item) => (
          <label className="row software-full" key={item.id}>
            <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />
            <div>
              <div className="name">{item.name}</div>
              <div className="meta">
                发布者：{item.publisher} · 版本：{item.version} · 安装日期：{item.installDate}
              </div>
              <div className="meta">
                路径：{item.installLocation || '未知'}
                {item.lastUsedAt ? ` · 最近使用：${item.lastUsedAt.slice(0, 10)}` : ' · 最近使用：未知'}
                {item.daysIdle !== null ? ` · 约 ${item.daysIdle} 天未用` : ''}
              </div>
            </div>
            <span className="badge">{formatBytes(item.estimatedSizeBytes)}</span>
            <div className="row-actions">
              <AiAnalyzeButton
                path={item.installLocation || item.name}
                sizeBytes={item.estimatedSizeBytes}
                mtime={item.lastUsedAt || undefined}
                category="installed-software"
                name={item.name}
                reason={`已安装软件。发布者 ${item.publisher}，版本 ${item.version}，安装日期 ${item.installDate}。`}
              />
              {item.installLocation && (
                <button
                  className="btn ghost"
                  type="button"
                  onClick={(e) => {
                    e.preventDefault()
                    void window.cleaner.showInFolder(item.installLocation)
                  }}
                >
                  打开位置
                </button>
              )}
            </div>
          </label>
        ))}
      </div>
      {message && <div className={`status ${error ? 'err' : 'ok'}`}>{message}</div>}
    </section>
  )
}
