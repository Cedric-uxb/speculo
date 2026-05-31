# Speculo

Speculo is an AI interview-practice web app. It helps candidates rehearse behavioral answers, project walkthroughs, and pressure follow-ups with a coaching interface built in React, TypeScript, Vite, Motion, and Lucide icons.

## Features

- English-first UI for GitHub readers and public demos
- Interview scenarios with ready-to-use practice prompts
- AI Playground with a safe server-side `/api/ai/chat` proxy
- DeepSeek support through the OpenAI-compatible chat completions API
- Optional Ollama fallback for local models
- Demo login, FAQ, animated landing page, and responsive layouts

## Local Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://127.0.0.1:5173`.

The development server includes a Vite middleware for `/api/ai/chat`, so the browser never needs to see your provider API key.

## DeepSeek

Set this in `.env`:

```bash
DEEPSEEK_API_KEY=your_deepseek_api_key
DEEPSEEK_MODEL=deepseek-v4-flash
DEEPSEEK_BASE_URL=https://api.deepseek.com
AI_PROVIDER=deepseek
```

The proxy sends requests to `https://api.deepseek.com/chat/completions`.

## Ollama Fallback

Start Ollama locally, then update `.env`:

```bash
ollama run llama3.1
OLLAMA_ENABLED=true
AI_PROVIDER=ollama
OLLAMA_MODEL=llama3.1
```

If `AI_PROVIDER=deepseek` and DeepSeek is unavailable, the server can fall back to Ollama when `OLLAMA_ENABLED=true`.

## Production Server

Build and run the Node server:

```bash
npm run build
npm start
```

The server serves `dist/` and handles `/api/ai/chat`.

## GitHub

This repository is ready to publish to GitHub. Do not commit `.env`; keep API keys in deployment secrets.
