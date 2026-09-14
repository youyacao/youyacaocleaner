import { app, BrowserWindow, ipcMain, nativeImage, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { scanBrowsers, cleanBrowserProfiles } from './cleaners/browser'
import { scanSoftware, uninstallSoftware } from './cleaners/software'
import { scanLargeFiles, deleteLargeFiles } from './cleaners/largeFiles'
import type { BrowserProfile, SoftwareItem } from './cleaners/types'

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
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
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

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.youyacao.cleaner')
  }

  ipcMain.handle('browser:scan', () => scanBrowsers())
  ipcMain.handle(
    'browser:clean',
    (_event, payload: { profiles: BrowserProfile[]; keepCookies: boolean; keepLogin: boolean }) =>
      cleanBrowserProfiles(payload),
  )
  ipcMain.handle('software:scan', (_event, idleDays: number) => scanSoftware(idleDays))
  ipcMain.handle('software:uninstall', (_event, item: SoftwareItem) => uninstallSoftware(item))
  ipcMain.handle('files:scan', (_event, minBytes: number) => scanLargeFiles(minBytes))
  ipcMain.handle('files:delete', (_event, paths: string[]) => deleteLargeFiles(paths))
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
