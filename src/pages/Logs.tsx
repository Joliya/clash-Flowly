import { useState, useEffect, useRef } from 'react'

export default function Logs() {
  const [logs, setLogs] = useState<string[]>([])
  const [autoScroll, setAutoScroll] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.flowly.getLogs().then(setLogs)
    const unsub = window.flowly.onSingBoxLog((lines) => {
      setLogs((prev) => [...prev, ...lines].slice(-500))
    })
    return unsub
  }, [])

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [logs, autoScroll])

  return (
    <div className="page">
      <div className="logs-toolbar">
        <h1 className="page-title">运行日志</h1>
        <div className="logs-controls">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
            />
            自动滚动
          </label>
          <button className="btn-ghost" onClick={() => setLogs([])}>
            清空
          </button>
        </div>
      </div>

      <div className="log-container">
        {logs.length === 0 ? (
          <div className="log-empty">暂无日志</div>
        ) : (
          logs.map((line, i) => (
            <div
              key={i}
              className={`log-line ${line.includes('ERROR') || line.includes('error') ? 'log-error' : line.includes('WARN') ? 'log-warn' : ''}`}
            >
              {line}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
