import { useState } from 'react'
import type { AppSettings, Subscription, ProxyNode } from '../types'

interface Props {
  subscriptions: Subscription[]
  settings: AppSettings | null
  onRefresh: () => void
}

export default function Nodes({ subscriptions, settings, onRefresh }: Props) {
  const [latencies, setLatencies] = useState<Record<string, number>>({})
  const [testingId, setTestingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const allNodes: (ProxyNode & { subName: string })[] = subscriptions.flatMap((sub) =>
    sub.nodes.map((n) => ({ ...n, subName: sub.name }))
  )

  const filtered = search
    ? allNodes.filter(
        (n) =>
          n.name.toLowerCase().includes(search.toLowerCase()) ||
          n.server.toLowerCase().includes(search.toLowerCase())
      )
    : allNodes

  const handleSelect = async (nodeId: string) => {
    await window.flowly.updateSettings({ selectedNodeId: nodeId })
    onRefresh()
  }

  const handleTestLatency = async (nodeId: string) => {
    setTestingId(nodeId)
    const ms = await window.flowly.testLatency(nodeId)
    setLatencies((prev) => ({ ...prev, [nodeId]: ms }))
    setTestingId(null)
  }

  const latencyColor = (ms: number) => {
    if (ms < 0) return 'latency-timeout'
    if (ms < 150) return 'latency-fast'
    if (ms < 400) return 'latency-medium'
    return 'latency-slow'
  }

  return (
    <div className="page">
      <h1 className="page-title">节点列表</h1>

      <div className="toolbar">
        <input
          className="search-input"
          placeholder="搜索节点名称、服务器…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="node-count">{filtered.length} 个节点</span>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">◈</div>
          <div>暂无节点，请先添加订阅</div>
        </div>
      ) : (
        <div className="node-list">
          {filtered.map((node) => {
            const isSelected = settings?.selectedNodeId === node.id
            const latency = latencies[node.id]
            const isTesting = testingId === node.id

            return (
              <div
                key={node.id}
                className={`node-item ${isSelected ? 'selected' : ''}`}
                onClick={() => handleSelect(node.id)}
              >
                <div className="node-main">
                  <div className="node-header">
                    <span className="node-type-badge">{node.type.toUpperCase()}</span>
                    <span className="node-name">{node.name}</span>
                    {isSelected && <span className="selected-badge">✓ 已选</span>}
                  </div>
                  <div className="node-meta">
                    {node.server}:{node.port}
                    {node.tls && <span className="tls-badge">TLS</span>}
                    <span className="sub-name">{node.subName}</span>
                  </div>
                </div>

                <button
                  className="latency-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleTestLatency(node.id)
                  }}
                  disabled={isTesting}
                >
                  {isTesting ? (
                    '…'
                  ) : latency !== undefined ? (
                    <span className={latencyColor(latency)}>
                      {latency < 0 ? '超时' : `${latency}ms`}
                    </span>
                  ) : (
                    '测速'
                  )}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
