import { exec } from 'child_process'
import { promisify } from 'util'

const execAsync = promisify(exec)

export interface ProxySettings {
  socksPort?: number
  httpPort?: number
}

export class ProxyManager {
  // 获取所有可用的 Network Service 名称（排除禁用的）
  private async getAllInterfaces(): Promise<string[]> {
    const { stdout } = await execAsync('networksetup -listallnetworkservices')
    return stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .filter((l) => !l.startsWith('*') && !l.includes('listallnetworkservices'))
  }

  async set(settings: ProxySettings): Promise<void> {
    const ifaces = await this.getAllInterfaces()
    const cmds: string[] = []

    for (const iface of ifaces) {
      const q = `"${iface}"`
      if (settings.httpPort) {
        cmds.push(
          `networksetup -setwebproxy ${q} 127.0.0.1 ${settings.httpPort}`,
          `networksetup -setsecurewebproxy ${q} 127.0.0.1 ${settings.httpPort}`,
          `networksetup -setwebproxystate ${q} on`,
          `networksetup -setsecurewebproxystate ${q} on`,
        )
      }
      if (settings.socksPort) {
        cmds.push(
          `networksetup -setsocksfirewallproxy ${q} 127.0.0.1 ${settings.socksPort}`,
          `networksetup -setsocksfirewallproxystate ${q} on`,
        )
      }
    }

    // 串行执行，避免 networksetup 并发写入冲突
    for (const cmd of cmds) {
      await execAsync(cmd).catch(() => { /* 忽略单个接口失败 */ })
    }
  }

  async clear(): Promise<void> {
    const ifaces = await this.getAllInterfaces()
    for (const iface of ifaces) {
      const q = `"${iface}"`
      await Promise.allSettled([
        execAsync(`networksetup -setwebproxystate ${q} off`),
        execAsync(`networksetup -setsecurewebproxystate ${q} off`),
        execAsync(`networksetup -setsocksfirewallproxystate ${q} off`),
      ])
    }
  }
}
