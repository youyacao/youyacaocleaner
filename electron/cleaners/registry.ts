import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { abortAwareSignal, throwIfStopped } from '../ops'
import { decodeWinStdout } from './fsutil'

const execFileAsync = promisify(execFile)

export interface UninstallRegRow {
  keyName: string
  DisplayName?: string
  DisplayVersion?: string
  Publisher?: string
  InstallDate?: string
  InstallLocation?: string
  UninstallString?: string
  QuietUninstallString?: string
  EstimatedSize?: number
  SystemComponent?: number
  ReleaseType?: string
}

const UNINSTALL_HIVES = [
  'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
]

function parseRegNumber(raw?: string): number | undefined {
  if (!raw) return undefined
  const text = raw.trim()
  const value = text.toLowerCase().startsWith('0x') ? Number.parseInt(text, 16) : Number.parseInt(text, 10)
  return Number.isFinite(value) ? value : undefined
}

function parseRegQuery(output: string): UninstallRegRow[] {
  const rows: UninstallRegRow[] = []
  let current: Record<string, string> | null = null
  let keyName = ''

  const flush = () => {
    if (!current || !keyName) return
    rows.push({
      keyName,
      DisplayName: current.DisplayName,
      DisplayVersion: current.DisplayVersion,
      Publisher: current.Publisher,
      InstallDate: current.InstallDate,
      InstallLocation: current.InstallLocation,
      UninstallString: current.UninstallString,
      QuietUninstallString: current.QuietUninstallString,
      EstimatedSize: parseRegNumber(current.EstimatedSize),
      SystemComponent: parseRegNumber(current.SystemComponent),
      ReleaseType: current.ReleaseType,
    })
  }

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/, '')
    if (!line.trim()) continue
    if (/^HKEY_/i.test(line.trim()) && !/^\s/.test(rawLine)) {
      flush()
      const full = line.trim()
      keyName = full.split('\\').pop() || ''
      current = {}
      continue
    }
    const match = line.match(/^\s+(.+?)\s+REG_[A-Z0-9_]+\s+(.*)$/i)
    if (match && current) {
      current[match[1].trim()] = match[2]
    }
  }
  flush()
  return rows
}

async function queryHive(hive: string): Promise<UninstallRegRow[]> {
  throwIfStopped()
  try {
    const { stdout } = await execFileAsync('reg.exe', ['query', hive, '/s'], {
      windowsHide: true,
      maxBuffer: 32 * 1024 * 1024,
      encoding: 'buffer',
      signal: abortAwareSignal(),
    })
    return parseRegQuery(decodeWinStdout(stdout as unknown as Buffer))
  } catch (error) {
    if (error instanceof Error && (error.name === 'OpsAbortError' || error.name === 'AbortError')) throw error
    return []
  }
}

/** 通过系统自带 reg.exe 枚举卸载项，避免 PowerShell Bypass 触发误报。 */
export async function queryUninstallEntries(options?: {
  includeSystemComponents?: boolean
}): Promise<UninstallRegRow[]> {
  const includeSystem = Boolean(options?.includeSystemComponents)
  const lists = await Promise.all(UNINSTALL_HIVES.map(queryHive))
  const rows: UninstallRegRow[] = []
  for (const row of lists.flat()) {
    throwIfStopped()
    if (!includeSystem) {
      if (row.SystemComponent === 1) continue
      if (row.ReleaseType) continue
    }
    rows.push(row)
  }
  return rows
}
