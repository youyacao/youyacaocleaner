import { useMemo, useState } from 'react'
import { formatBytes, type SoftwareItem } from '../lib'

export default function SoftwarePanel() {
  const [items, setItems] = useState<SoftwareItem[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [idleDays, setIdleDays] = useState(90)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  const picked = useMemo(() => items.filter((i) => selected.has(i.id)), [items, selected])
  const size = picked.reduce((n, i) => n + i.estimatedSizeBytes, 0)

  async function scan() {
    setBusy(true)
    setError(false)
    setMessage('正在扫描已安装软件与浏览器扩展…')
    try {
      const result = await window.cleaner.scanSoftware(idleDays)
      setItems(result)
      setSelected(new Set())
      setMessage(`扫描完成，发现 ${result.length} 个可能不常用的项目。`)
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function uninstall() {
    if (!picked.length) return
    setBusy(true)
    setError(false)
    const errors: string[] = []
    for (const item of picked) {
      setMessage(`正在处理：${item.name}`)
      const result = await window.cleaner.uninstallSoftware(item)
      if (!result.ok) errors.push(`${item.name}: ${result.error || '失败'}`)
    }
    setError(errors.length > 0)
    setMessage(errors.length ? errors.slice(0, 3).join('；') : '已提交卸载。部分软件会弹出系统卸载窗口。')
    await scan()
    setBusy(false)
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
          超过
          <input
            type="number"
            min={7}
            max={730}
            value={idleDays}
            onChange={(e) => setIdleDays(Number(e.target.value) || 90)}
          />
          天未使用视为不常用
        </label>
        <div>
          <button className="btn ghost" disabled={busy} onClick={scan}>
            扫描
          </button>{' '}
          <button className="btn danger" disabled={busy || picked.length === 0} onClick={uninstall}>
            卸载选中项
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span>候选项目</span>
          <b>{items.length}</b>
        </div>
        <div className="stat">
          <span>已选择</span>
          <b>{picked.length}</b>
        </div>
        <div className="stat">
          <span>估计体积</span>
          <b>{formatBytes(size)}</b>
        </div>
      </div>

      <div className="list">
        {items.length === 0 && <div className="empty">点击扫描，列出长时间未使用的软件和浏览器扩展。</div>}
        {items.map((item) => (
          <label className="row software" key={item.id}>
            <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />
            <div>
              <div className="name">{item.name}</div>
              <div className="meta">
                {item.publisher} · {item.version}
                {item.installLocation ? ` · ${item.installLocation}` : ''}
              </div>
            </div>
            <span className="badge">{item.kind === 'extension' ? '扩展' : '软件'}</span>
            <span className="badge warn">{item.daysIdle === null ? '使用时间未知' : `${item.daysIdle} 天未用`}</span>
            <span>{formatBytes(item.estimatedSizeBytes)}</span>
            <span />
          </label>
        ))}
      </div>
      {message && <div className={`status ${error ? 'err' : 'ok'}`}>{message}</div>}
    </section>
  )
}
