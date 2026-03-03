import { ChildProcess, spawn } from 'child_process'
import { EventEmitter } from 'events'
import path from 'path'
import fs from 'fs'
import { app } from 'electron'

export type SingBoxStatus = 'stopped' | 'starting' | 'running' | 'error'

export class SingBoxManager extends EventEmitter {
  private process: ChildProcess | null = null
  private status: SingBoxStatus = 'stopped'
  private logBuffer: string[] = []
  private readonly maxLogs = 500

  private getBinaryPath(): string {
    const arch = process.arch === 'arm64' ? 'arm64' : 'amd64'
    const binaryName = `sing-box-${arch}`

    if (app.isPackaged) {
      return path.join(process.resourcesPath, 'resources', 'bin', binaryName)
    }
    return path.join(app.getAppPath(), 'resources', 'bin', binaryName)
  }

  getConfigDir(): string {
    const dir = path.join(app.getPath('userData'), 'sing-box')
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    return dir
  }

  getConfigPath(): string {
    return path.join(this.getConfigDir(), 'config.json')
  }

  writeConfig(config: object): void {
    fs.writeFileSync(this.getConfigPath(), JSON.stringify(config, null, 2), 'utf-8')
  }

  async start(): Promise<void> {
    if (this.status === 'running' || this.status === 'starting') {
      throw new Error('sing-box is already running')
    }

    const binaryPath = this.getBinaryPath()
    if (!fs.existsSync(binaryPath)) {
      throw new Error(`sing-box binary not found at: ${binaryPath}`)
    }

    // 确保有可执行权限
    fs.chmodSync(binaryPath, 0o755)

    if (!fs.existsSync(this.getConfigPath())) {
      throw new Error('No config file found. Please select a node first.')
    }

    this.setStatus('starting')
    this.logBuffer = []

    this.process = spawn(binaryPath, ['run', '-c', this.getConfigPath()], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    this.process.stdout?.on('data', (data: Buffer) => {
      this.appendLog(data.toString())
    })

    this.process.stderr?.on('data', (data: Buffer) => {
      const text = data.toString()
      this.appendLog(text)
      // sing-box 启动成功时 stderr 会输出 "sing-box started"
      if (text.includes('sing-box started') || text.includes('started')) {
        this.setStatus('running')
      }
    })

    this.process.on('error', (err) => {
      this.appendLog(`[ERROR] ${err.message}`)
      this.setStatus('error')
      this.process = null
    })

    this.process.on('exit', (code, signal) => {
      this.appendLog(`[EXIT] code=${code} signal=${signal}`)
      if (this.status !== 'stopped') {
        this.setStatus('stopped')
      }
      this.process = null
    })

    // 给进程 2 秒启动时间，若未报错则认为 running
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.status === 'starting') {
          this.setStatus('running')
        }
        resolve()
      }, 2000)

      this.once('status', (s: SingBoxStatus) => {
        if (s === 'error') {
          clearTimeout(timer)
          reject(new Error('sing-box failed to start'))
        }
      })
    })
  }

  async stop(): Promise<void> {
    if (!this.process) return

    return new Promise((resolve) => {
      this.process!.once('exit', () => resolve())
      this.process!.kill('SIGTERM')
      // 强制 kill 超时保障
      setTimeout(() => {
        this.process?.kill('SIGKILL')
        resolve()
      }, 3000)
    })
  }

  getStatus(): SingBoxStatus {
    return this.status
  }

  getLogs(): string[] {
    return [...this.logBuffer]
  }

  private setStatus(s: SingBoxStatus) {
    this.status = s
    this.emit('status', s)
  }

  private appendLog(text: string) {
    const lines = text.split('\n').filter(Boolean)
    this.logBuffer.push(...lines)
    if (this.logBuffer.length > this.maxLogs) {
      this.logBuffer = this.logBuffer.slice(-this.maxLogs)
    }
    this.emit('log', lines)
  }
}
