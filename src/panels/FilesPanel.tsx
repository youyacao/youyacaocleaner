import { useMemo, useState } from 'react'
import { formatBytes, type LargeFileItem } from '../lib'

const GB = 1024 ** 3

export default function FilesPanel() {
  const [items, setItems] = useState<LargeFileItem[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [thresholdGb, setThresholdGb] = useState(5)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  const picked = useMemo(() => items.filter((i) => selected.has(i.path)), [items, selected])
  const size = picked.reduce((n, i) => n + i.sizeBytes, 0)

  async function scan() {
    setBusy(true)
    setError(false)
    setMessage(`正在扫描大于 ${thresholdGb} GB 的文件…`)
    try {
      const minBytes = Math.max(0.1, thresholdGb) * GB
      const result = await window.cleaner.scanLargeFiles(minBytes)
      setItems(result)
      setSelected(new Set())
      setMessage(result.length ? `发现 ${result.length} 个大文件。` : '未发现符合阈值的大文件。')
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!picked.length) return
    setBusy(true)
    setError(false)
    setMessage('正在删除选中的大文件…')
    try {
      const result = await window.cleaner.deleteLargeFiles(picked.map((p) => p.path))
      const minBytes = Math.max(0.1, thresholdGb) * GB
      const refreshed = await window.cleaner.scanLargeFiles(minBytes)
      setItems(refreshed)
      setSelected(new Set())
      setMessage(
        `已删除 ${formatBytes(result.deletedBytes)}${result.errors.length ? `，${result.errors.length} 个文件失败` : ''}。`,
      )
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  function toggle(path: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <label className="range">
          大于
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={thresholdGb}
            onChange={(e) => setThresholdGb(Number(e.target.value) || 5)}
          />
          GB
        </label>
        <div>
          <button className="btn ghost" disabled={busy} onClick={scan}>
            扫描
          </button>{' '}
          <button className="btn danger" disabled={busy || picked.length === 0} onClick={remove}>
            删除选中文件
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span>发现文件</span>
          <b>{items.length}</b>
        </div>
        <div className="stat">
          <span>已选择</span>
          <b>{picked.length}</b>
        </div>
        <div className="stat">
          <span>可释放空间</span>
          <b>{formatBytes(size)}</b>
        </div>
      </div>

      <div className="list">
        {items.length === 0 && <div className="empty">默认阈值 5GB。扫描桌面、文档、下载、视频等常用目录。</div>}
        {items.map((item) => (
          <label className="row files" key={item.path}>
            <input type="checkbox" checked={selected.has(item.path)} onChange={() => toggle(item.path)} />
            <div>
              <div className="name">{item.path.split(/[/\\]/).pop()}</div>
              <div className="meta">{item.path}</div>
            </div>
            <span className="badge">{formatBytes(item.sizeBytes)}</span>
            <span className="meta">{item.mtime.slice(0, 10)}</span>
            <button
              className="btn ghost"
              type="button"
              onClick={(e) => {
                e.preventDefault()
                void window.cleaner.showInFolder(item.path)
              }}
            >
              打开位置
            </button>
          </label>
        ))}
      </div>
      {message && <div className={`status ${error ? 'err' : 'ok'}`}>{message}</div>}
    </section>
  )
}
