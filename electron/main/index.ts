import { app, BrowserWindow, Tray, Menu, nativeImage } from 'electron'
import path from 'path'
import { registerIpcHandlers } from './ipc-handlers'
import { SingBoxManager } from './sing-box'
import { ProxyManager } from './proxy'

const isDev = process.env.NODE_ENV === 'development'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

export async function quit() {
  if (isQuitting) return
  isQuitting = true
  await singBoxManager.stop()
  await proxyManager.clear()
  app.quit()
}

export const singBoxManager = new SingBoxManager()
export const proxyManager = new ProxyManager()

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 620,
    minWidth: 800,
    minHeight: 560,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      // dev: vite-plugin-electron 把 preload 编译到 dist/electron/preload/
      // prod: 同路径
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('close', (e) => {
    if (isQuitting) return   // 真正退出时放行，让窗口正常销毁
    e.preventDefault()
    mainWindow?.hide()
  })
}

function createTray() {
  // 用文字图标作为占位，正式版替换为 PNG
  const icon = nativeImage.createEmpty()
  tray = new Tray(icon)

  const updateTrayMenu = (connected: boolean) => {
    const menu = Menu.buildFromTemplate([
      {
        label: connected ? '● 已连接' : '○ 未连接',
        enabled: false,
      },
      { type: 'separator' },
      {
        label: '打开 Flowly',
        click: () => {
          mainWindow?.show()
          mainWindow?.focus()
        },
      },
      {
        label: connected ? '断开连接' : '连接',
        click: async () => {
          if (connected) {
            await singBoxManager.stop()
            await proxyManager.clear()
          } else {
            mainWindow?.show()
          }
          updateTrayMenu(!connected)
        },
      },
      { type: 'separator' },
      {
        label: '退出',
        click: () => quit(),
      },
    ])
    tray!.setContextMenu(menu)
    tray!.setTitle(connected ? '●' : '○')
    tray!.setToolTip(connected ? 'Flowly — 已连接' : 'Flowly — 未连接')
  }

  updateTrayMenu(false)

  singBoxManager.on('status', (status: string) => {
    updateTrayMenu(status === 'running')
  })

  tray.on('click', () => {
    mainWindow?.show()
    mainWindow?.focus()
  })
}

app.whenReady().then(() => {
  registerIpcHandlers()
  createWindow()
  createTray()
})

// before-quit 不能用 async，quit() 已经处理了清理逻辑
app.on('before-quit', () => {
  isQuitting = true
})

app.on('window-all-closed', () => {
  // macOS: 不退出，保持后台运行
})

app.on('activate', () => {
  mainWindow?.show()
})
