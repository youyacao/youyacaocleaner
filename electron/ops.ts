import { BrowserWindow } from 'electron'

export class OpsAbortError extends Error {
  forced: boolean

  constructor(forced = false) {
    super(forced ? '操作已强制停止' : '操作已停止')
    this.name = 'OpsAbortError'
    this.forced = forced
  }
}

type OpsStatus = {
  busy: boolean
  paused: boolean
  stopping: boolean
}

let activeJobs = 0
let stopped = false
let paused = false
let forced = false
let abortController = new AbortController()

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function broadcast(channel: string, payload?: unknown) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

export function getOpsStatus(): OpsStatus {
  return {
    busy: activeJobs > 0,
    paused,
    stopping: stopped,
  }
}

function notifyStatus() {
  broadcast('ops:status', getOpsStatus())
}

export function beginJob() {
  if (activeJobs === 0) {
    stopped = false
    paused = false
    forced = false
    abortController = new AbortController()
  }
  activeJobs += 1
  notifyStatus()
}

export function endJob() {
  activeJobs = Math.max(0, activeJobs - 1)
  if (activeJobs === 0) {
    stopped = false
    paused = false
    forced = false
    abortController = new AbortController()
  }
  notifyStatus()
}

export async function runJob<T>(work: () => Promise<T>): Promise<T> {
  beginJob()
  try {
    return await work()
  } catch (error) {
    if (isAbortError(error) || stopped) throw new OpsAbortError(forced)
    throw error
  } finally {
    endJob()
  }
}

export function requestStop() {
  stopped = true
  paused = false
  abortController.abort()
  notifyStatus()
  return { ok: true }
}

export function requestForceStop() {
  stopped = true
  paused = false
  forced = true
  abortController.abort()
  notifyStatus()
  broadcast('ops:aborted', { forced: true })
  return { ok: true }
}

export function pauseOps() {
  if (activeJobs === 0 || stopped) return { ok: false }
  paused = true
  notifyStatus()
  return { ok: true }
}

export function resumeOps() {
  if (activeJobs === 0 || stopped) return { ok: false }
  paused = false
  notifyStatus()
  return { ok: true }
}

export function isStopped() {
  return stopped
}

export function isForced() {
  return forced
}

export function getAbortSignal() {
  return abortController.signal
}

export function throwIfStopped() {
  if (stopped) throw new OpsAbortError(forced)
}

export async function checkpoint(): Promise<boolean> {
  while (paused && !stopped) {
    await sleep(80)
  }
  return !stopped
}

export function abortAwareSignal(timeoutMs?: number): AbortSignal {
  const current = abortController.signal
  if (!timeoutMs) return current
  const timeout = AbortSignal.timeout(timeoutMs)
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([current, timeout])
  return current
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof OpsAbortError) return true
  if (!error || typeof error !== 'object') return false
  const name = 'name' in error ? String(error.name) : ''
  return name === 'AbortError' || name === 'OpsAbortError'
}
