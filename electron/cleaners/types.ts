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

export interface ScanProgress {
  phase: string
  current: string
  found: number
}
