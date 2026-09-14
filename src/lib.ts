export type TabId = 'browser' | 'software' | 'files'

export type BrowserId = 'chrome' | 'edge' | 'firefox' | 'brave'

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

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** i
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}
