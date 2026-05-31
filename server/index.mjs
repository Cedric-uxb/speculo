import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import http from 'node:http'

const root = join(fileURLToPath(new URL('..', import.meta.url)), 'dist')
const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '127.0.0.1'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
}

function json(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 120_000) {
        reject(new Error('Request body is too large'))
        req.destroy()
      }
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

function normalizeMessages(payload) {
  const messages = Array.isArray(payload.messages) ? payload.messages : []
  return messages
    .filter((message) => message && typeof message.content === 'string')
    .map((message) => ({
      role: message.role === 'assistant' || message.role === 'system' ? message.role : 'user',
      content: message.content,
    }))
}

async function callDeepSeek(payload) {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) throw new Error('Missing DEEPSEEK_API_KEY')

  const baseUrl = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com'
  const model = payload.model || process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash'
  const systemPrompt =
    payload.systemPrompt || 'You are an interview coach. Ask realistic follow-up questions and give concrete practice actions.'

  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: systemPrompt }, ...normalizeMessages(payload)],
      temperature: Number(process.env.AI_TEMPERATURE || 0.7),
    }),
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`DeepSeek failed: ${response.status} ${response.statusText}${text ? ` ${text}` : ''}`)
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('DeepSeek returned an empty response')
  return { provider: 'deepseek', model, content }
}

async function callOllama(payload) {
  if (process.env.OLLAMA_ENABLED !== 'true') throw new Error('Ollama is disabled')

  const baseUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'
  const model = process.env.OLLAMA_MODEL || payload.model || 'llama3.1'
  const systemPrompt =
    payload.systemPrompt || 'You are an interview coach. Ask realistic follow-up questions and give concrete practice actions.'

  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [{ role: 'system', content: systemPrompt }, ...normalizeMessages(payload)],
    }),
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`Ollama failed: ${response.status} ${response.statusText}${text ? ` ${text}` : ''}`)
  }

  const data = await response.json()
  const content = data.message?.content
  if (!content) throw new Error('Ollama returned an empty response')
  return { provider: 'ollama', model, content }
}

async function resolveChat(payload) {
  if (process.env.AI_PROVIDER === 'ollama') return callOllama(payload)
  if (process.env.AI_PROVIDER === 'mock') {
    return {
      provider: 'mock',
      model: 'mock',
      content:
        'Mock response: set DEEPSEEK_API_KEY for DeepSeek, or set OLLAMA_ENABLED=true and AI_PROVIDER=ollama for a local Ollama model.',
    }
  }

  try {
    return await callDeepSeek(payload)
  } catch (deepseekError) {
    if (process.env.OLLAMA_ENABLED === 'true') return callOllama(payload)
    throw deepseekError
  }
}

async function handleApi(req, res) {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'Method not allowed' })
    return
  }

  try {
    const payload = await readJson(req)
    json(res, 200, await resolveChat(payload))
  } catch (error) {
    json(res, 500, { error: error instanceof Error ? error.message : String(error) })
  }
}

function sendStatic(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  const requested = normalize(url.pathname).replace(/^(\.\.[/\\])+/, '')
  const candidate = join(root, requested === '/' ? 'index.html' : requested)
  const file = existsSync(candidate) && statSync(candidate).isFile() ? candidate : join(root, 'index.html')

  res.statusCode = 200
  res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream')
  createReadStream(file).pipe(res)
}

const server = http.createServer((req, res) => {
  if ((req.url || '').startsWith('/api/ai/chat')) {
    void handleApi(req, res)
    return
  }

  sendStatic(req, res)
})

server.on('error', (error) => {
  console.error(`Failed to start Speculo server on ${host}:${port}`)
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})

server.listen(port, host, () => {
  console.log(`Speculo server running at http://${host}:${port}`)
})
