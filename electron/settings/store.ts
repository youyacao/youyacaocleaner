import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'

export interface AppSettings {
  deepseekApiKeyEnc?: string
  deepseekApiKeyIv?: string
  deepseekApiKeyTag?: string
  updatedAt?: string
}

export interface DeepseekKeyInfo {
  configured: boolean
  masked: string
}

function settingsPath() {
  return path.join(app.getPath('userData'), 'user-settings.json')
}

function deriveKey(): Buffer {
  const material = `youyacao-cleaner-v1:${os.hostname()}:${os.userInfo().username}:deepseek`
  return crypto.createHash('sha256').update(material).digest()
}

function encryptSecret(plain: string): { enc: string; iv: string; tag: string } {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    enc: enc.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  }
}

function decryptSecret(enc: string, iv: string, tag: string): string {
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(), Buffer.from(iv, 'base64'))
  decipher.setAuthTag(Buffer.from(tag, 'base64'))
  const plain = Buffer.concat([decipher.update(Buffer.from(enc, 'base64')), decipher.final()])
  return plain.toString('utf8')
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim()
  if (!trimmed) return ''
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}${'•'.repeat(Math.max(4, trimmed.length - 2))}`
  return `${trimmed.slice(0, 4)}${'•'.repeat(18)}${trimmed.slice(-4)}`
}

async function readSettings(): Promise<AppSettings> {
  try {
    const raw = await fs.readFile(settingsPath(), 'utf8')
    return JSON.parse(raw) as AppSettings
  } catch {
    return {}
  }
}

async function writeSettings(next: AppSettings): Promise<void> {
  const dir = path.dirname(settingsPath())
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(settingsPath(), JSON.stringify(next, null, 2), 'utf8')
}

export async function getDeepseekKeyInfo(): Promise<DeepseekKeyInfo> {
  const settings = await readSettings()
  if (!settings.deepseekApiKeyEnc || !settings.deepseekApiKeyIv || !settings.deepseekApiKeyTag) {
    return { configured: false, masked: '' }
  }
  try {
    const plain = decryptSecret(settings.deepseekApiKeyEnc, settings.deepseekApiKeyIv, settings.deepseekApiKeyTag)
    return { configured: Boolean(plain), masked: maskApiKey(plain) }
  } catch {
    return { configured: false, masked: '' }
  }
}

export async function getDeepseekApiKey(): Promise<string | null> {
  const settings = await readSettings()
  if (!settings.deepseekApiKeyEnc || !settings.deepseekApiKeyIv || !settings.deepseekApiKeyTag) return null
  try {
    const plain = decryptSecret(settings.deepseekApiKeyEnc, settings.deepseekApiKeyIv, settings.deepseekApiKeyTag)
    return plain.trim() || null
  } catch {
    return null
  }
}

export async function saveDeepseekApiKey(apiKey: string): Promise<DeepseekKeyInfo> {
  const trimmed = apiKey.trim()
  if (!trimmed) throw new Error('API Key 不能为空')
  const { enc, iv, tag } = encryptSecret(trimmed)
  const current = await readSettings()
  await writeSettings({
    ...current,
    deepseekApiKeyEnc: enc,
    deepseekApiKeyIv: iv,
    deepseekApiKeyTag: tag,
    updatedAt: new Date().toISOString(),
  })
  return { configured: true, masked: maskApiKey(trimmed) }
}

export async function clearDeepseekApiKey(): Promise<DeepseekKeyInfo> {
  const current = await readSettings()
  delete current.deepseekApiKeyEnc
  delete current.deepseekApiKeyIv
  delete current.deepseekApiKeyTag
  current.updatedAt = new Date().toISOString()
  await writeSettings(current)
  return { configured: false, masked: '' }
}
