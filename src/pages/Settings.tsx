import { useState } from 'react'
import type { AppSettings } from '../types'

interface Props {
  settings: AppSettings
  onRefresh: () => void
}

export default function Settings({ settings, onRefresh }: Props) {
  const [form, setForm] = useState({ ...settings })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    await window.flowly.updateSettings(form as unknown as Record<string, unknown>)
    onRefresh()
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="page">
      <h1 className="page-title">设置</h1>

      <div className="card settings-card">
        <section className="settings-section">
          <h2 className="section-title">代理设置</h2>
          <div className="setting-row">
            <label className="setting-label">规则模式</label>
            <select
              className="form-select"
              value={form.ruleMode}
              onChange={(e) => setForm({ ...form, ruleMode: e.target.value as AppSettings['ruleMode'] })}
            >
              <option value="rule">规则模式（国内直连）</option>
              <option value="global">全局代理</option>
              <option value="direct">全部直连</option>
            </select>
          </div>
          <div className="setting-row">
            <label className="setting-label">HTTP 端口</label>
            <input
              type="number"
              className="form-input port-input"
              value={form.httpPort}
              onChange={(e) => setForm({ ...form, httpPort: Number(e.target.value) })}
            />
          </div>
          <div className="setting-row">
            <label className="setting-label">SOCKS5 端口</label>
            <input
              type="number"
              className="form-input port-input"
              value={form.socksPort}
              onChange={(e) => setForm({ ...form, socksPort: Number(e.target.value) })}
            />
          </div>
          <div className="setting-row">
            <label className="setting-label">混合端口</label>
            <input
              type="number"
              className="form-input port-input"
              value={form.mixedPort}
              onChange={(e) => setForm({ ...form, mixedPort: Number(e.target.value) })}
            />
          </div>
        </section>

        <section className="settings-section">
          <h2 className="section-title">启动设置</h2>
          <div className="setting-row">
            <label className="setting-label">开机自启</label>
            <input
              type="checkbox"
              className="form-checkbox"
              checked={form.autoStart}
              onChange={(e) => setForm({ ...form, autoStart: e.target.checked })}
            />
          </div>
          <div className="setting-row">
            <label className="setting-label">启动时自动连接</label>
            <input
              type="checkbox"
              className="form-checkbox"
              checked={form.autoConnect}
              onChange={(e) => setForm({ ...form, autoConnect: e.target.checked })}
            />
          </div>
        </section>

        <div className="settings-footer">
          <button className="btn-primary" onClick={handleSave} disabled={saving}>
            {saved ? '✓ 已保存' : saving ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  )
}
