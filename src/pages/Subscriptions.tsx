import { useState } from 'react'
import type { Subscription } from '../types'

interface Props {
  subscriptions: Subscription[]
  onRefresh: () => void
}

export default function Subscriptions({ subscriptions, onRefresh }: Props) {
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refreshingId, setRefreshingId] = useState<string | null>(null)

  const handleAdd = async () => {
    if (!url.trim()) return
    setError('')
    setLoading(true)
    try {
      await window.flowly.addSubscription(url.trim(), name.trim())
      setUrl('')
      setName('')
      onRefresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async (id: string) => {
    setRefreshingId(id)
    try {
      await window.flowly.refreshSubscription(id)
      onRefresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRefreshingId(null)
    }
  }

  const handleDelete = async (id: string) => {
    await window.flowly.deleteSubscription(id)
    onRefresh()
  }

  return (
    <div className="page">
      <h1 className="page-title">订阅管理</h1>

      {/* 添加订阅表单 */}
      <div className="card add-sub-card">
        <h2 className="card-title">添加订阅</h2>
        <div className="form-row">
          <input
            className="form-input"
            placeholder="订阅链接 URL"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
        </div>
        <div className="form-row">
          <input
            className="form-input"
            placeholder="备注名称（可选）"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn-primary" onClick={handleAdd} disabled={loading || !url.trim()}>
            {loading ? '导入中…' : '导入'}
          </button>
        </div>
        {error && <div className="error-text">{error}</div>}
        <div className="form-hint">
          支持 Clash YAML · V2ray Base64 · sing-box JSON
        </div>
      </div>

      {/* 订阅列表 */}
      {subscriptions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">⊞</div>
          <div>暂无订阅，请输入订阅链接导入</div>
        </div>
      ) : (
        <div className="sub-list">
          {subscriptions.map((sub) => (
            <div key={sub.id} className="sub-item card">
              <div className="sub-info">
                <div className="sub-name">{sub.name}</div>
                <div className="sub-url">{sub.url}</div>
                <div className="sub-meta">
                  {sub.nodes.length} 个节点 · 更新于{' '}
                  {new Date(sub.lastUpdated).toLocaleString('zh-CN')}
                  {sub.error && <span className="error-text"> · {sub.error}</span>}
                </div>
              </div>
              <div className="sub-actions">
                <button
                  className="btn-ghost"
                  onClick={() => handleRefresh(sub.id)}
                  disabled={refreshingId === sub.id}
                >
                  {refreshingId === sub.id ? '更新中…' : '↻ 更新'}
                </button>
                <button className="btn-danger" onClick={() => handleDelete(sub.id)}>
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
