import https from 'https'
import http from 'http'
import { parse as parseYaml } from 'yaml'

export interface ProxyNode {
  id: string
  name: string
  type: 'shadowsocks' | 'vmess' | 'vless' | 'trojan' | 'hysteria2' | 'unknown'
  server: string
  port: number
  // 各协议字段
  method?: string       // shadowsocks
  password?: string     // shadowsocks / trojan
  uuid?: string         // vmess / vless
  alterId?: number      // vmess
  network?: string      // vmess / vless transport
  tls?: boolean
  sni?: string
  flow?: string         // vless xtls-rprx-vision
  reality?: {           // vless/vmess Reality
    publicKey: string
    shortId: string
  }
  fingerprint?: string  // client-fingerprint
  raw: Record<string, unknown>  // 原始数据
}

export interface Subscription {
  id: string
  name: string
  url: string
  nodes: ProxyNode[]
  lastUpdated: number
  error?: string
}

// ─── 解析入口 ───────────────────────────────────────────────────────────────

export function parseSubscription(content: string): ProxyNode[] {
  const trimmed = content.trim()

  // 1. 尝试 Clash YAML
  if (trimmed.startsWith('proxies:') || trimmed.includes('\nproxies:')) {
    return parseClashYaml(trimmed)
  }

  // 2. 尝试 sing-box JSON
  if (trimmed.startsWith('{')) {
    return parseSingBoxJson(trimmed)
  }

  // 3. 尝试 Base64 编码的 URI 列表
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf-8')
    return parseUriList(decoded)
  } catch {
    // ignore
  }

  // 4. 直接尝试 URI 列表
  return parseUriList(trimmed)
}

// ─── Clash YAML ─────────────────────────────────────────────────────────────

function parseClashYaml(content: string): ProxyNode[] {
  const doc = parseYaml(content) as Record<string, unknown>
  const proxies = (doc['proxies'] as Record<string, unknown>[]) || []
  return proxies.map((p, i) => clashProxyToNode(p, i)).filter(Boolean) as ProxyNode[]
}

function clashProxyToNode(p: Record<string, unknown>, index: number): ProxyNode | null {
  const type = (p['type'] as string)?.toLowerCase()
  const base = {
    id: `clash-${index}-${Date.now()}`,
    name: (p['name'] as string) || `Node ${index}`,
    server: p['server'] as string,
    port: Number(p['port']),
    raw: p,
  }

  switch (type) {
    case 'ss':
      return { ...base, type: 'shadowsocks', method: p['cipher'] as string, password: p['password'] as string }
    case 'vmess':
      return { ...base, type: 'vmess', uuid: p['uuid'] as string, alterId: Number(p['alterId'] || 0), network: p['network'] as string, tls: Boolean(p['tls']) }
    case 'vless': {
      const realityOpts = p['reality-opts'] as Record<string, string> | undefined
      return {
        ...base,
        type: 'vless',
        uuid: p['uuid'] as string,
        network: p['network'] as string,
        tls: Boolean(p['tls']),
        sni: (p['servername'] as string) || (p['sni'] as string),
        flow: p['flow'] as string | undefined,
        fingerprint: p['client-fingerprint'] as string | undefined,
        reality: realityOpts
          ? { publicKey: realityOpts['public-key'], shortId: realityOpts['short-id'] }
          : undefined,
      }
    }
    case 'trojan':
      return { ...base, type: 'trojan', password: p['password'] as string, sni: p['sni'] as string, tls: true }
    default:
      return { ...base, type: 'unknown' }
  }
}

// ─── sing-box JSON ───────────────────────────────────────────────────────────

function parseSingBoxJson(content: string): ProxyNode[] {
  const doc = JSON.parse(content) as Record<string, unknown>
  const outbounds = (doc['outbounds'] as Record<string, unknown>[]) || []
  return outbounds
    .filter((o) => !['direct', 'block', 'dns'].includes((o['type'] as string)?.toLowerCase()))
    .map((o, i) => singBoxOutboundToNode(o, i))
    .filter(Boolean) as ProxyNode[]
}

function singBoxOutboundToNode(o: Record<string, unknown>, index: number): ProxyNode | null {
  const type = (o['type'] as string)?.toLowerCase()
  const base = {
    id: `sb-${index}-${Date.now()}`,
    name: (o['tag'] as string) || `Node ${index}`,
    server: o['server'] as string,
    port: Number(o['server_port']),
    raw: o,
  }

  switch (type) {
    case 'shadowsocks':
      return { ...base, type: 'shadowsocks', method: o['method'] as string, password: o['password'] as string }
    case 'vmess':
      return { ...base, type: 'vmess', uuid: o['uuid'] as string }
    case 'vless':
      return { ...base, type: 'vless', uuid: o['uuid'] as string }
    case 'trojan':
      return { ...base, type: 'trojan', password: o['password'] as string, tls: true }
    case 'hysteria2':
      return { ...base, type: 'hysteria2', password: o['password'] as string }
    default:
      return { ...base, type: 'unknown' }
  }
}

// ─── URI 列表 ────────────────────────────────────────────────────────────────

function parseUriList(content: string): ProxyNode[] {
  const lines = content.split('\n').map((l) => l.trim()).filter(Boolean)
  return lines.map((line, i) => parseUri(line, i)).filter(Boolean) as ProxyNode[]
}

function parseUri(uri: string, index: number): ProxyNode | null {
  try {
    if (uri.startsWith('ss://')) return parseSsUri(uri, index)
    if (uri.startsWith('vmess://')) return parseVmessUri(uri, index)
    if (uri.startsWith('vless://')) return parseVlessUri(uri, index)
    if (uri.startsWith('trojan://')) return parseTrojanUri(uri, index)
  } catch {
    // ignore malformed
  }
  return null
}

function parseSsUri(uri: string, index: number): ProxyNode {
  // ss://BASE64@host:port#name 或 ss://method:pass@host:port#name
  const withoutScheme = uri.slice(5)
  const hashIndex = withoutScheme.indexOf('#')
  const name = hashIndex >= 0 ? decodeURIComponent(withoutScheme.slice(hashIndex + 1)) : `SS ${index}`
  const main = hashIndex >= 0 ? withoutScheme.slice(0, hashIndex) : withoutScheme

  let method = '', password = '', server = '', port = 0

  if (main.includes('@')) {
    const atIndex = main.lastIndexOf('@')
    const userinfo = main.slice(0, atIndex)
    const hostpart = main.slice(atIndex + 1)
    const [s, p] = hostpart.split(':')
    server = s; port = Number(p)
    const decoded = tryBase64(userinfo) || userinfo
    const colonIdx = decoded.indexOf(':')
    method = decoded.slice(0, colonIdx)
    password = decoded.slice(colonIdx + 1)
  } else {
    const decoded = tryBase64(main) || main
    const atIdx = decoded.lastIndexOf('@')
    const userinfo = decoded.slice(0, atIdx)
    const hostpart = decoded.slice(atIdx + 1)
    const [s, p] = hostpart.split(':')
    server = s; port = Number(p)
    const colonIdx = userinfo.indexOf(':')
    method = userinfo.slice(0, colonIdx)
    password = userinfo.slice(colonIdx + 1)
  }

  return { id: `ss-${index}-${Date.now()}`, name, type: 'shadowsocks', server, port, method, password, raw: { uri } }
}

function parseVmessUri(uri: string, index: number): ProxyNode {
  const decoded = JSON.parse(Buffer.from(uri.slice(8), 'base64').toString('utf-8'))
  return {
    id: `vmess-${index}-${Date.now()}`,
    name: decoded.ps || decoded.add,
    type: 'vmess',
    server: decoded.add,
    port: Number(decoded.port),
    uuid: decoded.id,
    alterId: Number(decoded.aid || 0),
    network: decoded.net,
    tls: decoded.tls === 'tls',
    sni: decoded.sni || decoded.host,
    raw: decoded,
  }
}

function parseVlessUri(uri: string, index: number): ProxyNode {
  const url = new URL(uri)
  const name = decodeURIComponent(url.hash.slice(1)) || `VLESS ${index}`
  return {
    id: `vless-${index}-${Date.now()}`,
    name,
    type: 'vless',
    server: url.hostname,
    port: Number(url.port),
    uuid: url.username,
    network: url.searchParams.get('type') || undefined,
    tls: url.searchParams.get('security') === 'tls' || url.searchParams.get('security') === 'reality',
    sni: url.searchParams.get('sni') || undefined,
    raw: Object.fromEntries(url.searchParams),
  }
}

function parseTrojanUri(uri: string, index: number): ProxyNode {
  const url = new URL(uri)
  const name = decodeURIComponent(url.hash.slice(1)) || `Trojan ${index}`
  return {
    id: `trojan-${index}-${Date.now()}`,
    name,
    type: 'trojan',
    server: url.hostname,
    port: Number(url.port),
    password: url.username,
    sni: url.searchParams.get('sni') || undefined,
    tls: true,
    raw: Object.fromEntries(url.searchParams),
  }
}

function tryBase64(s: string): string | null {
  try {
    return Buffer.from(s, 'base64').toString('utf-8')
  } catch {
    return null
  }
}

// ─── HTTP 拉取 ───────────────────────────────────────────────────────────────

export function fetchSubscription(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http
    const req = lib.get(
      url,
      {
        headers: {
          'User-Agent': 'ClashVerge/1.7.0',
        },
        timeout: 15000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetchSubscription(res.headers.location).then(resolve).catch(reject)
          return
        }
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
        res.on('error', reject)
      }
    )
    req.on('error', reject)
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')) })
  })
}
