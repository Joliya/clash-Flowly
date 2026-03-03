export interface ProxyNode {
  id: string
  name: string
  type: string
  server: string
  port: number
  tls?: boolean
  flow?: string
  reality?: { publicKey: string; shortId: string }
  fingerprint?: string
  raw: Record<string, unknown>
}

export interface Subscription {
  id: string
  name: string
  url: string
  nodes: ProxyNode[]
  lastUpdated: number
  error?: string
}

export interface AppSettings {
  selectedNodeId: string | null
  selectedSubId: string | null
  ruleMode: 'direct' | 'global' | 'rule'
  httpPort: number
  socksPort: number
  mixedPort: number
  autoConnect: boolean
  autoStart: boolean
}

export type SingBoxStatus = 'stopped' | 'starting' | 'running' | 'error'

declare global {
  interface Window {
    flowly: {
      getStatus: () => Promise<{ singbox: SingBoxStatus; settings: AppSettings }>
      connect: (nodeId: string) => Promise<{ ok: boolean }>
      disconnect: () => Promise<{ ok: boolean }>
      getSubscriptions: () => Promise<Subscription[]>
      addSubscription: (url: string, name: string) => Promise<Subscription>
      refreshSubscription: (id: string) => Promise<Subscription>
      deleteSubscription: (id: string) => Promise<{ ok: boolean }>
      getSettings: () => Promise<AppSettings>
      updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
      getLogs: () => Promise<string[]>
      testLatency: (nodeId: string) => Promise<number>
      onSingBoxStatus: (cb: (status: SingBoxStatus) => void) => () => void
      onSingBoxLog: (cb: (lines: string[]) => void) => () => void
    }
  }
}
