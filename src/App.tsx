import { useMemo, useState } from 'react'
import BrowserPanel from './panels/BrowserPanel'
import SoftwarePanel from './panels/SoftwarePanel'
import FilesPanel from './panels/FilesPanel'
import type { TabId } from './lib'
import companyLogo from './clogo.png'
import appIcon from './logo.png'

const APP_VERSION = 'v1.0.0'
const RELEASE_NOTE = '2026年9月14日卓伊凡首发'
const COPYRIGHT = '© 2026 卓伊凡 · 优雅草科技'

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
        <div className="brand-block">
          <div className="company-logo-wrap">
            <img className="company-logo" src={companyLogo} alt="一颗优雅草" />
          </div>
          <div className="product-brand">
            <img className="app-mark" src={appIcon} alt="" />
            <div>
              <div className="brand-row">
                <div className="brand">
                  优雅草<span>清理器</span>
                </div>
                <span className="version-badge">{APP_VERSION}</span>
              </div>
              <div className="tagline">PC 客户端 · 安全清理</div>
              <div className="release-note">{RELEASE_NOTE}</div>
            </div>
          </div>
        </div>
        <nav className="nav">
          {TABS.map((item) => (
            <button key={item.id} className={item.id === tab ? 'active' : ''} onClick={() => setTab(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-copy">{COPYRIGHT}</div>
      </aside>
      <div className="content">
        <main className="main">
          <div className="hero">
            <div>
              <h1>{current.label}</h1>
              <p>{current.desc}</p>
              <div className="page-copy">{COPYRIGHT} · 开源共建</div>
            </div>
          </div>
          {tab === 'browser' && <BrowserPanel />}
          {tab === 'software' && <SoftwarePanel />}
          {tab === 'files' && <FilesPanel />}
          <div className="page-copy-bar">{COPYRIGHT} · 优雅草清理器 {APP_VERSION}</div>
        </main>
        <footer className="footer">
          <a
            href="https://www.youyacao.com"
            onClick={(e) => {
              e.preventDefault()
              void window.cleaner.openExternal('https://www.youyacao.com')
            }}
          >
            成都市一颗优雅草科技有限公司
          </a>
          <span className="footer-sep">优雅草软件大全</span>
          <a
            href="https://www.youyacao.cn"
            onClick={(e) => {
              e.preventDefault()
              void window.cleaner.openExternal('https://www.youyacao.cn')
            }}
          >
            www.youyacao.cn
          </a>
          <span className="footer-copy">{COPYRIGHT}</span>
        </footer>
      </div>
    </div>
  )
}
