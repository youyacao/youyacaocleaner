import { useEffect, useMemo, useState } from 'react'
import BrowserPanel from './panels/BrowserPanel'
import SoftwarePanel from './panels/SoftwarePanel'
import ExtensionPanel from './panels/ExtensionPanel'
import FilesPanel from './panels/FilesPanel'
import CDrivePanel from './panels/CDrivePanel'
import SettingsPanel from './panels/SettingsPanel'
import type { TabId } from './lib'
import companyLogo from './clogo.png'
import appIcon from './logo.png'

const APP_VERSION = 'v1.0.3'
const RELEASE_NOTE = '2026年9月14日卓伊凡首发 · 2026年12月31日发布 v1.0.3'
const COPYRIGHT = '© 2026 卓伊凡 · 优雅草科技'
const OFFICIAL_NOTICE =
  '请通过正规渠道下载优雅草产品。优雅草官方产品均会进行数字签名；未签名或签名不可信的安装包可能为假冒，请认准官方渠道。本公司产品将陆续上架应用商店，因审核与上架手续较繁琐，敬请耐心等待。'

const TABS: { id: TabId; label: string; desc: string }[] = [
  {
    id: 'browser',
    label: '浏览器缓存',
    desc: '清理 Chrome / Edge / Firefox / Brave / 搜狗浏览器（SogouExplorer）缓存，默认可保留 Cookies 与登录状态。清理前请先退出对应浏览器进程。',
  },
  {
    id: 'software',
    label: '软件清理',
    desc: '列出本机全部已安装软件及已知信息（发布者、版本、路径、最近使用等），支持 AI 分析与 AI 联网分析。',
  },
  {
    id: 'extensions',
    label: '插件清理',
    desc: '列出 Chrome / Edge / Brave / 搜狗等浏览器全部扩展插件，支持删除与 AI / AI 联网分析。',
  },
  {
    id: 'files',
    label: '大文件清理',
    desc: '查找超过阈值的大文件，默认 5GB，可自行调整；支持自定义扫描根目录，以及 DeepSeek AI 分析与联网分析。',
  },
  {
    id: 'cdrive',
    label: 'C 盘专清',
    desc: '针对 C 盘巨型缓存、临时文件、更新缓存，以及软件卸载后残留目录的专业清理。',
  },
  {
    id: 'settings',
    label: '智能设置',
    desc: '配置你自己的 DeepSeek API Key（本机加密脱敏存储，开源仓库不会提交密钥）。',
  },
]

export default function App() {
  const [tab, setTab] = useState<TabId>('browser')
  const [opsBusy, setOpsBusy] = useState(false)
  const [opsStopping, setOpsStopping] = useState(false)
  const current = useMemo(() => TABS.find((t) => t.id === tab)!, [tab])

  useEffect(() => {
    if (!window.cleaner?.onOpsStatus) return
    void window.cleaner.getOpsStatus?.().then((status) => {
      setOpsBusy(status.busy)
      setOpsStopping(status.stopping)
    })
    return window.cleaner.onOpsStatus((status) => {
      setOpsBusy(status.busy)
      setOpsStopping(status.stopping)
    })
  }, [])

  async function stopCurrent() {
    if (!window.cleaner?.stopOps) return
    setOpsStopping(true)
    await window.cleaner.stopOps()
  }

  async function forceStopAll() {
    if (!window.cleaner?.forceStopOps) return
    setOpsStopping(true)
    await window.cleaner.forceStopOps()
  }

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
        <div className="ops-bar">
          <div className="ops-bar-text">
            {opsBusy ? (opsStopping ? '正在停止当前操作…' : '当前有任务进行中，可随时停止') : '当前没有进行中的任务'}
          </div>
          <div className="ops-bar-actions">
            <button className="btn ghost" type="button" onClick={() => void stopCurrent()}>
              停止
            </button>
            <button className="btn danger ops-force-btn" type="button" onClick={() => void forceStopAll()}>
              强制停止
            </button>
          </div>
        </div>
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
          {tab === 'extensions' && <ExtensionPanel />}
          {tab === 'files' && <FilesPanel />}
          {tab === 'cdrive' && <CDrivePanel />}
          {tab === 'settings' && <SettingsPanel />}
          <div className="page-copy-bar">
            {COPYRIGHT} · 优雅草清理器 {APP_VERSION}
          </div>
        </main>
        <footer className="footer">
          <div className="footer-main">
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
            <span className="footer-version">版本 {APP_VERSION}</span>
          </div>
          <div className="footer-notice">{OFFICIAL_NOTICE}</div>
          <div className="footer-copy-line">{COPYRIGHT}</div>
        </footer>
      </div>
      <button className="btn danger ops-force-fab" type="button" onClick={() => void forceStopAll()}>
        强制停止
      </button>
    </div>
  )
}
