import fs from 'node:fs/promises'
import path from 'node:path'
import { throwIfStopped } from '../ops'

/** Decode Windows console / file bytes: UTF-8 first, then GB18030/GBK. */
export function decodeWinStdout(data: Buffer | string): string {
  if (typeof data === 'string') return data
  let buf = data
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    buf = buf.subarray(3)
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    try {
      return new TextDecoder('gb18030').decode(buf)
    } catch {
      return buf.toString('utf8')
    }
  }
}

/** Trim registry strings that contain NULs or leftover binary garbage. */
export function cleanRegistryText(value?: string | null): string {
  if (!value) return ''
  const cut = String(value).split('\u0000')[0] || ''
  return cut.replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\uFFFD+/g, '').trim()
}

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
  throwIfStopped()
  try {
    const stat = await fs.lstat(target)
    if (stat.isSymbolicLink()) return 0
    if (stat.isFile()) return stat.size
    if (!stat.isDirectory()) return 0

    const entries = await fs.readdir(target, { withFileTypes: true })
    let total = 0
    for (const entry of entries) {
      throwIfStopped()
      if (skipNames.has(entry.name)) continue
      total += await dirSize(path.join(target, entry.name), skipNames)
    }
    return total
  } catch (error) {
    if (error instanceof Error && error.name === 'OpsAbortError') throw error
    return 0
  }
}

export async function collectFiles(target: string): Promise<string[]> {
  const files: string[] = []
  throwIfStopped()
  try {
    const stat = await fs.lstat(target)
    if (stat.isSymbolicLink()) return files
    if (stat.isFile()) return [target]
    if (!stat.isDirectory()) return files
    const entries = await fs.readdir(target, { withFileTypes: true })
    for (const entry of entries) {
      throwIfStopped()
      files.push(...(await collectFiles(path.join(target, entry.name))))
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'OpsAbortError') throw error
    /* locked / missing */
  }
  return files
}

export async function removePath(target: string): Promise<{ ok: boolean; error?: string }> {
  throwIfStopped()
  try {
    await fs.rm(target, { recursive: true, force: true, maxRetries: 1 })
    return { ok: true }
  } catch (error) {
    if (error instanceof Error && error.name === 'OpsAbortError') throw error
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function daysSince(date: Date | null): number | null {
  if (!date) return null
  const diff = Date.now() - date.getTime()
  return Math.max(0, Math.floor(diff / 86_400_000))
}
