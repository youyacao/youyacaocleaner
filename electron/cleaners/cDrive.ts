import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { abortAwareSignal, throwIfStopped } from '../ops'
import { cleanRegistryText, decodeWinStdout, dirSize, pathExists, removePath } from './fsutil'

const execFileAsync = promisify(execFile)

export type CDriveCategory = 'temp' | 'cache' | 'update' | 'leftover' | 'dump' | 'devtools' | 'system'

/** 系统给出的清理判断 */
export type CDriveVerdict = '建议清理' | '可清理但谨慎' | '建议保留/确认后再清' | '当前无需清理' | '路径不存在'

export interface CDriveItem {
  id: string
  category: CDriveCategory
  name: string
  path: string
  sizeBytes: number
  risk: 'safe' | 'caution' | 'high'
  /** 简短说明 */
  reason: string
  /** 明确判断结论 */
  verdict: CDriveVerdict
  /** 详细判断依据 */
  judgment: string
  /** 是否建议默认勾选 */
  selectedByDefault: boolean
  /** 扫描状态 */
  status: 'ready' | 'empty' | 'missing'
}

export interface CDriveScanLog {
  level: 'info' | 'found' | 'warn' | 'done' | 'paused' | 'stopped'
  message: string
  found: number
  path?: string
}

export interface CDriveScanOptions {
  onLog?: (event: CDriveScanLog) => void
  shouldContinue?: () => Promise<boolean>
}

interface Candidate {
  category: CDriveCategory
  name: string
  path: string
  risk: CDriveItem['risk']
  reason: string
  selectedByDefault: boolean
  cleanHint: string
}

function log(options: CDriveScanOptions | undefined, level: CDriveScanLog['level'], message: string, found: number, filePath?: string) {
  options?.onLog?.({ level, message, found, path: filePath })
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** i
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}

function buildJudgment(candidate: Candidate, sizeBytes: number, status: CDriveItem['status']): Pick<CDriveItem, 'verdict' | 'judgment' | 'selectedByDefault'> {
  if (status === 'missing') {
    return {
      verdict: '路径不存在',
      judgment: '本机未检测到该路径，无需处理。',
      selectedByDefault: false,
    }
  }
  if (status === 'empty' || sizeBytes < 64 * 1024) {
    return {
      verdict: '当前无需清理',
      judgment: `目录存在，但占用很小（${formatBytes(sizeBytes)}），清理收益有限，可跳过。`,
      selectedByDefault: false,
    }
  }

  if (candidate.risk === 'safe') {
    return {
      verdict: '建议清理',
      judgment: `判定：低风险可清。占用 ${formatBytes(sizeBytes)}。${candidate.cleanHint}`,
      selectedByDefault: candidate.selectedByDefault,
    }
  }
  if (candidate.risk === 'caution') {
    return {
      verdict: '可清理但谨慎',
      judgment: `判定：中风险。占用 ${formatBytes(sizeBytes)}。${candidate.cleanHint} 建议先看路径或点 AI 分析。`,
      selectedByDefault: false,
    }
  }
  return {
    verdict: '建议保留/确认后再清',
    judgment: `判定：高风险，不默认勾选。占用 ${formatBytes(sizeBytes)}。${candidate.cleanHint} 务必先确认不是仍在使用的软件目录。`,
    selectedByDefault: false,
  }
}

async function listInstalledSoftware(): Promise<{ locations: Set<string>; names: Set<string> }> {
  const hives = [
    'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  ]
  const locations = new Set<string>()
  const names = new Set<string>()
  for (const hive of hives) {
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
      $OutputEncoding = [Console]::OutputEncoding
      try { chcp 65001 | Out-Null } catch {}
      Get-ItemProperty '${hive}\\*' |
        Where-Object { $_.DisplayName } |
        Select-Object DisplayName, InstallLocation |
        ConvertTo-Json -Compress
    `
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { windowsHide: true, maxBuffer: 20 * 1024 * 1024, encoding: 'buffer', signal: abortAwareSignal() },
      )
      const trimmed = decodeWinStdout(stdout as unknown as Buffer).trim()
      if (!trimmed) continue
      const parsed = JSON.parse(trimmed) as Array<{ DisplayName?: string; InstallLocation?: string }> | {
        DisplayName?: string
        InstallLocation?: string
      }
      const rows = Array.isArray(parsed) ? parsed : [parsed]
      for (const row of rows) {
        const name = cleanRegistryText(row.DisplayName).toLowerCase()
        if (name) names.add(name)
        const loc = cleanRegistryText(row.InstallLocation).replace(/^"+|"+$/g, '').trim().toLowerCase()
        if (loc) locations.add(path.normalize(loc))
      }
    } catch (error) {
      if (error instanceof Error && (error.name === 'OpsAbortError' || error.name === 'AbortError')) throw error
      /* ignore */
    }
  }
  return { locations, names }
}

function nameLooksInstalled(folderName: string, names: Set<string>): boolean {
  const key = folderName.toLowerCase()
  if (!key) return false
  for (const name of names) {
    if (name.includes(key) || key.includes(name) || name.replace(/\s+/g, '').includes(key.replace(/\s+/g, ''))) {
      return true
    }
  }
  return false
}

function buildStaticCandidates(): Candidate[] {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const roaming = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
  const winDir = process.env.WINDIR || 'C:\\Windows'
  const temp = process.env.TEMP || path.join(local, 'Temp')
  const home = os.homedir()

  return [
    {
      category: 'temp',
      name: '用户临时文件 (TEMP)',
      path: temp,
      risk: 'safe',
      reason: '应用程序运行产生的临时文件。',
      selectedByDefault: true,
      cleanHint: '关闭占用程序后清理通常安全，系统会按需重建。',
    },
    {
      category: 'temp',
      name: 'Windows 临时文件',
      path: path.join(winDir, 'Temp'),
      risk: 'safe',
      reason: '系统级临时目录。',
      selectedByDefault: true,
      cleanHint: '部分文件可能被占用删不掉，属正常；可释放较多空间。',
    },
    {
      category: 'temp',
      name: '用户 Recent 最近项',
      path: path.join(roaming, 'Microsoft', 'Windows', 'Recent'),
      risk: 'safe',
      reason: '最近打开文件的快捷方式记录。',
      selectedByDefault: false,
      cleanHint: '清理后“最近使用”列表会变空，不影响文件本体。',
    },
    {
      category: 'cache',
      name: 'Internet / WinINet 缓存',
      path: path.join(local, 'Microsoft', 'Windows', 'INetCache'),
      risk: 'safe',
      reason: '系统网络组件与部分浏览器组件缓存。',
      selectedByDefault: true,
      cleanHint: '可清，网页资源会重新下载。',
    },
    {
      category: 'cache',
      name: 'DirectX 着色器缓存',
      path: path.join(local, 'D3DSCache'),
      risk: 'safe',
      reason: '游戏/图形着色器缓存。',
      selectedByDefault: true,
      cleanHint: '清理后首次启动相关程序可能略慢，会自动重建。',
    },
    {
      category: 'cache',
      name: '资源管理器缩略图缓存',
      path: path.join(local, 'Microsoft', 'Windows', 'Explorer'),
      risk: 'caution',
      reason: '缩略图数据库所在目录。',
      selectedByDefault: false,
      cleanHint: '清理后图标预览会重建；请勿误删 Explorer 下无关配置。',
    },
    {
      category: 'cache',
      name: '安装包缓存 (Package Cache)',
      path: path.join(local, 'Package Cache'),
      risk: 'caution',
      reason: '安装程序缓存，便于修复/卸载。',
      selectedByDefault: false,
      cleanHint: '可腾出较大空间，但之后某些软件“修复/修改”可能需重新下载。',
    },
    {
      category: 'cache',
      name: 'Windows 错误报告队列',
      path: path.join(local, 'Microsoft', 'Windows', 'WER', 'ReportQueue'),
      risk: 'safe',
      reason: '错误报告排队文件。',
      selectedByDefault: true,
      cleanHint: '一般可清，不影响日常使用。',
    },
    {
      category: 'cache',
      name: '字体缓存',
      path: path.join(local, 'Microsoft', 'FontCache'),
      risk: 'caution',
      reason: '字体渲染缓存。',
      selectedByDefault: false,
      cleanHint: '清理后可能短暂出现字体刷新，通常可恢复。',
    },
    {
      category: 'cache',
      name: 'Chrome 用户缓存（C盘）',
      path: path.join(local, 'Google', 'Chrome', 'User Data', 'Default', 'Cache'),
      risk: 'safe',
      reason: 'Chrome 默认配置缓存目录。',
      selectedByDefault: true,
      cleanHint: '建议先关闭 Chrome；登录态默认不在此目录。',
    },
    {
      category: 'cache',
      name: 'Edge 用户缓存（C盘）',
      path: path.join(local, 'Microsoft', 'Edge', 'User Data', 'Default', 'Cache'),
      risk: 'safe',
      reason: 'Edge 默认配置缓存目录。',
      selectedByDefault: true,
      cleanHint: '建议先关闭 Edge；不影响收藏与多数登录 Cookie。',
    },
    {
      category: 'update',
      name: 'Windows Update 下载缓存',
      path: path.join(winDir, 'SoftwareDistribution', 'Download'),
      risk: 'caution',
      reason: '已下载的更新包缓存，常是 C 盘大户。',
      selectedByDefault: false,
      cleanHint: '可显著释放空间；建议管理员权限，清理后更新可能重新下载。',
    },
    {
      category: 'update',
      name: '传递优化缓存',
      path: path.join(winDir, 'DeliveryOptimization', 'Cache'),
      risk: 'safe',
      reason: 'Windows 传递优化（P2P 更新）缓存。',
      selectedByDefault: true,
      cleanHint: '可清，不影响系统稳定性。',
    },
    {
      category: 'dump',
      name: '用户崩溃转储 CrashDumps',
      path: path.join(local, 'CrashDumps'),
      risk: 'safe',
      reason: '应用崩溃 dump。',
      selectedByDefault: true,
      cleanHint: '若不做崩溃排查，建议清理。',
    },
    {
      category: 'dump',
      name: '系统 Minidump',
      path: path.join(winDir, 'Minidump'),
      risk: 'caution',
      reason: '蓝屏/内核小转储。',
      selectedByDefault: false,
      cleanHint: '若近期蓝屏且要分析，请先备份；否则可清。',
    },
    {
      category: 'dump',
      name: '内存转储 MEMORY.DMP',
      path: path.join(winDir, 'MEMORY.DMP'),
      risk: 'caution',
      reason: '完整/核心内存转储文件。',
      selectedByDefault: false,
      cleanHint: '可能非常大；确认不需要诊断后可删。',
    },
    {
      category: 'devtools',
      name: 'npm 缓存',
      path: path.join(local, 'npm-cache'),
      risk: 'safe',
      reason: 'Node.js npm 包缓存。',
      selectedByDefault: true,
      cleanHint: '可清，下次安装依赖会重新拉取。',
    },
    {
      category: 'devtools',
      name: 'pip 缓存',
      path: path.join(local, 'pip', 'Cache'),
      risk: 'safe',
      reason: 'Python pip 缓存。',
      selectedByDefault: true,
      cleanHint: '可清，不影响已安装的 Python 包。',
    },
    {
      category: 'devtools',
      name: 'NuGet 缓存',
      path: path.join(local, 'NuGet', 'v3-cache'),
      risk: 'safe',
      reason: '.NET NuGet 缓存。',
      selectedByDefault: true,
      cleanHint: '可清，还原项目时会重新下载。',
    },
    {
      category: 'devtools',
      name: 'Yarn 缓存',
      path: path.join(local, 'Yarn', 'Cache'),
      risk: 'safe',
      reason: 'Yarn 包缓存。',
      selectedByDefault: true,
      cleanHint: '可清。',
    },
    {
      category: 'devtools',
      name: 'pnpm store（若在本地）',
      path: path.join(local, 'pnpm-store'),
      risk: 'caution',
      reason: 'pnpm 内容寻址存储。',
      selectedByDefault: false,
      cleanHint: '清理后 pnpm 项目需重新 fetch；确认不用再清。',
    },
    {
      category: 'system',
      name: 'Prefetch 预读取',
      path: path.join(winDir, 'Prefetch'),
      risk: 'caution',
      reason: '系统启动/程序预读取加速文件。',
      selectedByDefault: false,
      cleanHint: '可腾空间但可能短暂影响启动速度，非必要不建议常清。',
    },
    {
      category: 'system',
      name: 'Windows.old 旧系统残留',
      path: 'C:\\Windows.old',
      risk: 'high',
      reason: '系统升级后的旧 Windows 文件，通常很大。',
      selectedByDefault: false,
      cleanHint: '确认不再回退系统后，可用磁盘清理或本工具谨慎删除。',
    },
    {
      category: 'system',
      name: '用户下载目录（提示项）',
      path: path.join(home, 'Downloads'),
      risk: 'high',
      reason: '下载目录可能含重要安装包/文档。',
      selectedByDefault: false,
      cleanHint: '不自动清理；仅列出占用，请人工甄别。',
    },
  ]
}

async function findProgramLeftovers(installed: { locations: Set<string>; names: Set<string> }): Promise<Candidate[]> {
  const roots = ['C:\\Program Files', 'C:\\Program Files (x86)']
  const protectedNames = new Set([
    'windowsapps',
    'common files',
    'dotnet',
    'modifiablewindowsapps',
    'internet explorer',
    'windows defender',
    'windows defender advanced threat protection',
    'windows mail',
    'windows media player',
    'windows multimedia platform',
    'windows nt',
    'windows photo viewer',
    'windowsportabledevices',
    'windows portable devices',
    'windows security',
    'windowspowershell',
    'windows sidebar',
    'microsoft onedrive',
    'microsoft update health tools',
    'msbuild',
    'reference assemblies',
    '7-zip',
    'hyper-v',
    'java',
    'mozilla firefox',
    'google',
    'nvidia corporation',
    'realtek',
  ])
  const leftovers: Candidate[] = []

  for (const root of roots) {
    if (!(await pathExists(root))) continue
    let entries
    try {
      entries = await fs.readdir(root, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      throwIfStopped()
      if (!entry.isDirectory()) continue
      const lower = entry.name.toLowerCase()
      if (protectedNames.has(lower)) continue
      if (lower.includes('windows ') || lower.startsWith('microsoft ')) continue
      if (lower.includes('youyacao') || lower.includes('优雅草')) continue
      const full = path.join(root, entry.name)
      const normalized = path.normalize(full).toLowerCase()
      let matched = false
      for (const loc of installed.locations) {
        if (
          loc === normalized ||
          loc.startsWith(`${normalized}\\`) ||
          normalized.startsWith(`${loc}\\`) ||
          loc.includes(lower)
        ) {
          matched = true
          break
        }
      }
      if (!matched && nameLooksInstalled(entry.name, installed.names)) matched = true
      if (matched) continue

      leftovers.push({
        category: 'leftover',
        name: `疑似软件残留 · ${entry.name}`,
        path: full,
        risk: 'high',
        reason: 'Program Files 下存在目录，但卸载注册表未匹配到对应安装路径/名称。',
        selectedByDefault: false,
        cleanHint: '可能是已卸载残留，也可能是便携版/绿色版软件，删除前请打开位置确认。',
      })
    }
  }
  return leftovers.slice(0, 50)
}

async function findAppDataLeftovers(installed: { locations: Set<string>; names: Set<string> }): Promise<Candidate[]> {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const skip = new Set([
    'microsoft',
    'packages',
    'temp',
    'application data',
    'history',
    'temporary internet files',
    'programs',
    'npm-cache',
    'pip',
    'nuget',
    'yarn',
    'pnpm-store',
    'crashdumps',
    'd3dscache',
    'package cache',
    'google',
    'microsoft edge',
    'mozilla',
    'bravesoftware',
    'nvidia',
    'intel',
    'amd',
    'docker',
    'programs',
    'connecteddevicesplatform',
    'com.cursor-agent.app',
    'electron',
    'electron-builder',
    'pub',
    'youyacaocleaner-updater',
    'youyacaopicture-updater',
  ])
  const leftovers: Candidate[] = []
  let entries
  try {
    entries = await fs.readdir(local, { withFileTypes: true })
  } catch {
    return leftovers
  }

  for (const entry of entries) {
    throwIfStopped()
    if (!entry.isDirectory()) continue
    const lower = entry.name.toLowerCase()
    if (skip.has(lower)) continue
    if (lower.includes('youyacao') || lower.includes('优雅草') || lower.endsWith('-updater')) continue
    const full = path.join(local, entry.name)
    let matched = false
    for (const loc of installed.locations) {
      if (loc.includes(lower)) {
        matched = true
        break
      }
    }
    if (!matched && nameLooksInstalled(entry.name, installed.names)) matched = true
    if (matched) continue

    try {
      const stat = await fs.stat(full)
      const days = (Date.now() - stat.mtimeMs) / 86_400_000
      if (days < 45) continue
      const size = await dirSize(full)
      if (size < 30 * 1024 * 1024) continue
      leftovers.push({
        category: 'leftover',
        name: `AppData 疑似残留 · ${entry.name}`,
        path: full,
        risk: 'high',
        reason: `本地应用数据约 ${Math.floor(days)} 天未更新，且未匹配已知安装路径/名称。`,
        selectedByDefault: false,
        cleanHint: '高概率是卸载残留配置/缓存，删除前建议 AI 分析或打开目录确认。',
      })
    } catch (error) {
      if (error instanceof Error && error.name === 'OpsAbortError') throw error
      /* ignore */
    }
  }
  return leftovers.slice(0, 40)
}

async function measurePath(target: string): Promise<{ sizeBytes: number; status: CDriveItem['status'] }> {
  if (!(await pathExists(target))) return { sizeBytes: 0, status: 'missing' }
  try {
    const stat = await fs.lstat(target)
    if (stat.isFile()) {
      return { sizeBytes: stat.size, status: stat.size > 0 ? 'ready' : 'empty' }
    }
    const sizeBytes = await dirSize(target)
    return { sizeBytes, status: sizeBytes > 0 ? 'ready' : 'empty' }
  } catch {
    return { sizeBytes: 0, status: 'missing' }
  }
}

export async function scanCDrive(options: CDriveScanOptions = {}): Promise<CDriveItem[]> {
  const items: CDriveItem[] = []
  let found = 0

  const checkpoint = async () => {
    if (!options.shouldContinue) return true
    return options.shouldContinue()
  }

  log(options, 'info', '启动 C 盘专清扫描（将逐项检测并给出判断）…', found)
  if (!(await checkpoint())) {
    log(options, 'stopped', '扫描已停止', found)
    return items
  }

  log(options, 'info', '读取已安装软件路径/名称，用于识别残留…', found)
  let installed: { locations: Set<string>; names: Set<string> }
  try {
    installed = await listInstalledSoftware()
  } catch (error) {
    if (error instanceof Error && (error.name === 'OpsAbortError' || error.name === 'AbortError')) {
      log(options, 'stopped', '扫描已停止', found)
      return items
    }
    throw error
  }
  log(options, 'info', `已读取安装路径 ${installed.locations.size} 条、软件名 ${installed.names.size} 条`, found)

  let candidates: Candidate[] = []
  try {
    candidates = [
      ...buildStaticCandidates(),
      ...(await findProgramLeftovers(installed)),
      ...(await findAppDataLeftovers(installed)),
    ]
  } catch (error) {
    if (error instanceof Error && error.name === 'OpsAbortError') {
      log(options, 'stopped', `扫描已停止 · 已列出 ${items.length} 项`, found)
      return sortItems(items)
    }
    throw error
  }

  for (const candidate of candidates) {
    if (!(await checkpoint())) {
      log(options, 'stopped', `扫描已停止 · 已列出 ${items.length} 项`, found)
      return sortItems(items)
    }

    log(options, 'info', `检测: ${candidate.name}`, found, candidate.path)
    let sizeBytes = 0
    let status: CDriveItem['status'] = 'missing'
    try {
      const measured = await measurePath(candidate.path)
      sizeBytes = measured.sizeBytes
      status = measured.status
    } catch (error) {
      if (error instanceof Error && error.name === 'OpsAbortError') {
        log(options, 'stopped', `扫描已停止 · 已列出 ${items.length} 项`, found)
        return sortItems(items)
      }
      throw error
    }
    const judged = buildJudgment(candidate, sizeBytes, status)

    // 常驻清单：静态项全部列出；残留仅在存在且有占用时列出
    const isLeftover = candidate.category === 'leftover'
    if (isLeftover && (status === 'missing' || sizeBytes < 1024 * 1024)) continue

    found += 1
    const item: CDriveItem = {
      id: `${candidate.category}:${candidate.path}`,
      category: candidate.category,
      name: candidate.name,
      path: candidate.path,
      sizeBytes,
      risk: candidate.risk,
      reason: candidate.reason,
      verdict: judged.verdict,
      judgment: judged.judgment,
      selectedByDefault: judged.selectedByDefault && status === 'ready' && sizeBytes >= 64 * 1024,
      status,
    }
    items.push(item)

    if (status === 'ready' && sizeBytes >= 64 * 1024) {
      log(options, 'found', `[${judged.verdict}] ${candidate.name} · ${formatBytes(sizeBytes)}`, found, candidate.path)
    } else {
      log(options, 'warn', `[${judged.verdict}] ${candidate.name}`, found, candidate.path)
    }
  }

  const sorted = sortItems(items)
  const cleanable = sorted.filter((i) => i.verdict === '建议清理' || i.verdict === '可清理但谨慎').length
  log(options, 'done', `扫描完成 · 共列出 ${sorted.length} 项，其中可关注清理 ${cleanable} 项`, sorted.length)
  return sorted
}

function sortItems(items: CDriveItem[]): CDriveItem[] {
  const rank: Record<CDriveVerdict, number> = {
    建议清理: 0,
    可清理但谨慎: 1,
    '建议保留/确认后再清': 2,
    当前无需清理: 3,
    路径不存在: 4,
  }
  return [...items].sort((a, b) => {
    const byVerdict = rank[a.verdict] - rank[b.verdict]
    if (byVerdict !== 0) return byVerdict
    return b.sizeBytes - a.sizeBytes
  })
}

export async function cleanCDriveItems(paths: string[]): Promise<{ deletedBytes: number; errors: string[] }> {
  let deletedBytes = 0
  const errors: string[] = []
  for (const target of paths) {
    throwIfStopped()
    const normalized = path.normalize(target)
    if (!/^[cC]:\\/.test(normalized)) {
      errors.push(`${target}: 仅允许清理 C 盘路径`)
      continue
    }
    const blocked = [
      'C:\\',
      'C:\\Windows',
      'C:\\Users',
      'C:\\Program Files',
      'C:\\Program Files (x86)',
      'C:\\ProgramData',
    ]
    if (blocked.some((b) => path.normalize(b).toLowerCase() === normalized.toLowerCase())) {
      errors.push(`${target}: 拒绝删除关键系统根目录`)
      continue
    }
    // Downloads: refuse bulk delete of whole folder
    if (/\\Downloads$/i.test(normalized)) {
      errors.push(`${target}: 下载目录不支持整目录一键删除，请手动甄别`)
      continue
    }

    try {
      const size = await dirSize(normalized)
      const cleanContentsOnly =
        /\\Temp$/i.test(normalized) ||
        /\\Download$/i.test(normalized) ||
        /\\Cache$/i.test(normalized) ||
        /\\ReportQueue$/i.test(normalized) ||
        /\\Prefetch$/i.test(normalized) ||
        /\\Explorer$/i.test(normalized)

      if (cleanContentsOnly) {
        const entries = await fs.readdir(normalized, { withFileTypes: true })
        for (const entry of entries) {
          throwIfStopped()
          // Keep critical explorer settings if present
          if (/\\Explorer$/i.test(normalized) && !/thumbcache/i.test(entry.name) && !/\.db$/i.test(entry.name)) {
            continue
          }
          const child = path.join(normalized, entry.name)
          const result = await removePath(child)
          if (!result.ok && result.error) errors.push(`${child}: ${result.error}`)
        }
        deletedBytes += size
      } else if ((await fs.lstat(normalized)).isFile()) {
        const result = await removePath(normalized)
        if (result.ok) deletedBytes += size
        else if (result.error) errors.push(`${normalized}: ${result.error}`)
      } else {
        const result = await removePath(normalized)
        if (result.ok) deletedBytes += size
        else if (result.error) errors.push(`${normalized}: ${result.error}`)
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'OpsAbortError') throw error
      errors.push(`${target}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { deletedBytes, errors }
}
