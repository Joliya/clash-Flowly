import { ProxyNode } from './subscription'
import { app } from 'electron'
import path from 'path'

export type RuleMode = 'direct' | 'global' | 'rule'

function getGeodataDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'resources', 'geodata')
  }
  return path.join(app.getAppPath(), 'resources', 'geodata')
}

/**
 * 将一个 ProxyNode 转换为 sing-box outbound 配置
 */
export function nodeToSingBoxOutbound(node: ProxyNode): Record<string, unknown> {
  const base = {
    tag: 'proxy',
    type: node.type,
    server: node.server,
    server_port: node.port,
  }

  switch (node.type) {
    case 'shadowsocks':
      return { ...base, method: node.method, password: node.password }

    case 'vmess':
      return {
        ...base,
        uuid: node.uuid,
        alter_id: node.alterId ?? 0,
        security: 'auto',
        ...(node.tls ? { tls: { enabled: true, server_name: node.sni } } : {}),
        ...(node.network === 'ws'
          ? { transport: { type: 'ws', path: (node.raw as Record<string, unknown>)['ws-path'] as string || '/' } }
          : {}),
      }

    case 'vless': {
      // 构造 TLS / Reality 块
      let tlsBlock: Record<string, unknown> | undefined
      if (node.reality) {
        tlsBlock = {
          enabled: true,
          server_name: node.sni,
          utls: { enabled: true, fingerprint: node.fingerprint || 'chrome' },
          reality: {
            enabled: true,
            public_key: node.reality.publicKey,
            short_id: node.reality.shortId,
          },
        }
      } else if (node.tls) {
        tlsBlock = {
          enabled: true,
          server_name: node.sni,
          insecure: Boolean((node.raw as Record<string, unknown>)['skip-cert-verify']),
        }
      }

      const isWs = node.network === 'ws'
      const raw = node.raw as Record<string, unknown>

      // WS transport：补上 Host header（CF 节点必须）
      let transport: Record<string, unknown> | undefined
      if (isWs) {
        const wsOpts = raw['ws-opts'] as Record<string, unknown> | undefined
        const wsPath = (wsOpts?.['path'] as string) || (raw['ws-path'] as string) || '/'
        const wsHost = (wsOpts?.['headers'] as Record<string, string>)?.['Host'] || node.sni || node.server
        transport = { type: 'ws', path: wsPath, headers: { Host: wsHost } }
      }

      return {
        ...base,
        uuid: node.uuid,
        // flow 只在非 WS（即 TCP/Reality）时有效
        flow: (!isWs && node.flow) ? node.flow : undefined,
        ...(tlsBlock ? { tls: tlsBlock } : {}),
        ...(transport ? { transport } : {}),
      }
    }

    case 'trojan':
      return {
        ...base,
        password: node.password,
        tls: { enabled: true, server_name: node.sni || node.server },
      }

    case 'hysteria2':
      return {
        ...base,
        password: node.password,
        tls: { enabled: true, server_name: node.sni || node.server },
      }

    default:
      throw new Error(`Unsupported node type: ${node.type}`)
  }
}

/**
 * 生成完整的 sing-box config.json
 */
export function buildSingBoxConfig(
  node: ProxyNode,
  options: {
    mode: RuleMode
    httpPort: number
    socksPort: number
    mixedPort: number
    dnsPort: number
  }
): Record<string, unknown> {
  const { mode, httpPort, socksPort, mixedPort, dnsPort } = options

  const outbound = nodeToSingBoxOutbound(node)

  // 入站
  const inbounds: unknown[] = [
    {
      type: 'http',
      tag: 'http-in',
      listen: '127.0.0.1',
      listen_port: httpPort,
    },
    {
      type: 'socks',
      tag: 'socks-in',
      listen: '127.0.0.1',
      listen_port: socksPort,
    },
    {
      type: 'mixed',
      tag: 'mixed-in',
      listen: '127.0.0.1',
      listen_port: mixedPort,
    },
  ]

  // 出站
  const outbounds: unknown[] = [
    outbound,
    { type: 'direct', tag: 'direct' },
    { type: 'block', tag: 'block' },
    { type: 'dns', tag: 'dns-out' },
  ]

  // 路由规则（route.final 兜底，rules 里不能出现无条件规则）
  const finalOutbound = mode === 'direct' ? 'direct' : 'proxy'

  const rules: unknown[] = [
    { protocol: 'dns', outbound: 'dns-out' },
  ]

  if (mode === 'rule') {
    // 规则模式：国内 IP/域名直连，其余走代理（由 final 兜底）
    rules.push({ ip_cidr: ['192.168.0.0/16', '10.0.0.0/8', '172.16.0.0/12', '127.0.0.0/8'], outbound: 'direct' })
    rules.push({ geoip: ['cn'], outbound: 'direct' })
    rules.push({ geosite: ['cn'], outbound: 'direct' })
  }
  // direct 模式 / global 模式：rules 仅保留 dns 规则，全部由 final 兜底

  return {
    log: {
      level: 'info',
      timestamp: true,
    },
    dns: {
      servers: [
        {
          tag: 'remote',
          address: 'tls://8.8.8.8',
          detour: 'proxy',
        },
        {
          tag: 'local',
          address: '114.114.114.114',
          detour: 'direct',
        },
      ],
      rules: [
        { geosite: ['cn'], server: 'local' },
      ],
      final: 'remote',
    },
    inbounds,
    outbounds,
    route: {
      geoip: { path: path.join(getGeodataDir(), 'geoip.db') },
      geosite: { path: path.join(getGeodataDir(), 'geosite.db') },
      rules,
      final: finalOutbound,
      auto_detect_interface: true,
    },
  }
}

export const DEFAULT_PORTS = {
  httpPort: 7890,
  socksPort: 7891,
  mixedPort: 7892,
  dnsPort: 53,
}
