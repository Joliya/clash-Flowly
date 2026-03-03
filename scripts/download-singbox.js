#!/usr/bin/env node
/**
 * 下载 sing-box macOS 二进制文件
 * 用法: node scripts/download-singbox.js [version]
 * 默认下载最新版本
 */

const https = require('https')
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const zlib = require('zlib')

const VERSION = process.argv[2] || '1.9.3'
const BIN_DIR = path.join(__dirname, '..', 'resources', 'bin')

const targets = [
  { arch: 'arm64', file: `sing-box-${VERSION}-darwin-arm64.tar.gz` },
  { arch: 'amd64', file: `sing-box-${VERSION}-darwin-amd64.tar.gz` },
]

if (!fs.existsSync(BIN_DIR)) {
  fs.mkdirSync(BIN_DIR, { recursive: true })
}

async function download(url, dest) {
  return new Promise((resolve, reject) => {
    console.log(`Downloading: ${url}`)
    const file = fs.createWriteStream(dest)
    https.get(url, { headers: { 'User-Agent': 'Flowly-downloader' } }, (res) => {
      if (res.statusCode === 302 || res.statusCode === 301) {
        file.close()
        fs.unlinkSync(dest)
        return download(res.headers.location, dest).then(resolve).catch(reject)
      }
      res.pipe(file)
      file.on('finish', () => { file.close(); resolve() })
      file.on('error', reject)
    }).on('error', reject)
  })
}

async function main() {
  for (const { arch, file } of targets) {
    const url = `https://github.com/SagerNet/sing-box/releases/download/v${VERSION}/${file}`
    const tarPath = path.join(BIN_DIR, file)
    const outBin = path.join(BIN_DIR, `sing-box-${arch}`)

    if (fs.existsSync(outBin)) {
      console.log(`✓ sing-box-${arch} already exists, skipping`)
      continue
    }

    try {
      await download(url, tarPath)
      console.log(`Extracting ${file}...`)
      execSync(`tar -xzf "${tarPath}" -C "${BIN_DIR}" --strip-components=1 --include="*/sing-box"`)
      // 重命名
      const extracted = path.join(BIN_DIR, 'sing-box')
      if (fs.existsSync(extracted)) {
        fs.renameSync(extracted, outBin)
        fs.chmodSync(outBin, 0o755)
      }
      fs.unlinkSync(tarPath)
      console.log(`✓ sing-box-${arch} ready`)
    } catch (e) {
      console.error(`✗ Failed to download ${arch}: ${e.message}`)
      console.log(`  Manual download: ${url}`)
      console.log(`  Extract and rename to: ${outBin}`)
    }
  }
  // geodata
  const GEODATA_DIR = path.join(__dirname, '..', 'resources', 'geodata')
  if (!fs.existsSync(GEODATA_DIR)) fs.mkdirSync(GEODATA_DIR, { recursive: true })

  for (const { name, url } of [
    { name: 'geoip.db', url: 'https://github.com/SagerNet/sing-geoip/releases/latest/download/geoip.db' },
    { name: 'geosite.db', url: 'https://github.com/SagerNet/sing-geosite/releases/latest/download/geosite.db' },
  ]) {
    const dest = path.join(GEODATA_DIR, name)
    if (fs.existsSync(dest)) {
      console.log(`✓ ${name} already exists, skipping`)
      continue
    }
    try {
      await download(url, dest)
      console.log(`✓ ${name} ready`)
    } catch (e) {
      console.error(`✗ Failed to download ${name}: ${e.message}`)
    }
  }

  console.log('\nDone!')
}

main().catch(console.error)
