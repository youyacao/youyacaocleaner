import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { BrowserProfile, LargeFileItem, SoftwareItem } from './cleaners/types'
import type { ScanLogEvent } from './cleaners/largeFiles'
import type { CDriveItem, CDriveScanLog } from './cleaners/cDrive'
import type { AiAnalyzeResult, AiAnalyzeTarget } from './ai/deepseek'
import type { DeepseekKeyInfo } from './settings/store'

const api = {
  scanBrowsers: (): Promise<BrowserProfile[]> => ipcRenderer.invoke('browser:scan'),
  cleanBrowsers: (payload: {
    profiles: BrowserProfile[]
    keepCookies: boolean
    keepLogin: boolean
  }): Promise<{ deletedBytes: number; errors: string[] }> => ipcRenderer.invoke('browser:clean', payload),

  scanAllSoftware: (): Promise<SoftwareItem[]> => ipcRenderer.invoke('software:scan-apps'),
  scanAllExtensions: (): Promise<SoftwareItem[]> => ipcRenderer.invoke('software:scan-extensions'),
  uninstallSoftware: (item: SoftwareItem): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('software:uninstall', item),

  scanLargeFiles: (
    minBytes: number,
    options?: { customRoots?: string[]; includeDefaultRoots?: boolean },
  ): Promise<LargeFileItem[]> =>
    ipcRenderer.invoke('files:scan', { minBytes, ...options }),
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:pick-folder'),
  pauseLargeFileScan: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('files:scan-pause'),
  resumeLargeFileScan: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('files:scan-resume'),
  stopLargeFileScan: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('files:scan-stop'),
  onLargeFileScanLog: (listener: (event: ScanLogEvent) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, payload: ScanLogEvent) => listener(payload)
    ipcRenderer.on('files:scan-log', handler)
    return () => ipcRenderer.removeListener('files:scan-log', handler)
  },
  deleteLargeFiles: (paths: string[]): Promise<{ deletedBytes: number; errors: string[] }> =>
    ipcRenderer.invoke('files:delete', paths),

  scanCDrive: (): Promise<CDriveItem[]> => ipcRenderer.invoke('cdrive:scan'),
  pauseCDriveScan: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('cdrive:scan-pause'),
  resumeCDriveScan: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('cdrive:scan-resume'),
  stopCDriveScan: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('cdrive:scan-stop'),
  onCDriveScanLog: (listener: (event: CDriveScanLog) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, payload: CDriveScanLog) => listener(payload)
    ipcRenderer.on('cdrive:scan-log', handler)
    return () => ipcRenderer.removeListener('cdrive:scan-log', handler)
  },
  cleanCDrive: (paths: string[]): Promise<{ deletedBytes: number; errors: string[] }> =>
    ipcRenderer.invoke('cdrive:clean', paths),

  getDeepseekKey: (): Promise<DeepseekKeyInfo> => ipcRenderer.invoke('settings:deepseek:get'),
  saveDeepseekKey: (apiKey: string): Promise<DeepseekKeyInfo> => ipcRenderer.invoke('settings:deepseek:save', apiKey),
  clearDeepseekKey: (): Promise<DeepseekKeyInfo> => ipcRenderer.invoke('settings:deepseek:clear'),
  analyzeWithAi: (target: AiAnalyzeTarget): Promise<AiAnalyzeResult> => ipcRenderer.invoke('ai:analyze', target),
  analyzeOnlineWithAi: (target: AiAnalyzeTarget): Promise<AiAnalyzeResult> =>
    ipcRenderer.invoke('ai:analyze-online', target),
  testDeepseek: (): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke('ai:test'),

  showInFolder: (target: string): Promise<void> => ipcRenderer.invoke('shell:show', target),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:open', url),

  stopOps: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('ops:stop'),
  forceStopOps: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('ops:force-stop'),
  getOpsStatus: (): Promise<{ busy: boolean; paused: boolean; stopping: boolean }> => ipcRenderer.invoke('ops:status'),
  onOpsStatus: (listener: (status: { busy: boolean; paused: boolean; stopping: boolean }) => void): (() => void) => {
    const handler = (
      _event: IpcRendererEvent,
      payload: { busy: boolean; paused: boolean; stopping: boolean },
    ) => listener(payload)
    ipcRenderer.on('ops:status', handler)
    return () => ipcRenderer.removeListener('ops:status', handler)
  },
  onOpsAborted: (listener: (payload: { forced: boolean }) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, payload: { forced: boolean }) => listener(payload)
    ipcRenderer.on('ops:aborted', handler)
    return () => ipcRenderer.removeListener('ops:aborted', handler)
  },
}

contextBridge.exposeInMainWorld('cleaner', api)

export type CleanerApi = typeof api
