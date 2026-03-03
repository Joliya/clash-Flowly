import { useState, useEffect, useCallback } from 'react'
import Dashboard from './pages/Dashboard'
import Nodes from './pages/Nodes'
import Subscriptions from './pages/Subscriptions'
import Settings from './pages/Settings'
import Logs from './pages/Logs'
import type { SingBoxStatus, AppSettings, Subscription } from './types'

type Page = 'dashboard' | 'nodes' | 'subscriptions' | 'settings' | 'logs'

export default function App() {
  const [page, setPage] = useState<Page>('dashboard')
  const [status, setStatus] = useState<SingBoxStatus>('stopped')
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])

  const refreshAll = useCallback(async () => {
    const [st, subs] = await Promise.all([
      window.flowly.getStatus(),
      window.flowly.getSubscriptions(),
    ])
    setStatus(st.singbox)
    setSettings(st.settings)
    setSubscriptions(subs)
  }, [])

  useEffect(() => {
    refreshAll()
    const unsub = window.flowly.onSingBoxStatus((s) => setStatus(s))
    return unsub
  }, [refreshAll])

  const navItems: { id: Page; label: string; icon: string }[] = [
    { id: 'dashboard', label: '概览', icon: '⬡' },
    { id: 'nodes', label: '节点', icon: '◈' },
    { id: 'subscriptions', label: '订阅', icon: '⊞' },
    { id: 'settings', label: '设置', icon: '⚙' },
    { id: 'logs', label: '日志', icon: '≡' },
  ]

  return (
    <div className="app">
      {/* 标题栏拖拽区 */}
      <div className="titlebar" />

      <div className="layout">
        {/* 侧边栏 */}
        <nav className="sidebar">
          <div className="sidebar-brand">
            <span className="brand-icon">◈</span>
            <span className="brand-name">Flowly</span>
          </div>

          <div className="status-badge" data-status={status}>
            <span className="status-dot" />
            <span className="status-label">
              {status === 'running' ? '已连接' : status === 'starting' ? '连接中…' : status === 'error' ? '错误' : '未连接'}
            </span>
          </div>

          <ul className="nav-list">
            {navItems.map((item) => (
              <li key={item.id}>
                <button
                  className={`nav-item ${page === item.id ? 'active' : ''}`}
                  onClick={() => setPage(item.id)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* 主内容区 */}
        <main className="content">
          {page === 'dashboard' && (
            <Dashboard status={status} settings={settings} subscriptions={subscriptions} onRefresh={refreshAll} />
          )}
          {page === 'nodes' && (
            <Nodes subscriptions={subscriptions} settings={settings} onRefresh={refreshAll} />
          )}
          {page === 'subscriptions' && (
            <Subscriptions subscriptions={subscriptions} onRefresh={refreshAll} />
          )}
          {page === 'settings' && settings && (
            <Settings settings={settings} onRefresh={refreshAll} />
          )}
          {page === 'logs' && <Logs />}
        </main>
      </div>
    </div>
  )
}
