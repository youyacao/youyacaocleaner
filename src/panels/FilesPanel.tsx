import { useEffect, useMemo, useRef, useState } from 'react'
import AiAnalyzeButton from '../components/AiAnalyzeButton'
import { formatBytes, type LargeFileItem } from '../lib'

const GB = 1024 ** 3

interface LogLine {
  id: number
  level: string
  message: string
  time: string
}

export default function FilesPanel() {
  const [items, setItems] = useState<LargeFileItem[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [thresholdGb, setThresholdGb] = useState(5)
  const [scanning, setScanning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [busyDelete, setBusyDelete] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const [logs, setLogs] = useState<LogLine[]>([])
  const [foundDuringScan, setFoundDuringScan] = useState(0)
  const logBoxRef = useRef<HTMLDivElement>(null)
  const logIdRef = useRef(0)

  const picked = useMemo(() => items.filter((i) => selected.has(i.path)), [items, selected])
  const size = picked.reduce((n, i) => n + i.sizeBytes, 0)
  const busy = scanning || busyDelete

  useEffect(() => {
    return window.cleaner.onLargeFileScanLog((event) => {
      const line: LogLine = {
        id: ++logIdRef.current,
        level: event.level,
        message: event.message,
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      }
      setLogs((prev) => [...prev.slice(-400), line])
      if (typeof event.found === 'number' && event.found > 0) {
        setFoundDuringScan(event.found)
      }
      if (event.level === 'paused') setPaused(true)
      if (event.level === 'info' && event.message.includes('继续扫描')) setPaused(false)
    })
  }, [])

  useEffect(() => {
    const box = logBoxRef.current
    if (box) box.scrollTop = box.scrollHeight
  }, [logs])

  async function scan() {
    if (scanning) return
    setScanning(true)
    setPaused(false)
    setError(false)
    setLogs([])
    setFoundDuringScan(0)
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
      setScanning(false)
      setPaused(false)
    }
  }

  async function pauseOrResume() {
    if (!scanning) return
    if (paused) {
      await window.cleaner.resumeLargeFileScan()
      setPaused(false)
    } else {
      await window.cleaner.pauseLargeFileScan()
      setPaused(true)
    }
  }

  async function stopScan() {
    if (!scanning) return
    await window.cleaner.stopLargeFileScan()
    setPaused(false)
  }

  async function remove() {
    if (!picked.length || scanning) return
    setBusyDelete(true)
    setError(false)
    setMessage('正在删除选中的大文件…')
    try {
      const result = await window.cleaner.deleteLargeFiles(picked.map((p) => p.path))
      const removed = new Set(picked.map((p) => p.path))
      setItems((prev) => prev.filter((item) => !removed.has(item.path)))
      setSelected(new Set())
      setMessage(
        `已删除 ${formatBytes(result.deletedBytes)}${result.errors.length ? `，${result.errors.length} 个文件失败` : ''}。`,
      )
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusyDelete(false)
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
            disabled={scanning}
            onChange={(e) => setThresholdGb(Number(e.target.value) || 5)}
          />
          GB
        </label>
        <div className="scan-actions">
          <button className="btn ghost" disabled={busy} onClick={scan}>
            扫描
          </button>
          <button className="btn ghost" disabled={!scanning} onClick={pauseOrResume}>
            {paused ? '继续' : '暂停'}
          </button>
          <button className="btn danger" disabled={!scanning} onClick={stopScan}>
            停止
          </button>
          <button className="btn danger" disabled={busy || picked.length === 0} onClick={remove}>
            删除选中文件
          </button>
        </div>
      </div>

      <div className="scan-log-panel">
        <div className="scan-log-head">
          <span>SCAN LOG</span>
          <span>
            {scanning ? (paused ? 'PAUSED' : 'RUNNING') : 'IDLE'} · FOUND {foundDuringScan || items.length}
          </span>
        </div>
        <div className="scan-log" ref={logBoxRef}>
          {logs.length === 0 && <div className="scan-log-empty">等待扫描… 日志将以终端风格实时输出</div>}
          {logs.map((line) => (
            <div key={line.id} className={`scan-log-line level-${line.level}`}>
              <span className="scan-log-time">[{line.time}]</span>
              <span className="scan-log-msg">{line.message}</span>
            </div>
          ))}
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
            <div className="row-actions">
              <AiAnalyzeButton path={item.path} sizeBytes={item.sizeBytes} mtime={item.mtime} category="large-file" />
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
            </div>
          </label>
        ))}
      </div>
      {message && <div className={`status ${error ? 'err' : 'ok'}`}>{message}</div>}
    </section>
  )
}
