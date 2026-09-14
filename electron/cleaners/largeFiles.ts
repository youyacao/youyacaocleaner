import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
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

function defaultRoots(): string[] {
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

export async function scanLargeFiles(minBytes: number, extraRoots: string[] = []): Promise<LargeFileItem[]> {
  const roots = [...defaultRoots(), ...extraRoots]
  const found: LargeFileItem[] = []

  for (const root of roots) {
    if (!(await pathExists(root))) continue
    await walk(root, minBytes, found, 0)
  }

  return found.sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 400)
}

async function walk(dir: string, minBytes: number, found: LargeFileItem[], depth: number): Promise<void> {
  if (depth > 12) return
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    if (SKIP_DIR_NAMES.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    try {
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        await walk(full, minBytes, found, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      const stat = await fs.stat(full)
      if (stat.size >= minBytes) {
        found.push({
          path: full,
          sizeBytes: stat.size,
          mtime: new Date(stat.mtimeMs).toISOString(),
        })
      }
    } catch {
      /* skip locked files */
    }
  }
}

export async function deleteLargeFiles(paths: string[]): Promise<{ deletedBytes: number; errors: string[] }> {
  let deletedBytes = 0
  const errors: string[] = []
  for (const target of paths) {
    try {
      const stat = await fs.stat(target)
      const result = await removePath(target)
      if (result.ok) deletedBytes += stat.size
      else if (result.error) errors.push(`${target}: ${result.error}`)
    } catch (error) {
      errors.push(`${target}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { deletedBytes, errors }
}
