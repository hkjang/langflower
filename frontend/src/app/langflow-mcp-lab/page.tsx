'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { FlaskConical, Play, RefreshCw } from 'lucide-react'
import { langflowOpsApi } from '@/lib/api'

interface DocsStatus {
  openapi_spec?: {
    paths?: Record<string, Record<string, any>>
  } | null
}

interface EndpointCase {
  key: string
  method: string
  path: string
  summary: string
}

interface TestResponse {
  response: {
    status_code: number
    ok: boolean
    json?: unknown
    text?: string | null
  }
  tested_at: string
}

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function initialBody(path: string, method: string): string {
  if (path.includes('/install') && method === 'POST') {
    return '{\n  "client": "filesystem",\n  "transport": "streamablehttp"\n}'
  }
  if (method === 'PATCH' && path.includes('/project/')) {
    return '{\n  "settings": []\n}'
  }
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    return '{\n  \n}'
  }
  return ''
}

export default function LangflowMcpLabPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cases, setCases] = useState<EndpointCase[]>([])

  const [method, setMethod] = useState('GET')
  const [path, setPath] = useState('/api/v2/mcp/servers')
  const [bodyText, setBodyText] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<TestResponse | null>(null)
  const [history, setHistory] = useState<Array<{ key: string; method: string; path: string; status?: number; tested_at: string }>>([])

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await langflowOpsApi.docsStatus()
      const data = res.data as DocsStatus
      const items: EndpointCase[] = []
      const paths = data.openapi_spec?.paths || {}
      for (const [p, opMap] of Object.entries(paths)) {
        if (!p.includes('/mcp')) continue
        for (const [m, op] of Object.entries(opMap || {})) {
          const methodUpper = m.toUpperCase()
          if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(methodUpper)) continue
          items.push({
            key: `${methodUpper}:${p}`,
            method: methodUpper,
            path: p,
            summary: String((op as any)?.summary || ''),
          })
        }
      }
      items.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method))
      setCases(items)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to load MCP endpoints')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const normalizedPath = useMemo(() => path.replace('{project_id}', '00000000-0000-0000-0000-000000000000'), [path])
  const normalizedServerPath = useMemo(() => normalizedPath.replace('{server_name}', 'sample-server'), [normalizedPath])
  const testPath = useMemo(() => normalizedServerPath, [normalizedServerPath])

  const run = async () => {
    setRunning(true)
    setError(null)
    try {
      const parsedBody = bodyText.trim() && !['GET', 'DELETE'].includes(method) ? JSON.parse(bodyText) : undefined
      const res = await langflowOpsApi.testDocsEndpoint({
        method,
        path: testPath,
        body: parsedBody,
      })
      const data = res.data as TestResponse
      setResult(data)
      setHistory((prev) => [
        {
          key: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          method,
          path: testPath,
          status: data.response.status_code,
          tested_at: data.tested_at,
        },
        ...prev,
      ].slice(0, 20))
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Request failed')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow MCP Lab</h1>
          <p className="mt-1 text-muted-foreground">Discover and smoke-test MCP endpoints quickly.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/langflow-mcp" className="rounded-lg border px-4 py-2 text-sm hover:bg-muted">
            Open MCP Manager
          </Link>
          <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Reload
          </button>
        </div>
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="surface-card xl:col-span-5">
          <div className="mb-3 flex items-center gap-2">
            <FlaskConical className="h-5 w-5" />
            <h2 className="text-lg font-semibold">Endpoint Cases</h2>
          </div>
          <div className="max-h-[65vh] space-y-2 overflow-auto pr-1">
            {cases.map((item) => (
              <button
                key={item.key}
                onClick={() => {
                  setMethod(item.method)
                  setPath(item.path)
                  setBodyText(initialBody(item.path, item.method))
                }}
                className="w-full rounded-lg border px-3 py-3 text-left hover:bg-muted"
              >
                <p className="text-xs font-semibold">
                  {item.method} <code>{item.path}</code>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{item.summary || '-'}</p>
              </button>
            ))}
            {cases.length === 0 && !loading ? <div className="rounded-lg border px-3 py-4 text-sm text-muted-foreground">No MCP endpoints found.</div> : null}
          </div>
        </div>

        <div className="surface-card space-y-4 xl:col-span-7">
          <h2 className="text-lg font-semibold">Runner</h2>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-6">
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded-lg border px-3 py-2 text-sm md:col-span-1">
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input value={path} onChange={(e) => setPath(e.target.value)} className="rounded-lg border px-3 py-2 text-sm md:col-span-5" />
          </div>
          <div className="rounded-lg border bg-muted/30 p-3 text-xs">
            Test path with placeholders resolved: <code>{testPath}</code>
          </div>
          <textarea
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            rows={12}
            className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
            placeholder="JSON body"
          />
          <button onClick={() => void run()} disabled={running} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            <Play className="h-4 w-4" />
            Run Case
          </button>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Response</p>
              <pre className="max-h-[300px] overflow-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">
                {result ? pretty(result.response.json ?? result.response.text ?? {}) : '{}'}
              </pre>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Recent runs</p>
              <div className="max-h-[300px] space-y-2 overflow-auto">
                {history.map((h) => (
                  <button
                    key={h.key}
                    onClick={() => {
                      setMethod(h.method)
                      setPath(h.path)
                    }}
                    className="w-full rounded-lg border px-3 py-2 text-left text-xs hover:bg-muted"
                  >
                    <p>
                      {h.method} <code>{h.path}</code>
                    </p>
                    <p className="text-muted-foreground">
                      status: {h.status ?? '-'} / {new Date(h.tested_at).toLocaleString('ko-KR')}
                    </p>
                  </button>
                ))}
                {history.length === 0 ? <div className="rounded-lg border px-3 py-3 text-xs text-muted-foreground">No runs yet.</div> : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
