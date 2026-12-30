export type TabId = 'browser' | 'software' | 'extensions' | 'files' | 'cdrive' | 'settings'

export type BrowserId = 'chrome' | 'edge' | 'firefox' | 'brave' | 'sogou'

export interface BrowserProfile {
  browserId: BrowserId
  browserName: string
  profileName: string
  profilePath: string
  cacheBytes: number
  cookieBytes: number
  loginBytes: number
  cachePaths: string[]
  cookiePaths: string[]
  loginPaths: string[]
}

export interface SoftwareItem {
  id: string
  name: string
  publisher: string
  version: string
  installDate: string
  installLocation: string
  uninstallString: string
  estimatedSizeBytes: number
  lastUsedAt: string | null
  daysIdle: number | null
  kind: 'app' | 'extension'
  browser?: string
}

export interface LargeFileItem {
  path: string
  sizeBytes: number
  mtime: string
}

export type CDriveVerdict = '建议清理' | '可清理但谨慎' | '建议保留/确认后再清' | '当前无需清理' | '路径不存在'

export interface CDriveItem {
  id: string
  category: 'temp' | 'cache' | 'update' | 'leftover' | 'dump' | 'devtools' | 'system'
  name: string
  path: string
  sizeBytes: number
  risk: 'safe' | 'caution' | 'high'
  reason: string
  verdict: CDriveVerdict
  judgment: string
  selectedByDefault: boolean
  status: 'ready' | 'empty' | 'missing'
}

export interface AiAnalyzeResult {
  ok: boolean
  risk: 'safe' | 'caution' | 'danger' | 'unknown'
  summary: string
  advice: string
  raw?: string
  error?: string
  mode?: 'local' | 'online'
  references?: string
  waitedMs?: number
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** i
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}

export function riskLabel(risk: string): string {
  switch (risk) {
    case 'safe':
      return '低风险'
    case 'caution':
      return '需谨慎'
    case 'high':
    case 'danger':
      return '高风险'
    default:
      return '未知'
  }
}
