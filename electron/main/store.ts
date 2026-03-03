import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import type { Subscription } from './subscription'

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

export interface StoreData {
  settings: AppSettings
  subscriptions: Subscription[]
}

const DEFAULT_SETTINGS: AppSettings = {
  selectedNodeId: null,
  selectedSubId: null,
  ruleMode: 'rule',
  httpPort: 7890,
  socksPort: 7891,
  mixedPort: 7892,
  autoConnect: false,
  autoStart: false,
}

function getStorePath(): string {
  return path.join(app.getPath('userData'), 'store.json')
}

function load(): StoreData {
  try {
    const raw = fs.readFileSync(getStorePath(), 'utf-8')
    const data = JSON.parse(raw) as Partial<StoreData>
    return {
      settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
      subscriptions: data.subscriptions || [],
    }
  } catch {
    return { settings: { ...DEFAULT_SETTINGS }, subscriptions: [] }
  }
}

function save(data: StoreData): void {
  fs.writeFileSync(getStorePath(), JSON.stringify(data, null, 2), 'utf-8')
}

// 简单的内存缓存
let cache: StoreData | null = null

function getCache(): StoreData {
  if (!cache) cache = load()
  return cache
}

export const store = {
  getSettings(): AppSettings {
    return getCache().settings
  },
  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const data = getCache()
    data.settings = { ...data.settings, ...patch }
    save(data)
    return data.settings
  },
  getSubscriptions(): Subscription[] {
    return getCache().subscriptions
  },
  upsertSubscription(sub: Subscription): void {
    const data = getCache()
    const idx = data.subscriptions.findIndex((s) => s.id === sub.id)
    if (idx >= 0) {
      data.subscriptions[idx] = sub
    } else {
      data.subscriptions.push(sub)
    }
    save(data)
  },
  deleteSubscription(id: string): void {
    const data = getCache()
    data.subscriptions = data.subscriptions.filter((s) => s.id !== id)
    save(data)
  },
}
