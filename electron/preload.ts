import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { BrowserProfile, LargeFileItem, SoftwareItem } from './cleaners/types'
import type { ScanLogEvent } from './cleaners/largeFiles'

const api = {
  scanBrowsers: (): Promise<BrowserProfile[]> => ipcRenderer.invoke('browser:scan'),
  cleanBrowsers: (payload: {
    profiles: BrowserProfile[]
    keepCookies: boolean
    keepLogin: boolean
  }): Promise<{ deletedBytes: number; errors: string[] }> => ipcRenderer.invoke('browser:clean', payload),
  scanSoftware: (idleDays: number): Promise<SoftwareItem[]> => ipcRenderer.invoke('software:scan', idleDays),
  uninstallSoftware: (item: SoftwareItem): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('software:uninstall', item),
  scanLargeFiles: (minBytes: number): Promise<LargeFileItem[]> => ipcRenderer.invoke('files:scan', minBytes),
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
  showInFolder: (target: string): Promise<void> => ipcRenderer.invoke('shell:show', target),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:open', url),
}

contextBridge.exposeInMainWorld('cleaner', api)

export type CleanerApi = typeof api
