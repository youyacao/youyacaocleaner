import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { daysSince, dirSize, pathExists } from './fsutil'
import type { SoftwareItem } from './types'

const execFileAsync = promisify(execFile)

interface UninstallRow {
  DisplayName?: string
  DisplayVersion?: string
  Publisher?: string
  InstallDate?: string
  InstallLocation?: string
  UninstallString?: string
  EstimatedSize?: number
  QuietUninstallString?: string
  PSChildName?: string
}

function parseInstallDate(raw?: string): Date | null {
  if (!raw || !/^\d{8}$/.test(raw)) return null
  const y = Number(raw.slice(0, 4))
  const m = Number(raw.slice(4, 6)) - 1
  const d = Number(raw.slice(6, 8))
  const date = new Date(y, m, d)
  return Number.isNaN(date.getTime()) ? null : date
}

async function lastUsedFromLocation(location: string): Promise<Date | null> {
  if (!location || !(await pathExists(location))) return null
  try {
    const entries = await fs.readdir(location, { withFileTypes: true })
    let latest: Date | null = null
    const candidates = entries
      .filter((e) => e.isFile() && /\.(exe|dll)$/i.test(e.name))
      .slice(0, 12)
    for (const entry of candidates) {
      const stat = await fs.stat(path.join(location, entry.name))
      const stamp = stat.atimeMs > 0 ? new Date(stat.atimeMs) : new Date(stat.mtimeMs)
      if (!latest || stamp > latest) latest = stamp
    }
    if (!latest) {
      const stat = await fs.stat(location)
      latest = new Date(stat.mtimeMs)
    }
    return latest
  } catch {
    return null
  }
}

async function queryUninstallHive(hivePath: string): Promise<UninstallRow[]> {
  const script = `
    $ErrorActionPreference = 'SilentlyContinue'
    Get-ItemProperty '${hivePath}\\*' |
      Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ReleaseType } |
      Select-Object DisplayName, DisplayVersion, Publisher, InstallDate, InstallLocation, UninstallString, QuietUninstallString, EstimatedSize, PSChildName |
      ConvertTo-Json -Compress -Depth 3
  `
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, maxBuffer: 20 * 1024 * 1024 },
    )
    const trimmed = stdout.trim()
    if (!trimmed) return []
    const parsed = JSON.parse(trimmed) as UninstallRow | UninstallRow[]
    return Array.isArray(parsed) ? parsed : [parsed]
  } catch {
    return []
  }
}

export async function scanSoftware(idleDays = 90): Promise<SoftwareItem[]> {
  const hives = [
    'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  ]

  const rows = (await Promise.all(hives.map(queryUninstallHive))).flat()
  const seen = new Set<string>()
  const apps: SoftwareItem[] = []

  for (const row of rows) {
    const name = (row.DisplayName || '').trim()
    if (!name) continue
    const key = `${name}|${row.DisplayVersion || ''}|${row.Publisher || ''}`
    if (seen.has(key)) continue
    seen.add(key)

    const location = (row.InstallLocation || '').replace(/^"+|"+$/g, '').trim()
    const lastUsed = await lastUsedFromLocation(location)
    const installDate = parseInstallDate(row.InstallDate)
    const reference = lastUsed || installDate
    const idle = daysSince(reference)
    const estimatedKb = Number(row.EstimatedSize || 0)
    const estimatedSizeBytes = Number.isFinite(estimatedKb) ? estimatedKb * 1024 : 0

    apps.push({
      id: `app:${row.PSChildName || name}`,
      name,
      publisher: row.Publisher || '未知',
      version: row.DisplayVersion || '-',
      installDate: installDate ? installDate.toISOString().slice(0, 10) : '-',
      installLocation: location,
      uninstallString: row.UninstallString || row.QuietUninstallString || '',
      estimatedSizeBytes,
      lastUsedAt: lastUsed ? lastUsed.toISOString() : null,
      daysIdle: idle,
      kind: 'app',
    })
  }

  const extensions = await scanBrowserExtensions()
  return [...apps, ...extensions]
    .filter((item) => {
      if (item.daysIdle === null) return item.kind === 'extension'
      return item.daysIdle >= idleDays
    })
    .sort((a, b) => (b.daysIdle ?? 0) - (a.daysIdle ?? 0))
}

async function scanBrowserExtensions(): Promise<SoftwareItem[]> {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const targets = [
    { browser: 'Chrome', root: path.join(local, 'Google', 'Chrome', 'User Data') },
    { browser: 'Edge', root: path.join(local, 'Microsoft', 'Edge', 'User Data') },
  ]
  const items: SoftwareItem[] = []

  for (const target of targets) {
    if (!(await pathExists(target.root))) continue
    const entries = await fs.readdir(target.root, { withFileTypes: true })
    const profiles = entries.filter((e) => e.isDirectory() && (e.name === 'Default' || e.name.startsWith('Profile ')))

    for (const profile of profiles) {
      const extRoot = path.join(target.root, profile.name, 'Extensions')
      if (!(await pathExists(extRoot))) continue
      const extIds = await fs.readdir(extRoot, { withFileTypes: true })
      for (const ext of extIds) {
        if (!ext.isDirectory()) continue
        const extPath = path.join(extRoot, ext.name)
        const versions = await fs.readdir(extPath, { withFileTypes: true })
        const latest = versions.find((v) => v.isDirectory())
        if (!latest) continue
        const versionPath = path.join(extPath, latest.name)
        const manifestPath = path.join(versionPath, 'manifest.json')
        let name = ext.name
        let version = latest.name
        try {
          const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as {
            name?: string
            version?: string
          }
          if (manifest.name && !manifest.name.startsWith('__MSG_')) name = manifest.name
          if (manifest.version) version = manifest.version
        } catch {
          /* ignore */
        }
        const stat = await fs.stat(versionPath)
        const size = await dirSize(extPath)
        const lastUsed = new Date(stat.atimeMs || stat.mtimeMs)
        items.push({
          id: `ext:${target.browser}:${ext.name}`,
          name: `${name}（${target.browser} 扩展）`,
          publisher: target.browser,
          version,
          installDate: lastUsed.toISOString().slice(0, 10),
          installLocation: extPath,
          uninstallString: '',
          estimatedSizeBytes: size,
          lastUsedAt: lastUsed.toISOString(),
          daysIdle: daysSince(lastUsed),
          kind: 'extension',
          browser: target.browser,
        })
      }
    }
  }
  return items
}

export async function uninstallSoftware(item: SoftwareItem): Promise<{ ok: boolean; error?: string }> {
  if (item.kind === 'extension') {
    try {
      await fs.rm(item.installLocation, { recursive: true, force: true })
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  if (!item.uninstallString) {
    return { ok: false, error: '未找到卸载命令，请在系统设置中手动卸载。' }
  }

  try {
    const command = item.uninstallString.replace(/^"+|"+$/g, '')
    await execFileAsync('cmd.exe', ['/d', '/c', command], {
      windowsHide: true,
      timeout: 120_000,
    })
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
