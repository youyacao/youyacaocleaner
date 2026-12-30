import { app, BrowserWindow, dialog, ipcMain, nativeImage, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { scanBrowsers, cleanBrowserProfiles } from './cleaners/browser'
import { scanAllSoftware, scanAllExtensions, uninstallSoftware } from './cleaners/software'
import { scanLargeFiles, deleteLargeFiles, type ScanLogEvent } from './cleaners/largeFiles'
import { scanCDrive, cleanCDriveItems, type CDriveScanLog } from './cleaners/cDrive'
import {
  analyzeWithDeepseek,
  analyzeOnlineWithDeepseek,
  testDeepseekConnection,
  type AiAnalyzeTarget,
} from './ai/deepseek'
import {
  clearDeepseekApiKey,
  getDeepseekKeyInfo,
  saveDeepseekApiKey,
} from './settings/store'
import type { BrowserProfile, SoftwareItem } from './cleaners/types'
import {
  checkpoint,
  getOpsStatus,
  isStopped,
  pauseOps,
  requestForceStop,
  requestStop,
  resumeOps,
  runJob,
} from './ops'

let scanBusy = false

function resolveAppIcon(): string {
  const candidates = [
    path.join(__dirname, '../build/icon.ico'),
    path.join(process.cwd(), 'build/icon.ico'),
    path.join(__dirname, '../build/icon.png'),
    path.join(process.cwd(), 'build/icon.png'),
    path.join(process.cwd(), 'src/logo.png'),
  ]
  return candidates.find((file) => fs.existsSync(file)) || ''
}

function createWindow() {
  const iconPath = resolveAppIcon()
  const win = new BrowserWindow({
    width: 1220,
    height: 800,
    minWidth: 980,
    minHeight: 680,
    title: '优雅草清理器',
    backgroundColor: '#0b1220',
    autoHideMenuBar: true,
    icon: iconPath || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  if (iconPath && process.platform === 'win32') {
    win.setIcon(nativeImage.createFromPath(iconPath))
  }

  if (process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function bindScanControl(sendLog: (payload: ScanLogEvent | CDriveScanLog) => void) {
  let pauseNotified = false
  return async () => {
    while (getOpsStatus().paused && !isStopped()) {
      if (!pauseNotified) {
        pauseNotified = true
        sendLog({
          level: 'paused',
          message: '扫描已暂停 · 点击继续恢复',
          found: 0,
        })
      }
      await sleep(80)
    }
    if (pauseNotified && !isStopped()) {
      pauseNotified = false
      sendLog({
        level: 'info',
        message: '继续扫描…',
        found: 0,
      })
    }
    return checkpoint()
  }
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.youyacao.cleaner')
  }

  ipcMain.handle('browser:scan', () => runJob(() => scanBrowsers()))
  ipcMain.handle(
    'browser:clean',
    (_event, payload: { profiles: BrowserProfile[]; keepCookies: boolean; keepLogin: boolean }) =>
      runJob(() => cleanBrowserProfiles(payload)),
  )
  ipcMain.handle('software:scan-apps', () => runJob(() => scanAllSoftware()))
  ipcMain.handle('software:scan-extensions', () => runJob(() => scanAllExtensions()))
  ipcMain.handle('software:uninstall', (_event, item: SoftwareItem) => runJob(() => uninstallSoftware(item)))

  ipcMain.handle(
    'files:scan',
    async (
      event,
      payload: number | { minBytes: number; customRoots?: string[]; includeDefaultRoots?: boolean },
    ) => {
      if (scanBusy) throw new Error('已有扫描任务在进行中')
      const minBytes = typeof payload === 'number' ? payload : payload.minBytes
      const customRoots = typeof payload === 'number' ? [] : payload.customRoots || []
      const includeDefaultRoots = typeof payload === 'number' ? true : payload.includeDefaultRoots !== false
      scanBusy = true
      const sendLog = (payloadLog: ScanLogEvent) => {
        if (!event.sender.isDestroyed()) event.sender.send('files:scan-log', payloadLog)
      }
      try {
        return await runJob(() =>
          scanLargeFiles(minBytes, {
            customRoots,
            includeDefaultRoots,
            onLog: sendLog,
            shouldContinue: bindScanControl(sendLog),
          }),
        )
      } finally {
        scanBusy = false
      }
    },
  )

  ipcMain.handle('files:scan-pause', () => pauseOps())
  ipcMain.handle('files:scan-resume', () => resumeOps())
  ipcMain.handle('files:scan-stop', () => requestStop())
  ipcMain.handle('files:delete', (_event, paths: string[]) => runJob(() => deleteLargeFiles(paths)))

  ipcMain.handle('cdrive:scan', async (event) => {
    if (scanBusy) throw new Error('已有扫描任务在进行中')
    scanBusy = true
    const sendLog = (payload: CDriveScanLog) => {
      if (!event.sender.isDestroyed()) event.sender.send('cdrive:scan-log', payload)
    }
    try {
      return await runJob(() =>
        scanCDrive({
          onLog: sendLog,
          shouldContinue: bindScanControl(sendLog),
        }),
      )
    } finally {
      scanBusy = false
    }
  })
  ipcMain.handle('cdrive:scan-pause', () => pauseOps())
  ipcMain.handle('cdrive:scan-resume', () => resumeOps())
  ipcMain.handle('cdrive:scan-stop', () => requestStop())
  ipcMain.handle('cdrive:clean', (_event, paths: string[]) => runJob(() => cleanCDriveItems(paths)))

  ipcMain.handle('ops:stop', () => requestStop())
  ipcMain.handle('ops:force-stop', () => requestForceStop())
  ipcMain.handle('ops:status', () => getOpsStatus())
  ipcMain.handle('ops:pause', () => pauseOps())
  ipcMain.handle('ops:resume', () => resumeOps())

  ipcMain.handle('settings:deepseek:get', () => getDeepseekKeyInfo())
  ipcMain.handle('settings:deepseek:save', (_event, apiKey: string) => saveDeepseekApiKey(apiKey))
  ipcMain.handle('settings:deepseek:clear', () => clearDeepseekApiKey())
  ipcMain.handle('ai:analyze', (_event, target: AiAnalyzeTarget) => runJob(() => analyzeWithDeepseek(target)))
  ipcMain.handle('ai:analyze-online', (_event, target: AiAnalyzeTarget) =>
    runJob(() => analyzeOnlineWithDeepseek(target)),
  )
  ipcMain.handle('ai:test', () => runJob(() => testDeepseekConnection()))

  ipcMain.handle('dialog:pick-folder', async () => {
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
    const result = await dialog.showOpenDialog(win ?? undefined, {
      title: '选择大文件扫描根目录',
      properties: ['openDirectory'],
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })
  ipcMain.handle('shell:show', (_event, target: string) => shell.showItemInFolder(target))
  ipcMain.handle('shell:open', (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url)
    return Promise.reject(new Error('仅允许打开 http/https 链接'))
  })

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
