import { useEffect, useMemo, useRef, useState } from 'react'
import AiAnalyzeButton from '../components/AiAnalyzeButton'
import { formatBytes, type LargeFileItem } from '../lib'
import { useOpsAbort } from '../ops'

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
  const [includeDefaults, setIncludeDefaults] = useState(true)
  const [customRoots, setCustomRoots] = useState<string[]>([])
  const [customInput, setCustomInput] = useState('')
  const [scanning, setScanning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [busyDelete, setBusyDelete] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const [logs, setLogs] = useState<LogLine[]>([])
  const [foundDuringScan, setFoundDuringScan] = useState(0)
  const logBoxRef = useRef<HTMLDivElement>(null)
  const logIdRef = useRef(0)
  const opSeq = useRef(0)

  useOpsAbort(() => {
    opSeq.current += 1
    setScanning(false)
    setBusyDelete(false)
    setPaused(false)
    setError(true)
    setMessage('已强制停止当前操作。')
  })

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
    const seq = ++opSeq.current
    setScanning(true)
    setPaused(false)
    setError(false)
    setLogs([])
    setFoundDuringScan(0)
    setMessage(`正在扫描大于 ${thresholdGb} GB 的文件…`)
    try {
      if (!includeDefaults && customRoots.length === 0) {
        setError(true)
        setMessage('请至少勾选默认目录，或添加一个自定义扫描根目录。')
        setScanning(false)
        return
      }
      const minBytes = Math.max(0.1, thresholdGb) * GB
      const result = await window.cleaner.scanLargeFiles(minBytes, {
        customRoots,
        includeDefaultRoots: includeDefaults,
      })
      if (seq !== opSeq.current) return
      setItems(result)
      setSelected(new Set())
      setMessage(result.length ? `发现 ${result.length} 个大文件。` : '未发现符合阈值的大文件。')
    } catch (err) {
      if (seq !== opSeq.current) return
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      if (seq === opSeq.current) {
        setScanning(false)
        setPaused(false)
      }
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
    if (!busy) return
    await window.cleaner.stopOps()
    setPaused(false)
    setMessage('正在停止当前操作…')
  }

  async function remove() {
    if (!picked.length || scanning) return
    const seq = ++opSeq.current
    setBusyDelete(true)
    setError(false)
    setMessage('正在删除选中的大文件…')
    try {
      const result = await window.cleaner.deleteLargeFiles(picked.map((p) => p.path))
      if (seq !== opSeq.current) return
      const removed = new Set(picked.map((p) => p.path))
      setItems((prev) => prev.filter((item) => !removed.has(item.path)))
      setSelected(new Set())
      setMessage(
        `已删除 ${formatBytes(result.deletedBytes)}${result.errors.length ? `，${result.errors.length} 个文件失败` : ''}。`,
      )
    } catch (err) {
      if (seq !== opSeq.current) return
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      if (seq === opSeq.current) setBusyDelete(false)
    }
  }

  async function pickCustomRoot() {
    const folder = await window.cleaner.pickFolder()
    if (!folder) return
    setCustomRoots((prev) => (prev.includes(folder) ? prev : [...prev, folder]))
  }

  function addCustomRoot() {
    const value = customInput.trim()
    if (!value) return
    setCustomRoots((prev) => (prev.includes(value) ? prev : [...prev, value]))
    setCustomInput('')
  }

  function removeCustomRoot(root: string) {
    setCustomRoots((prev) => prev.filter((item) => item !== root))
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
        <label className="filter-check">
          <input
            type="checkbox"
            checked={includeDefaults}
            disabled={scanning}
            onChange={(e) => setIncludeDefaults(e.target.checked)}
          />
          包含默认目录（桌面/文档/下载/视频/D盘/E盘等）
        </label>
        <div className="scan-actions">
          <button className="btn ghost" disabled={busy} onClick={scan}>
            扫描
          </button>
          <button className="btn ghost" disabled={!scanning} onClick={pauseOrResume}>
            {paused ? '继续' : '暂停'}
          </button>
          <button className="btn danger" disabled={!busy} onClick={() => void stopScan()}>
            停止
          </button>
          <button className="btn danger" disabled={busy || picked.length === 0} onClick={remove}>
            删除选中文件
          </button>
          <button className="btn danger" type="button" onClick={() => void window.cleaner.forceStopOps()}>
            强制停止
          </button>
        </div>
      </div>

      <div className="files-roots">
        <div className="files-roots-head">自定义扫描根目录</div>
        <div className="files-roots-row">
          <input
            type="text"
            value={customInput}
            disabled={scanning}
            placeholder="例如 D:\Games 或 H:\Downloads"
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addCustomRoot()
            }}
          />
          <button className="btn ghost" type="button" disabled={scanning} onClick={addCustomRoot}>
            添加路径
          </button>
          <button className="btn ghost" type="button" disabled={scanning} onClick={() => void pickCustomRoot()}>
            选择目录
          </button>
        </div>
        {customRoots.length === 0 ? (
          <div className="meta">未添加自定义目录。可只扫默认目录，或关闭默认目录后仅扫描自定义根目录。</div>
        ) : (
          <div className="files-root-list">
            {customRoots.map((root) => (
              <span className="files-root-chip" key={root}>
                {root}
                <button type="button" disabled={scanning} onClick={() => removeCustomRoot(root)}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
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
        {items.length === 0 && (
          <div className="empty">默认阈值 5GB。可扫描默认目录，也可自定义扫描根目录。</div>
        )}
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
