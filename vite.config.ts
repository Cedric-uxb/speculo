import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

type ChatMessage = {
  role: 'user' | 'assistant' | 'system'
  content: string
}

type ChatPayload = {
  model?: string
  systemPrompt?: string
  messages?: ChatMessage[]
}

type RuntimeEnv = Record<string, string | undefined>

function readJson(req: IncomingMessage) {
  return new Promise<ChatPayload>((resolve, reject) => {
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
        resolve(raw ? (JSON.parse(raw) as ChatPayload) : {})
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function normalizeMessages(payload: ChatPayload): ChatMessage[] {
  const messages = Array.isArray(payload.messages) ? payload.messages : []
  return messages
    .filter((message) => message && typeof message.content === 'string')
    .map((message) => ({
      role: message.role === 'assistant' || message.role === 'system' ? message.role : 'user',
      content: message.content,
    }))
}

async function callDeepSeek(env: RuntimeEnv, payload: ChatPayload) {
  const apiKey = env.DEEPSEEK_API_KEY
  if (!apiKey) throw new Error('Missing DEEPSEEK_API_KEY')

  const baseUrl = env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com'
  const model = payload.model || env.DEEPSEEK_MODEL || 'deepseek-v4-flash'
  const messages = normalizeMessages(payload)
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
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
      temperature: Number(env.AI_TEMPERATURE || 0.7),
    }),
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`DeepSeek failed: ${response.status} ${response.statusText}${text ? ` ${text}` : ''}`)
  }

  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('DeepSeek returned an empty response')
  return { provider: 'deepseek', model, content }
}

async function callOllama(env: RuntimeEnv, payload: ChatPayload) {
  if (env.OLLAMA_ENABLED !== 'true') throw new Error('Ollama is disabled')

  const baseUrl = env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'
  const model = env.OLLAMA_MODEL || payload.model || 'llama3.1'
  const messages = normalizeMessages(payload)
  const systemPrompt =
    payload.systemPrompt || 'You are an interview coach. Ask realistic follow-up questions and give concrete practice actions.'

  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
    }),
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`Ollama failed: ${response.status} ${response.statusText}${text ? ` ${text}` : ''}`)
  }

  const data = (await response.json()) as { message?: { content?: string } }
  const content = data.message?.content
  if (!content) throw new Error('Ollama returned an empty response')
  return { provider: 'ollama', model, content }
}

async function resolveChat(env: RuntimeEnv, payload: ChatPayload) {
  if (env.AI_PROVIDER === 'ollama') return callOllama(env, payload)
  if (env.AI_PROVIDER === 'mock') {
    return {
      provider: 'mock',
      model: 'mock',
      content:
        'Mock response: set DEEPSEEK_API_KEY for DeepSeek, or set OLLAMA_ENABLED=true and AI_PROVIDER=ollama for a local Ollama model.',
    }
  }

  try {
    return await callDeepSeek(env, payload)
  } catch (deepseekError) {
    if (env.OLLAMA_ENABLED === 'true') return callOllama(env, payload)
    throw deepseekError
  }
}

function aiProxyPlugin(env: RuntimeEnv): Plugin {
  return {
    name: 'speculo-ai-proxy',
    configureServer(server) {
      server.middlewares.use('/api/ai/chat', async (req, res) => {
        if (req.method !== 'POST') {
          json(res, 405, { error: 'Method not allowed' })
          return
        }

        try {
          const payload = await readJson(req)
          const answer = await resolveChat(env, payload)
          json(res, 200, answer)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          json(res, 500, { error: message })
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [aiProxyPlugin(env), react(), babel({ presets: [reactCompilerPreset()] })],
  }
})
