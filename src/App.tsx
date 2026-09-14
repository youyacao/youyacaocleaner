import { useMemo, useState } from 'react'
import BrowserPanel from './panels/BrowserPanel'
import SoftwarePanel from './panels/SoftwarePanel'
import FilesPanel from './panels/FilesPanel'
import type { TabId } from './lib'

const TABS: { id: TabId; label: string; desc: string }[] = [
  { id: 'browser', label: '浏览器缓存', desc: '清理 Chrome / Edge / Firefox / Brave 缓存，默认可保留 Cookies 与登录状态。' },
  { id: 'software', label: '无用插件与软件', desc: '扫描长时间未使用的已装软件和浏览器扩展。' },
  { id: 'files', label: '大文件清理', desc: '查找超过阈值的大文件，默认 5GB，可自行调整。' },
]

export default function App() {
  const [tab, setTab] = useState<TabId>('browser')
  const current = useMemo(() => TABS.find((t) => t.id === tab)!, [tab])

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          优雅草<span>清理器</span>
        </div>
        <div className="tagline">PC 客户端 · 安全清理</div>
        <nav className="nav">
          {TABS.map((item) => (
            <button key={item.id} className={item.id === tab ? 'active' : ''} onClick={() => setTab(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="main">
        <div className="hero">
          <div>
            <h1>{current.label}</h1>
            <p>{current.desc}</p>
          </div>
        </div>
        {tab === 'browser' && <BrowserPanel />}
        {tab === 'software' && <SoftwarePanel />}
        {tab === 'files' && <FilesPanel />}
      </main>
    </div>
  )
}
