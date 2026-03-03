import { ipcMain, BrowserWindow, app } from 'electron'
import { singBoxManager, proxyManager, quit } from './index'
import { store } from './store'
import { fetchSubscription, parseSubscription, type ProxyNode } from './subscription'
import { buildSingBoxConfig, DEFAULT_PORTS } from './config-builder'
import net from 'net'

function sendToRenderer(channel: string, ...args: unknown[]) {
  const windows = BrowserWindow.getAllWindows()
  windows.forEach((w) => w.webContents.send(channel, ...args))
}

export function registerIpcHandlers() {
  // ── 状态 ──────────────────────────────────────────────────────────────────
  ipcMain.handle('get-status', () => ({
    singbox: singBoxManager.getStatus(),
    settings: store.getSettings(),
  }))

  // ── 连接控制 ──────────────────────────────────────────────────────────────
  ipcMain.handle('connect', async (_e, nodeId: string) => {
    const subs = store.getSubscriptions()
    let node: ProxyNode | undefined
    for (const sub of subs) {
      node = sub.nodes.find((n) => n.id === nodeId)
      if (node) break
    }
    if (!node) throw new Error(`Node not found: ${nodeId}`)

    const settings = store.getSettings()
    const config = buildSingBoxConfig(node, {
      mode: settings.ruleMode,
      ...DEFAULT_PORTS,
      httpPort: settings.httpPort,
      socksPort: settings.socksPort,
      mixedPort: settings.mixedPort,
      dnsPort: 53,
    })

    singBoxManager.writeConfig(config)

    await singBoxManager.start()

    await proxyManager.set({
      httpPort: settings.httpPort,
      socksPort: settings.socksPort,
    })

    store.updateSettings({ selectedNodeId: nodeId })
    return { ok: true }
  })

  ipcMain.handle('disconnect', async () => {
    await singBoxManager.stop()
    await proxyManager.clear()
    return { ok: true }
  })

  // ── 订阅管理 ──────────────────────────────────────────────────────────────
  ipcMain.handle('get-subscriptions', () => store.getSubscriptions())

  ipcMain.handle('add-subscription', async (_e, url: string, name: string) => {
    const content = await fetchSubscription(url)
    const nodes = parseSubscription(content)
    if (nodes.length === 0) throw new Error('No valid nodes found in subscription')

    const sub = {
      id: `sub-${Date.now()}`,
      name: name || url,
      url,
      nodes,
      lastUpdated: Date.now(),
    }
    store.upsertSubscription(sub)
    return sub
  })

  ipcMain.handle('refresh-subscription', async (_e, id: string) => {
    const subs = store.getSubscriptions()
    const sub = subs.find((s) => s.id === id)
    if (!sub) throw new Error('Subscription not found')

    const content = await fetchSubscription(sub.url)
    const nodes = parseSubscription(content)
    const updated = { ...sub, nodes, lastUpdated: Date.now(), error: undefined }
    store.upsertSubscription(updated)
    return updated
  })

  ipcMain.handle('delete-subscription', (_e, id: string) => {
    store.deleteSubscription(id)
    return { ok: true }
  })

  // ── 设置 ──────────────────────────────────────────────────────────────────
  ipcMain.handle('get-settings', () => store.getSettings())

  ipcMain.handle('update-settings', (_e, patch: Record<string, unknown>) => {
    return store.updateSettings(patch as Parameters<typeof store.updateSettings>[0])
  })

  // ── 退出 ──────────────────────────────────────────────────────────────────
  ipcMain.handle('quit', () => quit())

  // ── 日志 ──────────────────────────────────────────────────────────────────
  ipcMain.handle('get-logs', () => singBoxManager.getLogs())

  // ── 延迟测速 ──────────────────────────────────────────────────────────────
  ipcMain.handle('test-latency', async (_e, nodeId: string) => {
    const subs = store.getSubscriptions()
    let node: ProxyNode | undefined
    for (const sub of subs) {
      node = sub.nodes.find((n) => n.id === nodeId)
      if (node) break
    }
    if (!node) return -1

    return new Promise<number>((resolve) => {
      const start = Date.now()
      const socket = net.createConnection({ host: node!.server, port: node!.port })
      socket.setTimeout(3000)
      socket.on('connect', () => {
        const latency = Date.now() - start
        socket.destroy()
        resolve(latency)
      })
      socket.on('error', () => resolve(-1))
      socket.on('timeout', () => { socket.destroy(); resolve(-1) })
    })
  })

  // ── sing-box 事件转发给 renderer ──────────────────────────────────────────
  singBoxManager.on('status', (status: string) => {
    sendToRenderer('singbox-status', status)
  })
  singBoxManager.on('log', (lines: string[]) => {
    sendToRenderer('singbox-log', lines)
  })
}
