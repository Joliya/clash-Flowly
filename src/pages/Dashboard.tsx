import { useState } from 'react'
import type { SingBoxStatus, AppSettings, Subscription } from '../types'

interface Props {
  status: SingBoxStatus
  settings: AppSettings | null
  subscriptions: Subscription[]
  onRefresh: () => void
}

export default function Dashboard({ status, settings, subscriptions, onRefresh }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const selectedNode = settings?.selectedNodeId
    ? subscriptions.flatMap((s) => s.nodes).find((n) => n.id === settings.selectedNodeId)
    : null

  const handleToggle = async () => {
    setError('')
    setLoading(true)
    try {
      if (status === 'running' || status === 'starting') {
        await window.flowly.disconnect()
      } else {
        if (!selectedNode) {
          setError('请先在节点页面选择一个节点')
          return
        }
        await window.flowly.connect(selectedNode.id)
      }
      onRefresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const isConnected = status === 'running'
  const isTransitioning = status === 'starting' || loading

  return (
    <div className="page dashboard">
      <h1 className="page-title">概览</h1>

      {/* 主开关卡片 */}
      <div className={`connection-card ${isConnected ? 'connected' : ''}`}>
        <div className="connection-visual">
          <button
            className={`toggle-btn ${isConnected ? 'on' : 'off'} ${isTransitioning ? 'transitioning' : ''}`}
            onClick={handleToggle}
            disabled={isTransitioning}
          >
            <span className="toggle-icon">{isTransitioning ? '…' : isConnected ? '■' : '▶'}</span>
          </button>
        </div>

        <div className="connection-info">
          <div className="connection-status">
            {isConnected ? '已连接' : isTransitioning ? '连接中…' : '未连接'}
          </div>
          {selectedNode ? (
            <div className="connection-node">
              <span className="node-type-badge">{selectedNode.type.toUpperCase()}</span>
              {selectedNode.name}
            </div>
          ) : (
            <div className="connection-hint">未选择节点</div>
          )}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {/* 信息卡片 */}
      <div className="info-grid">
        <div className="info-card">
          <div className="info-label">代理端口</div>
          <div className="info-value">
            HTTP {settings?.httpPort ?? '--'} · SOCKS {settings?.socksPort ?? '--'}
          </div>
        </div>
        <div className="info-card">
          <div className="info-label">规则模式</div>
          <div className="info-value">
            {settings?.ruleMode === 'rule' ? '规则模式' : settings?.ruleMode === 'global' ? '全局代理' : '直连模式'}
          </div>
        </div>
        <div className="info-card">
          <div className="info-label">订阅数量</div>
          <div className="info-value">{subscriptions.length} 个订阅 · {subscriptions.reduce((s, sub) => s + sub.nodes.length, 0)} 个节点</div>
        </div>
      </div>
    </div>
  )
}
