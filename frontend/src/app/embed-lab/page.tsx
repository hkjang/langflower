'use client'

import { createElement, useEffect, useMemo, useState } from 'react'
import { Check, Copy, Loader2, RefreshCcw } from 'lucide-react'
import { flowsApi } from '@/lib/api'

interface FlowOption {
  id: string
  name: string
}

interface EmbedConfig {
  windowTitle: string
  flowId: string
  hostUrl: string
  scriptUrl: string
}

const STORAGE_KEY = 'embed_lab_config'
const LOCAL_EMBED_SCRIPT = '/vendor/langflow-embedded-chat/bundle.min.js'
const DEFAULT_CONFIG: EmbedConfig = {
  windowTitle: 'Langflow Embed Test',
  flowId: '',
  hostUrl: 'http://localhost:7860',
  scriptUrl: LOCAL_EMBED_SCRIPT,
}

function mapToLocalScriptUrl(url: string | undefined): string {
  if (!url) return LOCAL_EMBED_SCRIPT
  const lowered = url.toLowerCase()
  if (lowered.includes('cdn.jsdelivr.net/gh/logspace-ai/langflow-embedded-chat')) {
    return LOCAL_EMBED_SCRIPT
  }
  return url
}

function normalizeConfig(raw: unknown): EmbedConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONFIG
  const source = raw as Partial<EmbedConfig>
  return {
    windowTitle: source.windowTitle || DEFAULT_CONFIG.windowTitle,
    flowId: source.flowId || '',
    hostUrl: source.hostUrl || DEFAULT_CONFIG.hostUrl,
    scriptUrl: mapToLocalScriptUrl(source.scriptUrl),
  }
}

async function ensureEmbedScript(src: string): Promise<void> {
  if (typeof window === 'undefined') return
  if (customElements.get('langflow-chat')) return

  const existing = document.querySelector<HTMLScriptElement>(`script[data-langflow-embed="true"][src="${src}"]`)
  if (existing) {
    await new Promise<void>((resolve, reject) => {
      if (customElements.get('langflow-chat')) {
        resolve()
        return
      }
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Failed to load embed script')), { once: true })
    })
    return
  }

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.dataset.langflowEmbed = 'true'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load embed script'))
    document.body.appendChild(script)
  })
}

export default function EmbedLabPage() {
  const [config, setConfig] = useState<EmbedConfig>(DEFAULT_CONFIG)
  const [flows, setFlows] = useState<FlowOption[]>([])
  const [loadingFlows, setLoadingFlows] = useState(true)
  const [scriptReady, setScriptReady] = useState(false)
  const [scriptError, setScriptError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [renderNonce, setRenderNonce] = useState(0)
  const [viewport, setViewport] = useState({ width: 1200, height: 900 })

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try {
        setConfig(normalizeConfig(JSON.parse(stored)))
      } catch {
        setConfig(DEFAULT_CONFIG)
      }
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  }, [config])

  useEffect(() => {
    let mounted = true
    setLoadingFlows(true)
    flowsApi
      .list({ flow_kind: 'real' })
      .then((res) => {
        if (!mounted) return
        const items = Array.isArray(res.data) ? (res.data as FlowOption[]) : []
        setFlows(items)
      })
      .catch(() => {
        if (mounted) setFlows([])
      })
      .finally(() => {
        if (mounted) setLoadingFlows(false)
      })

    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    let mounted = true
    setScriptReady(false)
    setScriptError(null)
    ensureEmbedScript(config.scriptUrl)
      .then(() => {
        if (mounted) setScriptReady(true)
      })
      .catch((error) => {
        if (mounted) setScriptError(error instanceof Error ? error.message : 'Failed to load embed script')
      })

    return () => {
      mounted = false
    }
  }, [config.scriptUrl])

  useEffect(() => {
    const syncViewport = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      })
    }

    syncViewport()
    window.addEventListener('resize', syncViewport)
    return () => window.removeEventListener('resize', syncViewport)
  }, [])

  const computedWidth = useMemo(() => {
    const available = Math.max(280, viewport.width - 24)
    return Math.max(280, Math.min(420, available))
  }, [viewport.width])

  const computedHeight = useMemo(() => {
    const available = Math.max(360, viewport.height - 96)
    return Math.max(360, Math.min(640, available))
  }, [viewport.height])

  const embedCode = useMemo(
    () =>
      `<script src="${config.scriptUrl}"></script>\n\n<langflow-chat\n  window_title="${config.windowTitle}"\n  flow_id="${config.flowId}"\n  host_url="${config.hostUrl}"\n  width="${computedWidth}"\n  height="${computedHeight}"\n  chat_position="bottom-right">\n</langflow-chat>`,
    [config, computedHeight, computedWidth],
  )

  const embedKey = useMemo(
    () => `${config.windowTitle}|${config.flowId}|${config.hostUrl}|${renderNonce}`,
    [config.windowTitle, config.flowId, config.hostUrl, renderNonce],
  )

  const updateConfig = (patch: Partial<EmbedConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
  }

  const copySnippet = async () => {
    await navigator.clipboard.writeText(embedCode)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1400)
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Embed Lab</h1>
          <p className="mt-1 text-muted-foreground">Live binding testbed for Langflow embedded chat.</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <section className="surface-card space-y-4">
          <h2 className="text-lg font-semibold">Config</h2>

          <label className="block space-y-1">
            <span className="text-sm font-medium">Flow</span>
            <select
              value={config.flowId}
              onChange={(e) => updateConfig({ flowId: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            >
              <option value="">Select flow id</option>
              {flows.map((flow) => (
                <option key={flow.id} value={flow.id}>
                  {flow.name} ({flow.id})
                </option>
              ))}
            </select>
            {loadingFlows && <p className="text-xs text-muted-foreground">Loading flow list...</p>}
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium">window_title</span>
            <input
              value={config.windowTitle}
              onChange={(e) => updateConfig({ windowTitle: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium">flow_id</span>
            <input
              value={config.flowId}
              onChange={(e) => updateConfig({ flowId: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 font-mono text-sm"
              placeholder="4a0287bf-..."
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium">host_url</span>
            <input
              value={config.hostUrl}
              onChange={(e) => updateConfig({ hostUrl: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              placeholder="http://localhost:7860"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium">script src</span>
            <input
              value={config.scriptUrl}
              onChange={(e) => updateConfig({ scriptUrl: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </label>

          <button
            onClick={() => setRenderNonce((n) => n + 1)}
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted"
            type="button"
          >
            <RefreshCcw className="h-4 w-4" />
            Remount Preview
          </button>
        </section>

        <section className="space-y-4">
          <div className="surface-card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Embed Snippet</h2>
              <button
                onClick={copySnippet}
                className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted"
                type="button"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">{embedCode}</pre>
          </div>

          <div className="surface-card min-h-[360px]">
            <div className="mb-3 flex items-center gap-2 text-sm">
              {scriptReady ? (
                <span className="rounded-full bg-green-100 px-2 py-1 text-green-700">Script ready</span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-slate-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading script
                </span>
              )}
              {scriptError && <span className="rounded-full bg-red-100 px-2 py-1 text-red-700">{scriptError}</span>}
            </div>

            {scriptReady && config.flowId ? (
              <div key={embedKey}>
                {(() =>
                  // Use createElement to avoid custom element type errors in TSX.
                  createElement('langflow-chat', {
                    window_title: config.windowTitle,
                    flow_id: config.flowId,
                    host_url: config.hostUrl,
                    width: computedWidth,
                    height: computedHeight,
                    chat_position: 'bottom-right',
                  }))()}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                Enter a valid `flow_id` to render the embedded chat preview.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
