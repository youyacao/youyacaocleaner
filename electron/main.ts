import { app, BrowserWindow, ipcMain, shell } from 'electron'
import path from 'node:path'
import { scanBrowsers, cleanBrowserProfiles } from './cleaners/browser'
import { scanSoftware, uninstallSoftware } from './cleaners/software'
import { scanLargeFiles, deleteLargeFiles } from './cleaners/largeFiles'
import type { BrowserProfile, SoftwareItem } from './cleaners/types'

function createWindow() {
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
    title: '优雅草清理器',
    backgroundColor: '#0b1220',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

app.whenReady().then(() => {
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

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
