import { contextBridge, ipcRenderer } from 'electron'

const api = {
  // 状态
  getStatus: () => ipcRenderer.invoke('get-status'),

  // 连接控制
  connect: (nodeId: string) => ipcRenderer.invoke('connect', nodeId),
  disconnect: () => ipcRenderer.invoke('disconnect'),

  // 订阅
  getSubscriptions: () => ipcRenderer.invoke('get-subscriptions'),
  addSubscription: (url: string, name: string) => ipcRenderer.invoke('add-subscription', url, name),
  refreshSubscription: (id: string) => ipcRenderer.invoke('refresh-subscription', id),
  deleteSubscription: (id: string) => ipcRenderer.invoke('delete-subscription', id),

  // 设置
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (patch: Record<string, unknown>) => ipcRenderer.invoke('update-settings', patch),

  // 日志
  getLogs: () => ipcRenderer.invoke('get-logs'),

  // 测速
  testLatency: (nodeId: string) => ipcRenderer.invoke('test-latency', nodeId),

  // 事件监听
  onSingBoxStatus: (cb: (status: string) => void) => {
    ipcRenderer.on('singbox-status', (_e, status) => cb(status))
    return () => ipcRenderer.removeAllListeners('singbox-status')
  },
  onSingBoxLog: (cb: (lines: string[]) => void) => {
    ipcRenderer.on('singbox-log', (_e, lines) => cb(lines))
    return () => ipcRenderer.removeAllListeners('singbox-log')
  },
}

contextBridge.exposeInMainWorld('flowly', api)

export type FlowlyAPI = typeof api
