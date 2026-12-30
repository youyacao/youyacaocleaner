import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { throwIfStopped } from '../ops'
import { dirSize, pathExists, removePath } from './fsutil'
import type { BrowserId, BrowserProfile } from './types'

const CACHE_DIR_NAMES = [
  'Cache',
  'Code Cache',
  'GPUCache',
  'ShaderCache',
  'GrShaderCache',
  'DawnCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'Media Cache',
  'Service Worker',
  'OptimizationHints',
  'JumpListIconsMostVisited',
  'JumpListIconsRecentClosed',
  'FileTypePolicies',
]

const COOKIE_NAMES = ['Cookies', 'Cookies-journal', 'Network']
const LOGIN_NAMES = [
  'Login Data',
  'Login Data-journal',
  'Login Data For Account',
  'Web Data',
  'Web Data-journal',
  'Local Storage',
  'Session Storage',
  'IndexedDB',
  'Extension Cookies',
  'Extension Cookies-journal',
]

interface BrowserDef {
  id: BrowserId
  name: string
  userData: string
}

function chromiumBrowsers(): BrowserDef[] {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  return [
    { id: 'chrome', name: 'Google Chrome', userData: path.join(local, 'Google', 'Chrome', 'User Data') },
    { id: 'edge', name: 'Microsoft Edge', userData: path.join(local, 'Microsoft', 'Edge', 'User Data') },
    { id: 'brave', name: 'Brave', userData: path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data') },
    // 搜狗浏览器（进程名 SogouExplorer），Chromium 内核，数据在 Local\Sogou\SogouExplorer\User Data
    {
      id: 'sogou',
      name: '搜狗浏览器 (SogouExplorer)',
      userData: path.join(local, 'Sogou', 'SogouExplorer', 'User Data'),
    },
  ]
}

function firefoxProfilesRoot(): string {
  const roaming = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
  return path.join(roaming, 'Mozilla', 'Firefox', 'Profiles')
}

async function listChromiumProfiles(def: BrowserDef): Promise<string[]> {
  if (!(await pathExists(def.userData))) return []
  const entries = await fs.readdir(def.userData, { withFileTypes: true })
  return entries
    .filter((e) => e.isDirectory() && (e.name === 'Default' || e.name.startsWith('Profile ')))
    .map((e) => path.join(def.userData, e.name))
}

async function existingNamed(root: string, names: string[]): Promise<string[]> {
  const found: string[] = []
  for (const name of names) {
    throwIfStopped()
    const full = path.join(root, name)
    if (await pathExists(full)) found.push(full)
  }
  return found
}

async function buildChromiumProfile(def: BrowserDef, profilePath: string): Promise<BrowserProfile> {
  const cachePaths = await existingNamed(profilePath, CACHE_DIR_NAMES)
  const cookiePaths = await existingNamed(profilePath, COOKIE_NAMES)
  const loginPaths = await existingNamed(profilePath, LOGIN_NAMES)

  const [cacheBytes, cookieBytes, loginBytes] = await Promise.all([
    sumSizes(cachePaths),
    sumSizes(cookiePaths),
    sumSizes(loginPaths),
  ])

  return {
    browserId: def.id,
    browserName: def.name,
    profileName: path.basename(profilePath),
    profilePath,
    cacheBytes,
    cookieBytes,
    loginBytes,
    cachePaths,
    cookiePaths,
    loginPaths,
  }
}

async function listFirefoxProfiles(): Promise<BrowserProfile[]> {
  const root = firefoxProfilesRoot()
  if (!(await pathExists(root))) return []
  const entries = await fs.readdir(root, { withFileTypes: true })
  const profiles: BrowserProfile[] = []

  for (const entry of entries) {
    throwIfStopped()
    if (!entry.isDirectory()) continue
    const profilePath = path.join(root, entry.name)
    const cachePaths = await existingNamed(profilePath, ['cache2', 'startupCache', 'OfflineCache', 'shader-cache'])
    const cookiePaths = await existingNamed(profilePath, ['cookies.sqlite', 'cookies.sqlite-wal', 'cookies.sqlite-shm'])
    const loginPaths = await existingNamed(profilePath, [
      'logins.json',
      'key4.db',
      'key3.db',
      'storage',
      'sessionstore.jsonlz4',
    ])
    const [cacheBytes, cookieBytes, loginBytes] = await Promise.all([
      sumSizes(cachePaths),
      sumSizes(cookiePaths),
      sumSizes(loginPaths),
    ])
    profiles.push({
      browserId: 'firefox',
      browserName: 'Mozilla Firefox',
      profileName: entry.name,
      profilePath,
      cacheBytes,
      cookieBytes,
      loginBytes,
      cachePaths,
      cookiePaths,
      loginPaths,
    })
  }
  return profiles
}

async function sumSizes(paths: string[]): Promise<number> {
  let total = 0
  for (const p of paths) {
    throwIfStopped()
    total += await dirSize(p)
  }
  return total
}

export async function scanBrowsers(): Promise<BrowserProfile[]> {
  const profiles: BrowserProfile[] = []
  for (const def of chromiumBrowsers()) {
    throwIfStopped()
    const dirs = await listChromiumProfiles(def)
    for (const dir of dirs) {
      throwIfStopped()
      profiles.push(await buildChromiumProfile(def, dir))
    }
  }
  throwIfStopped()
  profiles.push(...(await listFirefoxProfiles()))
  return profiles.filter((p) => p.cacheBytes + p.cookieBytes + p.loginBytes > 0)
}

export async function cleanBrowserProfiles(payload: {
  profiles: BrowserProfile[]
  keepCookies: boolean
  keepLogin: boolean
}): Promise<{ deletedBytes: number; errors: string[] }> {
  let deletedBytes = 0
  const errors: string[] = []

  for (const profile of payload.profiles) {
    throwIfStopped()
    const targets = [...profile.cachePaths]
    if (!payload.keepCookies) {
      targets.push(...profile.cookiePaths)
      deletedBytes += profile.cookieBytes
    }
    if (!payload.keepLogin) {
      targets.push(...profile.loginPaths)
      deletedBytes += profile.loginBytes
    }
    deletedBytes += profile.cacheBytes

    for (const target of [...new Set(targets)]) {
      throwIfStopped()
      const result = await removePath(target)
      if (!result.ok && result.error) errors.push(`${target}: ${result.error}`)
    }
  }

  return { deletedBytes, errors }
}
