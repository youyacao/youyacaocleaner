import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { abortAwareSignal, throwIfStopped } from '../ops'
import { cleanRegistryText, daysSince, dirSize, pathExists } from './fsutil'
import { queryUninstallEntries } from './registry'
import type { SoftwareItem } from './types'

const execFileAsync = promisify(execFile)

const BLOCKED_UNINSTALL_HOSTS = /^(cmd|powershell|pwsh|wscript|cscript|mshta)(\.exe)?$/i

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
      throwIfStopped()
      const stat = await fs.stat(path.join(location, entry.name))
      const stamp = stat.atimeMs > 0 ? new Date(stat.atimeMs) : new Date(stat.mtimeMs)
      if (!latest || stamp > latest) latest = stamp
    }
    if (!latest) {
      const stat = await fs.stat(location)
      latest = new Date(stat.mtimeMs)
    }
    return latest
  } catch (error) {
    if (error instanceof Error && error.name === 'OpsAbortError') throw error
    return null
  }
}

function tokenizeArgs(rest: string): string[] {
  const args: string[] = []
  const re = /"([^"]*)"|(\S+)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(rest))) {
    args.push(match[1] ?? match[2] ?? '')
  }
  return args.filter(Boolean)
}

/** 解析卸载字符串为可执行文件和参数，避免再经 cmd.exe 转发。 */
export function parseUninstallString(raw: string): { file: string; args: string[] } | null {
  const input = raw.trim()
  if (!input) return null

  let file = ''
  let rest = ''
  if (input.startsWith('"')) {
    const end = input.indexOf('"', 1)
    if (end <= 1) return null
    file = input.slice(1, end)
    rest = input.slice(end + 1).trim()
  } else {
    const exe = input.match(/^(.+?\.(?:exe|bat|cmd|msi|com))(?:\s+(.*))?$/i)
    if (exe) {
      file = exe[1]
      rest = (exe[2] || '').trim()
    } else {
      const space = input.indexOf(' ')
      file = space < 0 ? input : input.slice(0, space)
      rest = space < 0 ? '' : input.slice(space + 1).trim()
    }
  }

  file = file.replace(/^"+|"+$/g, '').trim()
  if (!file) return null

  const base = path.basename(file)
  if (/^msiexec(\.exe)?$/i.test(base)) {
    file = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'msiexec.exe')
  }

  if (BLOCKED_UNINSTALL_HOSTS.test(base)) {
    const nested = rest.match(/"([^"]+\.(?:exe|msi))"/i) || rest.match(/([A-Za-z]:\\[^"]+\.(?:exe|msi))/i)
    if (!nested?.[1]) return null
    return parseUninstallString(`"${nested[1]}" ${rest.slice((nested.index || 0) + nested[0].length)}`.trim())
  }

  return { file, args: tokenizeArgs(rest) }
}

/** 列出全部已安装软件（不过滤闲置天数） */
export async function scanAllSoftware(): Promise<SoftwareItem[]> {
  const rows = await queryUninstallEntries()
  const seen = new Set<string>()
  const apps: SoftwareItem[] = []

  for (const row of rows) {
    throwIfStopped()
    const name = cleanRegistryText(row.DisplayName)
    if (!name) continue
    const publisher = cleanRegistryText(row.Publisher)
    const version = cleanRegistryText(row.DisplayVersion)
    const key = `${name}|${version}|${publisher}`
    if (seen.has(key)) continue
    seen.add(key)

    const location = cleanRegistryText(row.InstallLocation).replace(/^"+|"+$/g, '').trim()
    const lastUsed = await lastUsedFromLocation(location)
    const installDate = parseInstallDate(row.InstallDate)
    const reference = lastUsed || installDate
    const idle = daysSince(reference)
    const estimatedKb = Number(row.EstimatedSize || 0)
    const estimatedSizeBytes = Number.isFinite(estimatedKb) ? estimatedKb * 1024 : 0

    apps.push({
      id: `app:${row.keyName || name}`,
      name,
      publisher: publisher || '未知',
      version: version || '-',
      installDate: installDate ? installDate.toISOString().slice(0, 10) : '-',
      installLocation: location,
      uninstallString: cleanRegistryText(row.UninstallString || row.QuietUninstallString || ''),
      estimatedSizeBytes,
      lastUsedAt: lastUsed ? lastUsed.toISOString() : null,
      daysIdle: idle,
      kind: 'app',
    })
  }

  return apps.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}

/** 列出全部浏览器扩展/插件 */
export async function scanAllExtensions(): Promise<SoftwareItem[]> {
  return (await scanBrowserExtensions()).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}

/** @deprecated 兼容旧接口：闲置筛选后的软件+扩展 */
export async function scanSoftware(idleDays = 90): Promise<SoftwareItem[]> {
  const [apps, extensions] = await Promise.all([scanAllSoftware(), scanAllExtensions()])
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
    { browser: 'Brave', root: path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data') },
    { browser: '搜狗', root: path.join(local, 'Sogou', 'SogouExplorer', 'User Data') },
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
        throwIfStopped()
        const stat = await fs.stat(versionPath)
        const size = await dirSize(extPath)
        const lastUsed = new Date(stat.atimeMs || stat.mtimeMs)
        items.push({
          id: `ext:${target.browser}:${profile.name}:${ext.name}`,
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
      throwIfStopped()
      await fs.rm(item.installLocation, { recursive: true, force: true })
      return { ok: true }
    } catch (error) {
      if (error instanceof Error && error.name === 'OpsAbortError') throw error
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  if (!item.uninstallString) {
    return { ok: false, error: '未找到卸载命令，请在系统设置中手动卸载。' }
  }

  const parsed = parseUninstallString(item.uninstallString)
  if (!parsed) {
    return { ok: false, error: '未能解析卸载命令，请在系统设置中手动卸载。' }
  }

  try {
    throwIfStopped()
    await execFileAsync(parsed.file, parsed.args, {
      windowsHide: false,
      timeout: 10 * 60_000,
      signal: abortAwareSignal(),
    })
    return { ok: true }
  } catch (error) {
    if (error instanceof Error && (error.name === 'OpsAbortError' || error.name === 'AbortError')) throw error
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
