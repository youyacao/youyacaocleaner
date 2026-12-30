import { useEffect, useMemo, useRef, useState } from 'react'
import AiAnalyzeButton from '../components/AiAnalyzeButton'
import { formatBytes, riskLabel, type CDriveItem, type CDriveVerdict } from '../lib'
import { useOpsAbort } from '../ops'

interface LogLine {
  id: number
  level: string
  message: string
  time: string
}

const CATEGORY_LABEL: Record<CDriveItem['category'], string> = {
  temp: '临时文件',
  cache: '缓存',
  update: '更新缓存',
  leftover: '软件残留',
  dump: '崩溃转储',
  devtools: '开发缓存',
  system: '系统相关',
}

const VERDICT_FILTERS: Array<{ id: 'all' | CDriveVerdict; label: string }> = [
  { id: 'all', label: '全部' },
  { id: '建议清理', label: '建议清理' },
  { id: '可清理但谨慎', label: '谨慎清理' },
  { id: '建议保留/确认后再清', label: '需确认' },
  { id: '当前无需清理', label: '无需清理' },
  { id: '路径不存在', label: '不存在' },
]

function verdictClass(verdict: CDriveVerdict): string {
  switch (verdict) {
    case '建议清理':
      return 'verdict-clean'
    case '可清理但谨慎':
      return 'verdict-caution'
    case '建议保留/确认后再清':
      return 'verdict-keep'
    case '当前无需清理':
      return 'verdict-skip'
    default:
      return 'verdict-missing'
  }
}

export default function CDrivePanel() {
  const [items, setItems] = useState<CDriveItem[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [scanning, setScanning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [busyClean, setBusyClean] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const [logs, setLogs] = useState<LogLine[]>([])
  const [foundDuringScan, setFoundDuringScan] = useState(0)
  const [filter, setFilter] = useState<'all' | CDriveVerdict>('all')
  const [hideTiny, setHideTiny] = useState(false)
  const [liveTip, setLiveTip] = useState('点击「扫描 C 盘」开始：系统将逐项列出内容并给出清理判断。')
  const logBoxRef = useRef<HTMLDivElement>(null)
  const logIdRef = useRef(0)
  const opSeq = useRef(0)

  useOpsAbort(() => {
    opSeq.current += 1
    setScanning(false)
    setBusyClean(false)
    setPaused(false)
    setError(true)
    const tip = '已强制停止当前操作。'
    setMessage(tip)
    setLiveTip(tip)
  })

  const visible = useMemo(() => {
    return items.filter((item) => {
      if (filter !== 'all' && item.verdict !== filter) return false
      if (hideTiny && (item.status !== 'ready' || item.sizeBytes < 1024 * 1024)) return false
      return true
    })
  }, [items, filter, hideTiny])

  const picked = useMemo(() => items.filter((i) => selected.has(i.id)), [items, selected])
  const size = picked.reduce((n, i) => n + i.sizeBytes, 0)
  const busy = scanning || busyClean

  const summary = useMemo(() => {
    const count = (v: CDriveVerdict) => items.filter((i) => i.verdict === v).length
    return {
      clean: count('建议清理'),
      caution: count('可清理但谨慎'),
      keep: count('建议保留/确认后再清'),
      skip: count('当前无需清理') + count('路径不存在'),
    }
  }, [items])

  useEffect(() => {
    return window.cleaner.onCDriveScanLog((event) => {
      const line: LogLine = {
        id: ++logIdRef.current,
        level: event.level,
        message: event.message,
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      }
      setLogs((prev) => [...prev.slice(-500), line])
      setLiveTip(event.message)
      if (typeof event.found === 'number' && event.found > 0) setFoundDuringScan(event.found)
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
    const tip = '正在逐项扫描 C 盘并生成清理判断…'
    setMessage(tip)
    setLiveTip(tip)
    try {
      const result = await window.cleaner.scanCDrive()
      if (seq !== opSeq.current) return
      setItems(result)
      setSelected(new Set(result.filter((i) => i.selectedByDefault).map((i) => i.id)))
      const cleanable = result.filter((i) => i.verdict === '建议清理' || i.verdict === '可清理但谨慎').length
      const done = `扫描完成：共列出 ${result.length} 项，其中可关注清理 ${cleanable} 项。`
      setMessage(done)
      setLiveTip(done)
    } catch (err) {
      if (seq !== opSeq.current) return
      setError(true)
      const text = err instanceof Error ? err.message : String(err)
      setMessage(text)
      setLiveTip(text)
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
      await window.cleaner.resumeCDriveScan()
      setPaused(false)
      setLiveTip('继续扫描…')
    } else {
      await window.cleaner.pauseCDriveScan()
      setPaused(true)
      setLiveTip('扫描已暂停 · 点击继续恢复')
    }
  }

  async function stopScan() {
    if (!busy) return
    await window.cleaner.stopOps()
    setPaused(false)
    setLiveTip('正在停止当前操作…')
  }

  async function clean() {
    if (!picked.length || scanning) return
    const dangerous = picked.filter((p) => p.verdict === '建议保留/确认后再清')
    if (dangerous.length > 0) {
      const ok = window.confirm(
        `选中项中有 ${dangerous.length} 个「建议保留/确认后再清」高风险项，确认继续清理吗？`,
      )
      if (!ok) return
    }
    const seq = ++opSeq.current
    setBusyClean(true)
    setScanning(true)
    setError(false)
    const cleaningTip = `正在清理选中的 ${picked.length} 项 C 盘内容，预计释放 ${formatBytes(size)}…`
    setMessage(cleaningTip)
    setLiveTip(cleaningTip)
    try {
      const result = await window.cleaner.cleanCDrive(picked.map((p) => p.path))
      if (seq !== opSeq.current) return
      const done = `已清理约 ${formatBytes(result.deletedBytes)}${result.errors.length ? `，${result.errors.length} 项失败（可能被占用或需管理员权限）` : ''}。正在刷新扫描结果…`
      setMessage(done)
      setLiveTip(done)
      const refreshed = await window.cleaner.scanCDrive()
      if (seq !== opSeq.current) return
      setItems(refreshed)
      setSelected(new Set(refreshed.filter((i) => i.selectedByDefault).map((i) => i.id)))
      const finalTip = `清理完成。当前列出 ${refreshed.length} 项，可继续勾选清理或点 AI 分析。`
      setMessage(finalTip)
      setLiveTip(finalTip)
    } catch (err) {
      if (seq !== opSeq.current) return
      setError(true)
      const text = err instanceof Error ? err.message : String(err)
      setMessage(text)
      setLiveTip(text)
    } finally {
      if (seq === opSeq.current) {
        setBusyClean(false)
        setScanning(false)
      }
    }
  }

  const headerStatus = busyClean
    ? '清理中'
    : scanning
      ? paused
        ? '已暂停'
        : '扫描中'
      : error
        ? '异常'
        : message
          ? '就绪'
          : '待命'

  const displayTip = message || liveTip

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function selectSuggested() {
    setSelected(new Set(items.filter((i) => i.verdict === '建议清理').map((i) => i.id)))
  }

  return (
    <section className="panel">
      <div
        className={`cdrive-status-banner ${error ? 'is-error' : ''} ${busy ? 'is-busy' : ''} ${!error && !busy && message ? 'is-ok' : ''}`}
      >
        <div className="cdrive-status-left">
          <span className={`cdrive-status-pill ${busy ? 'pulse' : ''}`}>{headerStatus}</span>
          <div className="cdrive-status-text">
            <div className="cdrive-status-title">C 盘专清状态</div>
            <div className="cdrive-status-msg">{displayTip}</div>
          </div>
        </div>
        <div className="cdrive-status-right">
          {busy && <span className="cdrive-status-hint">请勿关闭窗口</span>}
          {!busy && picked.length > 0 && (
            <span className="cdrive-status-hint">已选 {picked.length} 项 · {formatBytes(size)}</span>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div className="checks">
          <span>逐项列出 C 盘清理点，并给出系统判断；高风险项默认不勾选</span>
        </div>
        <div className="scan-actions">
          <button className="btn ghost" disabled={busy} onClick={scan}>
            扫描 C 盘
          </button>
          <button className="btn ghost" disabled={!scanning || busyClean} onClick={pauseOrResume}>
            {paused ? '继续' : '暂停'}
          </button>
          <button className="btn danger" disabled={!busy} onClick={() => void stopScan()}>
            停止
          </button>
          <button className="btn danger" type="button" onClick={() => void window.cleaner.forceStopOps()}>
            强制停止
          </button>
          <button className="btn ghost" disabled={busy || items.length === 0} onClick={selectSuggested}>
            仅选建议清理
          </button>
          <button className="btn danger" disabled={busy || picked.length === 0} onClick={clean}>
            清理选中项
          </button>
        </div>
      </div>

      <div className="scan-log-panel">
        <div className="scan-log-head">
          <span>C-DRIVE SCAN LOG</span>
          <span>
            {scanning ? (paused ? 'PAUSED' : 'RUNNING') : 'IDLE'} · LISTED {foundDuringScan || items.length}
          </span>
        </div>
        <div className="scan-log" ref={logBoxRef}>
          {logs.length === 0 && <div className="scan-log-empty">等待扫描… 每项都会输出判断结论</div>}
          {logs.map((line) => (
            <div key={line.id} className={`scan-log-line level-${line.level}`}>
              <span className="scan-log-time">[{line.time}]</span>
              <span className="scan-log-msg">{line.message}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="stats cdrive-stats">
        <div className="stat">
          <span>列出项目</span>
          <b>{items.length}</b>
        </div>
        <div className="stat">
          <span>建议清理</span>
          <b>{summary.clean}</b>
        </div>
        <div className="stat">
          <span>谨慎 / 需确认</span>
          <b>
            {summary.caution} / {summary.keep}
          </b>
        </div>
        <div className="stat">
          <span>已选可释放</span>
          <b>{formatBytes(size)}</b>
        </div>
      </div>

      <div className="cdrive-filters">
        {VERDICT_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`filter-chip ${filter === f.id ? 'active' : ''}`}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
        <label className="filter-check">
          <input type="checkbox" checked={hideTiny} onChange={(e) => setHideTiny(e.target.checked)} />
          隐藏 &lt;1MB / 空项
        </label>
      </div>

      <div className="list">
        {items.length === 0 && <div className="empty">点击「扫描 C 盘」，系统会列出各项内容并给出清理判断。</div>}
        {items.length > 0 && visible.length === 0 && <div className="empty">当前筛选下没有项目。</div>}
        {visible.map((item) => (
          <label className="cdrive-card" key={item.id}>
            <div className="cdrive-card-top">
              <input
                type="checkbox"
                checked={selected.has(item.id)}
                disabled={item.status !== 'ready' || item.sizeBytes <= 0 || item.verdict === '路径不存在'}
                onChange={() => toggle(item.id)}
              />
              <div className="cdrive-card-main">
                <div className="name">{item.name}</div>
                <div className="meta">{item.path}</div>
              </div>
              <span className={`verdict-tag ${verdictClass(item.verdict)}`}>{item.verdict}</span>
            </div>
            <div className="cdrive-judgment">
              <strong>判断：</strong>
              {item.judgment}
            </div>
            <div className="cdrive-card-meta">
              <span className="badge">{CATEGORY_LABEL[item.category]}</span>
              <span className={`badge ${item.risk === 'safe' ? '' : 'warn'}`}>{riskLabel(item.risk)}</span>
              <span className="badge">{formatBytes(item.sizeBytes)}</span>
              <span className="meta">{item.reason}</span>
              <div className="row-actions">
                <AiAnalyzeButton
                  path={item.path}
                  sizeBytes={item.sizeBytes}
                  category={item.category}
                  reason={`${item.verdict}。${item.judgment}`}
                />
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
            </div>
          </label>
        ))}
      </div>
    </section>
  )
}
