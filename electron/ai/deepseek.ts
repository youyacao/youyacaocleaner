import { getDeepseekApiKey } from '../settings/store'

export interface AiAnalyzeTarget {
  path: string
  sizeBytes: number
  mtime?: string
  category?: string
  reason?: string
}

export interface AiAnalyzeResult {
  ok: boolean
  risk: 'safe' | 'caution' | 'danger' | 'unknown'
  summary: string
  advice: string
  raw?: string
  error?: string
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** i
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}

function parseRisk(text: string): AiAnalyzeResult['risk'] {
  const lower = text.toLowerCase()
  if (lower.includes('"risk": "safe"') || lower.includes('risk":"safe"') || text.includes('风险：低') || text.includes('可以删除')) {
    if (text.includes('不建议') || text.includes('危险')) return 'caution'
    return 'safe'
  }
  if (lower.includes('"risk": "danger"') || lower.includes('risk":"danger"') || text.includes('风险：高') || text.includes('不要删除')) {
    return 'danger'
  }
  if (lower.includes('"risk": "caution"') || lower.includes('risk":"caution"') || text.includes('风险：中')) {
    return 'caution'
  }
  if (text.includes('可删') && !text.includes('不可删')) return 'safe'
  return 'unknown'
}

export async function testDeepseekConnection(): Promise<{ ok: boolean; message: string }> {
  const apiKey = await getDeepseekApiKey()
  if (!apiKey) return { ok: false, message: '未配置 DeepSeek API Key' }

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0,
        max_tokens: 32,
        messages: [{ role: 'user', content: '只回复：OK' }],
      }),
    })
    if (!response.ok) {
      const body = await response.text()
      return { ok: false, message: `校验失败 ${response.status}：${body.slice(0, 160)}` }
    }
    return { ok: true, message: 'DeepSeek Key 校验通过，智能分析可用。' }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

export async function analyzeWithDeepseek(target: AiAnalyzeTarget): Promise<AiAnalyzeResult> {
  const apiKey = await getDeepseekApiKey()
  if (!apiKey) {
    return {
      ok: false,
      risk: 'unknown',
      summary: '未配置 DeepSeek API Key',
      advice: '请先到「智能设置」填写你自己的 DeepSeek Key（仅保存在本机，开源仓库不会提交）。',
      error: 'missing_api_key',
    }
  }

  const prompt = [
    '你是 Windows 磁盘清理安全顾问。请根据路径与元数据判断该文件/目录是否建议删除。',
    '只输出简洁中文，尽量按以下结构：',
    '风险：低/中/高',
    '结论：一句话',
    '建议：一句话（是否可删、删前注意什么）',
    '不要输出 API Key，不要编造不存在的系统路径作用。',
    '',
    `路径: ${target.path}`,
    `大小: ${formatBytes(target.sizeBytes)}`,
    `修改时间: ${target.mtime || '未知'}`,
    `类别: ${target.category || '未知'}`,
    `系统提示: ${target.reason || '无'}`,
  ].join('\n')

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content: '你帮助用户判断 Windows 清理项是否安全删除，回答简短专业，偏向保守。',
          },
          { role: 'user', content: prompt },
        ],
      }),
    })

    if (!response.ok) {
      const body = await response.text()
      return {
        ok: false,
        risk: 'unknown',
        summary: 'DeepSeek 请求失败',
        advice: '请检查网络或 API Key 是否有效。',
        error: `${response.status}: ${body.slice(0, 200)}`,
      }
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const raw = data.choices?.[0]?.message?.content?.trim() || ''
    if (!raw) {
      return {
        ok: false,
        risk: 'unknown',
        summary: '模型未返回内容',
        advice: '请稍后重试。',
        error: 'empty_response',
      }
    }

    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    const summary = lines.find((l) => l.startsWith('结论')) || lines[0] || '分析完成'
    const advice = lines.find((l) => l.startsWith('建议')) || lines.slice(1).join(' ') || '请结合路径自行确认后再删除。'

    return {
      ok: true,
      risk: parseRisk(raw),
      summary: summary.replace(/^结论[:：]\s*/, ''),
      advice: advice.replace(/^建议[:：]\s*/, ''),
      raw,
    }
  } catch (error) {
    return {
      ok: false,
      risk: 'unknown',
      summary: '调用 DeepSeek 失败',
      advice: '请检查本机网络与 API Key。',
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
