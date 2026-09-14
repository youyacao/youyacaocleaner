import { useMemo, useState } from 'react'
import { formatBytes, type BrowserProfile } from '../lib'

export default function BrowserPanel() {
  const [profiles, setProfiles] = useState<BrowserProfile[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [keepCookies, setKeepCookies] = useState(true)
  const [keepLogin, setKeepLogin] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)

  const keyOf = (p: BrowserProfile) => `${p.browserId}:${p.profilePath}`

  const totals = useMemo(() => {
    const picked = profiles.filter((p) => selected.has(keyOf(p)))
    const cache = picked.reduce((n, p) => n + p.cacheBytes, 0)
    const cookies = picked.reduce((n, p) => n + p.cookieBytes, 0)
    const login = picked.reduce((n, p) => n + p.loginBytes, 0)
    let reclaim = cache
    if (!keepCookies) reclaim += cookies
    if (!keepLogin) reclaim += login
    return { cache, cookies, login, reclaim }
  }, [profiles, selected, keepCookies, keepLogin])

  async function scan() {
    setBusy(true)
    setMessage('正在扫描浏览器缓存…')
    setError(false)
    try {
      const result = await window.cleaner.scanBrowsers()
      setProfiles(result)
      setSelected(new Set(result.map(keyOf)))
      setMessage(result.length ? `扫描完成，发现 ${result.length} 个浏览器配置。` : '未发现可清理的浏览器缓存。')
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function clean() {
    const targets = profiles.filter((p) => selected.has(keyOf(p)))
    if (!targets.length) return
    setBusy(true)
    setError(false)
    setMessage('正在清理缓存…建议先关闭相关浏览器。')
    try {
      const result = await window.cleaner.cleanBrowsers({ profiles: targets, keepCookies, keepLogin })
      const refreshed = await window.cleaner.scanBrowsers()
      setProfiles(refreshed)
      setSelected(new Set(refreshed.map(keyOf)))
      setMessage(
        `清理完成，预计释放 ${formatBytes(result.deletedBytes)}${result.errors.length ? `，${result.errors.length} 项被占用未能删除` : ''}。`,
      )
    } catch (err) {
      setError(true)
      setMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="checks">
          <label>
            <input type="checkbox" checked={keepCookies} onChange={(e) => setKeepCookies(e.target.checked)} />
            保留 Cookies
          </label>
          <label>
            <input type="checkbox" checked={keepLogin} onChange={(e) => setKeepLogin(e.target.checked)} />
            保留登录状态
          </label>
        </div>
        <div>
          <button className="btn ghost" disabled={busy} onClick={scan}>
            扫描
          </button>{' '}
          <button className="btn primary" disabled={busy || selected.size === 0} onClick={clean}>
            清理选中项
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span>可清理缓存</span>
          <b>{formatBytes(totals.cache)}</b>
        </div>
        <div className="stat">
          <span>Cookies（默认保留）</span>
          <b>{formatBytes(totals.cookies)}</b>
        </div>
        <div className="stat">
          <span>预计释放</span>
          <b>{formatBytes(totals.reclaim)}</b>
        </div>
      </div>

      <div className="list">
        {profiles.length === 0 && <div className="empty">点击扫描，查看 Chrome / Edge / Firefox / Brave 缓存占用。</div>}
        {profiles.map((p) => {
          const key = keyOf(p)
          return (
            <label className="row" key={key}>
              <input type="checkbox" checked={selected.has(key)} onChange={() => toggle(key)} />
              <div>
                <div className="name">
                  {p.browserName} · {p.profileName}
                </div>
                <div className="meta">{p.profilePath}</div>
              </div>
              <span className="badge">缓存 {formatBytes(p.cacheBytes)}</span>
              <span className="badge warn">Cookies {formatBytes(p.cookieBytes)}</span>
              <span />
            </label>
          )
        })}
      </div>
      {message && <div className={`status ${error ? 'err' : 'ok'}`}>{message}</div>}
    </section>
  )
}
