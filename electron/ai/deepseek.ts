import path from 'node:path'
import { abortAwareSignal, isAbortError, throwIfStopped } from '../ops'
import { getDeepseekApiKey } from '../settings/store'

export interface AiAnalyzeTarget {
  path: string
  sizeBytes: number
  mtime?: string
  category?: string
  reason?: string
  name?: string
}

export interface AiAnalyzeResult {
  ok: boolean
  risk: 'safe' | 'caution' | 'danger' | 'unknown'
  summary: string
  advice: string
  raw?: string
  error?: string
  mode?: 'local' | 'online'
  references?: string
  waitedMs?: number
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

function parseAnswer(raw: string): Pick<AiAnalyzeResult, 'summary' | 'advice' | 'risk'> {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const summary = lines.find((l) => l.startsWith('结论')) || lines[0] || '分析完成'
  const advice = lines.find((l) => l.startsWith('建议')) || lines.slice(1).join(' ') || '请结合路径自行确认后再删除。'
  return {
    risk: parseRisk(raw),
    summary: summary.replace(/^结论[:：]\s*/, ''),
    advice: advice.replace(/^建议[:：]\s*/, ''),
  }
}

export async function testDeepseekConnection(): Promise<{ ok: boolean; message: string }> {
  const apiKey = await getDeepseekApiKey()
  if (!apiKey) return { ok: false, message: '未配置 DeepSeek API Key' }

  try {
    throwIfStopped()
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
      signal: abortAwareSignal(20_000),
    })
    if (!response.ok) {
      const body = await response.text()
      return { ok: false, message: `校验失败 ${response.status}：${body.slice(0, 160)}` }
    }
    return { ok: true, message: 'DeepSeek Key 校验通过，智能分析可用。' }
  } catch (error) {
    if (isAbortError(error)) return { ok: false, message: '校验已停止' }
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

async function callDeepseek(apiKey: string, system: string, user: string, maxTokens = 500): Promise<string> {
  throwIfStopped()
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      temperature: 0.2,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: abortAwareSignal(60_000),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`${response.status}: ${body.slice(0, 200)}`)
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const raw = data.choices?.[0]?.message?.content?.trim() || ''
  if (!raw) throw new Error('empty_response')
  return raw
}

/** 检索公开网页摘要，供联网分析参考（非搜索引擎完整结果，仅作辅助） */
async function fetchWebReferences(target: AiAnalyzeTarget): Promise<string> {
  const baseName = path.basename(target.path.replace(/[/\\]+$/, '')) || target.path
  const queries = [
    `${target.name || baseName} Windows 能否删除 缓存 残留`,
    `${baseName} 清理 安全吗`,
    `${target.category || ''} ${baseName} disk cleanup safe`,
  ]

  const snippets: string[] = []
  for (const q of queries.slice(0, 2)) {
    try {
      const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`
      throwIfStopped()
      const res = await fetch(url, {
        headers: { 'User-Agent': 'YouYaCaoCleaner/1.0.2' },
        signal: abortAwareSignal(12_000),
      })
      if (!res.ok) continue
      const data = (await res.json()) as {
        AbstractText?: string
        Heading?: string
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string } | { Topics?: Array<{ Text?: string }> }>
        Results?: Array<{ Text?: string; FirstURL?: string }>
      }
      if (data.Heading && data.AbstractText) {
        snippets.push(`【${data.Heading}】${data.AbstractText}`)
      }
      for (const item of data.RelatedTopics || []) {
        if ('Text' in item && item.Text) snippets.push(item.Text)
        if ('Topics' in item && item.Topics) {
          for (const sub of item.Topics.slice(0, 2)) {
            if (sub.Text) snippets.push(sub.Text)
          }
        }
        if (snippets.length >= 8) break
      }
      for (const item of data.Results || []) {
        if (item.Text) snippets.push(item.Text)
      }
    } catch (error) {
      if (isAbortError(error)) throw error
      /* ignore single query failure */
    }
  }

  // 再补一次 HTML 轻量检索
  try {
    const q = encodeURIComponent(`${baseName} Windows 删除 安全`)
    throwIfStopped()
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 YouYaCaoCleaner/1.0.2' },
      signal: abortAwareSignal(15_000),
    })
    if (res.ok) {
      const html = await res.text()
      const re = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi
      let m: RegExpExecArray | null
      while ((m = re.exec(html)) && snippets.length < 12) {
        const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        if (text.length > 20) snippets.push(text)
      }
    }
  } catch (error) {
    if (isAbortError(error)) throw error
    /* ignore */
  }

  if (!snippets.length) {
    return '未能检索到足够公开网页摘要，将主要依据路径特征与模型知识给出保守建议。'
  }
  return snippets.slice(0, 10).map((s, i) => `${i + 1}. ${s}`).join('\n')
}

export async function analyzeWithDeepseek(target: AiAnalyzeTarget): Promise<AiAnalyzeResult> {
  const started = Date.now()
  const apiKey = await getDeepseekApiKey()
  if (!apiKey) {
    return {
      ok: false,
      risk: 'unknown',
      summary: '未配置 DeepSeek API Key',
      advice: '请先到「智能设置」填写你自己的 DeepSeek Key（仅保存在本机，开源仓库不会提交）。',
      error: 'missing_api_key',
      mode: 'local',
    }
  }

  const prompt = [
    '你是 Windows 磁盘清理安全顾问。请根据路径与元数据判断该文件/目录/软件是否建议删除或卸载。',
    '只输出简洁中文，尽量按以下结构：',
    '风险：低/中/高',
    '结论：一句话',
    '建议：一句话（是否可删、删前注意什么）',
    '不要输出 API Key，不要编造不存在的系统路径作用。',
    '',
    `名称: ${target.name || path.basename(target.path)}`,
    `路径: ${target.path}`,
    `大小: ${formatBytes(target.sizeBytes)}`,
    `修改时间: ${target.mtime || '未知'}`,
    `类别: ${target.category || '未知'}`,
    `系统提示: ${target.reason || '无'}`,
  ].join('\n')

  try {
    const raw = await callDeepseek(
      apiKey,
      '你帮助用户判断 Windows 清理项是否安全删除，回答简短专业，偏向保守。',
      prompt,
    )
    return {
      ok: true,
      ...parseAnswer(raw),
      raw,
      mode: 'local',
      waitedMs: Date.now() - started,
    }
  } catch (error) {
    if (isAbortError(error)) {
      return {
        ok: false,
        risk: 'unknown',
        summary: '分析已停止',
        advice: '已按你的操作中断本次 AI 分析。',
        error: error instanceof Error ? error.message : String(error),
        mode: 'local',
        waitedMs: Date.now() - started,
      }
    }
    return {
      ok: false,
      risk: 'unknown',
      summary: '调用 DeepSeek 失败',
      advice: '请检查本机网络与 API Key。',
      error: error instanceof Error ? error.message : String(error),
      mode: 'local',
      waitedMs: Date.now() - started,
    }
  }
}

/** 先联网检索相关公开信息，再交给 AI 综合研判（耗时更长） */
export async function analyzeOnlineWithDeepseek(target: AiAnalyzeTarget): Promise<AiAnalyzeResult> {
  const started = Date.now()
  const apiKey = await getDeepseekApiKey()
  if (!apiKey) {
    return {
      ok: false,
      risk: 'unknown',
      summary: '未配置 DeepSeek API Key',
      advice: '请先到「智能设置」填写 DeepSeek Key。',
      error: 'missing_api_key',
      mode: 'online',
    }
  }

  let references = ''
  try {
    references = await fetchWebReferences(target)
  } catch (error) {
    if (isAbortError(error)) {
      return {
        ok: false,
        risk: 'unknown',
        summary: '联网分析已停止',
        advice: '已按你的操作中断本次联网分析。',
        error: error instanceof Error ? error.message : String(error),
        mode: 'online',
        waitedMs: Date.now() - started,
      }
    }
    references = `检索失败：${error instanceof Error ? error.message : String(error)}`
  }

  const prompt = [
    '你是 Windows 清理安全顾问。下面给出目标信息，以及联网检索到的公开参考摘要。',
    '请综合判断是否建议删除/卸载，务必保守，无法确认时明确说需要用户人工确认。',
    '输出结构：',
    '风险：低/中/高',
    '结论：一句话',
    '建议：一到两句话',
    '参考：用一两句概括检索信息是否支持删除',
    '',
    `名称: ${target.name || path.basename(target.path)}`,
    `路径: ${target.path}`,
    `大小: ${formatBytes(target.sizeBytes)}`,
    `修改时间: ${target.mtime || '未知'}`,
    `类别: ${target.category || '未知'}`,
    `系统提示: ${target.reason || '无'}`,
    '',
    '【联网检索摘要】',
    references,
  ].join('\n')

  try {
    const raw = await callDeepseek(
      apiKey,
      '你结合公开网页摘要帮助用户判断是否可删，偏向保守，不编造检索结果。',
      prompt,
      700,
    )
    const parsed = parseAnswer(raw)
    const refLine = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.startsWith('参考'))
    return {
      ok: true,
      ...parsed,
      advice: parsed.advice + (refLine ? `；${refLine.replace(/^参考[:：]\s*/, '')}` : ''),
      raw,
      mode: 'online',
      references,
      waitedMs: Date.now() - started,
    }
  } catch (error) {
    if (isAbortError(error)) {
      return {
        ok: false,
        risk: 'unknown',
        summary: '联网分析已停止',
        advice: '已按你的操作中断本次联网分析。',
        error: error instanceof Error ? error.message : String(error),
        mode: 'online',
        references,
        waitedMs: Date.now() - started,
      }
    }
    return {
      ok: false,
      risk: 'unknown',
      summary: '联网分析失败',
      advice: '请检查网络后重试；也可先使用普通 AI 分析。',
      error: error instanceof Error ? error.message : String(error),
      mode: 'online',
      references,
      waitedMs: Date.now() - started,
    }
  }
}
