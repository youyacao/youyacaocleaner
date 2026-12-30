import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { throwIfStopped } from '../ops'
import { pathExists, removePath } from './fsutil'
import type { LargeFileItem } from './types'

const SKIP_DIR_NAMES = new Set([
  'node_modules',
  '.git',
  'Windows',
  'System Volume Information',
  '$Recycle.Bin',
  '$RECYCLE.BIN',
  'AppData',
  'Program Files',
  'Program Files (x86)',
  'ProgramData',
])

export type ScanLogLevel = 'info' | 'found' | 'warn' | 'done' | 'paused' | 'stopped'

export interface ScanLogEvent {
  level: ScanLogLevel
  message: string
  found: number
  path?: string
}

export interface ScanOptions {
  extraRoots?: string[]
  customRoots?: string[]
  includeDefaultRoots?: boolean
  quiet?: boolean
  onLog?: (event: ScanLogEvent) => void
  shouldContinue?: () => Promise<boolean>
}

export function defaultLargeFileRoots(): string[] {
  const home = os.homedir()
  return [
    path.join(home, 'Desktop'),
    path.join(home, 'Documents'),
    path.join(home, 'Downloads'),
    path.join(home, 'Videos'),
    path.join(home, 'Pictures'),
    path.join(home, 'Music'),
    'D:\\',
    'E:\\',
  ]
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function uniqueRoots(roots: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const root of roots) {
    const normalized = path.resolve(root.trim())
    const key = normalized.toLowerCase()
    if (!root.trim() || seen.has(key)) continue
    seen.add(key)
    result.push(normalized)
  }
  return result
}

export async function scanLargeFiles(minBytes: number, options: ScanOptions = {}): Promise<LargeFileItem[]> {
  const includeDefaults = options.includeDefaultRoots !== false
  const roots = uniqueRoots([
    ...(includeDefaults ? defaultLargeFileRoots() : []),
    ...(options.customRoots || []),
    ...(options.extraRoots || []),
  ])
  const found: LargeFileItem[] = []
  const quiet = Boolean(options.quiet)
  let dirCount = 0
  let lastDirLogAt = 0

  const log = (level: ScanLogLevel, message: string, filePath?: string) => {
    if (quiet && level !== 'done' && level !== 'stopped') return
    options.onLog?.({
      level,
      message,
      found: found.length,
      path: filePath,
    })
  }

  const checkpoint = async () => {
    if (!options.shouldContinue) return true
    return options.shouldContinue()
  }

  log('info', `启动大文件扫描 · 阈值 ${formatThreshold(minBytes)} · 根目录 ${roots.length} 个`)
  if (roots.length === 0) {
    log('warn', '未设置扫描根目录，已中止')
    return []
  }

  try {
  for (const root of roots) {
    if (!(await checkpoint())) {
      log('stopped', '扫描已停止')
      return sortAndLimit(found)
    }

    if (!(await pathExists(root))) {
      log('warn', `跳过不存在的路径: ${root}`)
      continue
    }

    log('info', `进入扫描根目录: ${root}`, root)
    const stopped = await walk(root, minBytes, found, 0, {
      checkpoint,
      onDir: async (dir) => {
        dirCount += 1
        const now = Date.now()
        if (now - lastDirLogAt > 160 || dirCount % 25 === 0) {
          lastDirLogAt = now
          log('info', `扫描中 · ${dir}`, dir)
          // yield to UI / pause loop
          await sleep(0)
        }
      },
      onFound: (item) => {
        log('found', `命中大文件 ${formatThreshold(item.sizeBytes)} · ${item.path}`, item.path)
      },
    })

    if (stopped) {
      log('stopped', `扫描已停止 · 已发现 ${found.length} 个文件`)
      return sortAndLimit(found)
    }
  }

  const result = sortAndLimit(found)
  log('done', `扫描完成 · 共发现 ${result.length} 个大文件`)
  return result
  } catch (error) {
    if (error instanceof Error && error.name === 'OpsAbortError') {
      log('stopped', `扫描已停止 · 已发现 ${found.length} 个文件`)
      return sortAndLimit(found)
    }
    throw error
  }
}

async function walk(
  dir: string,
  minBytes: number,
  found: LargeFileItem[],
  depth: number,
  hooks: {
    checkpoint: () => Promise<boolean>
    onDir: (dir: string) => Promise<void>
    onFound: (item: LargeFileItem) => void
  },
): Promise<boolean> {
  if (depth > 12) return false
  if (!(await hooks.checkpoint())) return true

  await hooks.onDir(dir)

  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return false
  }

  for (const entry of entries) {
    throwIfStopped()
    if (!(await hooks.checkpoint())) return true
    if (SKIP_DIR_NAMES.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    try {
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        const stopped = await walk(full, minBytes, found, depth + 1, hooks)
        if (stopped) return true
        continue
      }
      if (!entry.isFile()) continue
      const stat = await fs.stat(full)
      if (stat.size >= minBytes) {
        const item: LargeFileItem = {
          path: full,
          sizeBytes: stat.size,
          mtime: new Date(stat.mtimeMs).toISOString(),
        }
        found.push(item)
        hooks.onFound(item)
      }
    } catch {
      /* skip locked files */
    }
  }
  return false
}

function sortAndLimit(found: LargeFileItem[]): LargeFileItem[] {
  return found.sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 400)
}

function formatThreshold(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(bytes >= 10 * 1024 ** 3 ? 0 : 1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`
  return `${bytes} B`
}

export async function deleteLargeFiles(paths: string[]): Promise<{ deletedBytes: number; errors: string[] }> {
  let deletedBytes = 0
  const errors: string[] = []
  for (const target of paths) {
    throwIfStopped()
    try {
      const stat = await fs.stat(target)
      const result = await removePath(target)
      if (result.ok) deletedBytes += stat.size
      else if (result.error) errors.push(`${target}: ${result.error}`)
    } catch (error) {
      if (error instanceof Error && error.name === 'OpsAbortError') throw error
      errors.push(`${target}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { deletedBytes, errors }
}
