import fs from 'node:fs/promises'
import path from 'node:path'

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** i
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}

export async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

export async function dirSize(target: string, skipNames: Set<string> = new Set()): Promise<number> {
  try {
    const stat = await fs.lstat(target)
    if (stat.isSymbolicLink()) return 0
    if (stat.isFile()) return stat.size
    if (!stat.isDirectory()) return 0

    const entries = await fs.readdir(target, { withFileTypes: true })
    let total = 0
    for (const entry of entries) {
      if (skipNames.has(entry.name)) continue
      total += await dirSize(path.join(target, entry.name), skipNames)
    }
    return total
  } catch {
    return 0
  }
}

export async function collectFiles(target: string): Promise<string[]> {
  const files: string[] = []
  try {
    const stat = await fs.lstat(target)
    if (stat.isSymbolicLink()) return files
    if (stat.isFile()) return [target]
    if (!stat.isDirectory()) return files
    const entries = await fs.readdir(target, { withFileTypes: true })
    for (const entry of entries) {
      files.push(...(await collectFiles(path.join(target, entry.name))))
    }
  } catch {
    /* locked / missing */
  }
  return files
}

export async function removePath(target: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await fs.rm(target, { recursive: true, force: true, maxRetries: 1 })
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function daysSince(date: Date | null): number | null {
  if (!date) return null
  const diff = Date.now() - date.getTime()
  return Math.max(0, Math.floor(diff / 86_400_000))
}
