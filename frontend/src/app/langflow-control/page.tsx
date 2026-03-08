'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Copy, ExternalLink, Play, RefreshCw, Send, Sparkles } from 'lucide-react'
import { langflowOpsApi } from '@/lib/api'

interface DocsStatus {
  api_base_url: string
  swagger_available: boolean
  openapi_url?: string | null
  openapi_summary?: {
    title?: string
    version?: string
    paths_count?: number
    tags_count?: number
  } | null
  openapi_spec?: {
    paths?: Record<string, Record<string, any>>
    [key: string]: any
  } | null
  docs_ui_available: boolean
  docs_ui_urls: string[]
  fallback_endpoints: Array<{
    method: string
    path: string
    description?: string
    detected?: string
    status_code?: number | null
  }>
}

interface TestResponse {
  request: {
    method: string
    path: string
    body?: unknown
  }
  response: {
    status_code: number
    ok: boolean
    content_type: string
    headers: Record<string, string>
    json?: unknown
    text?: string | null
  }
  tested_at: string
}

interface EndpointItem {
  method: string
  path: string
  summary: string
  tag: string
  operationId: string
}

interface RequestHistoryItem {
  id: string
  method: string
  path: string
  bodyText: string
  headersText: string
  testedAt: string
  statusCode?: number
}

const REQUEST_HISTORY_KEY = 'langflow-control-request-history-v1'
const MAX_HISTORY = 15

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function methodBadgeClass(method: string): string {
  const upper = method.toUpperCase()
  if (upper === 'GET') return 'bg-blue-50 text-blue-700 border-blue-200'
  if (upper === 'POST') return 'bg-green-50 text-green-700 border-green-200'
  if (upper === 'PUT' || upper === 'PATCH') return 'bg-yellow-50 text-yellow-700 border-yellow-200'
  if (upper === 'DELETE') return 'bg-red-50 text-red-700 border-red-200'
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

function buildCurl(baseUrl: string, method: string, path: string, headers: Record<string, string>, bodyText: string): string {
  const parts = [`curl -X ${method.toUpperCase()} "${baseUrl}${path}"`]
  for (const [k, v] of Object.entries(headers)) {
    parts.push(`-H "${k}: ${v}"`)
  }
  const trimmed = bodyText.trim()
  if (trimmed && method !== 'GET' && method !== 'HEAD') {
    parts.push(`-d '${trimmed.replace(/'/g, "'\"'\"'")}'`)
  }
  return parts.join(' \\\n  ')
}

export default function LangflowControlPage() {
  const [status, setStatus] = useState<DocsStatus | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [statusError, setStatusError] = useState<string | null>(null)

  const [method, setMethod] = useState('GET')
  const [path, setPath] = useState('/health')
  const [bodyText, setBodyText] = useState('{\n  "input_value": "hello"\n}')
  const [headersText, setHeadersText] = useState('{\n  "Content-Type": "application/json"\n}')
  const [requestRunning, setRequestRunning] = useState(false)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [requestResult, setRequestResult] = useState<TestResponse | null>(null)

  const [search, setSearch] = useState('')
  const [tagFilter, setTagFilter] = useState('all')

  const [history, setHistory] = useState<RequestHistoryItem[]>([])
  const [copiedCurl, setCopiedCurl] = useState(false)

  const [snapshot, setSnapshot] = useState<any>(null)
  const [snapshotLoading, setSnapshotLoading] = useState(false)
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncResult, setSyncResult] = useState<any>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [deactivateMissingUsers, setDeactivateMissingUsers] = useState(false)

  const loadDocsStatus = async () => {
    setStatusLoading(true)
    setStatusError(null)
    try {
      const res = await langflowOpsApi.docsStatus()
      setStatus(res.data as DocsStatus)
    } catch (e: any) {
      setStatusError(e?.response?.data?.detail || 'Failed to load Langflow docs status')
      setStatus(null)
    } finally {
      setStatusLoading(false)
    }
  }

  const loadSnapshot = async () => {
    setSnapshotLoading(true)
    try {
      const res = await langflowOpsApi.liveSnapshot()
      setSnapshot(res)
    } catch (e: any) {
      setSyncError(e?.response?.data?.detail || e?.message || 'Failed to load live snapshot')
    } finally {
      setSnapshotLoading(false)
    }
  }

  useEffect(() => {
    void loadDocsStatus()
    void loadSnapshot()
    const saved = localStorage.getItem(REQUEST_HISTORY_KEY)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          setHistory(parsed)
        }
      } catch {
        localStorage.removeItem(REQUEST_HISTORY_KEY)
      }
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(REQUEST_HISTORY_KEY, JSON.stringify(history))
  }, [history])

  const docsUrl = useMemo(() => {
    if (!status?.api_base_url) return ''
    const preferred = status.docs_ui_urls?.includes('/docs') ? '/docs' : status.docs_ui_urls?.[0] || '/docs'
    return `${status.api_base_url}${preferred}`
  }, [status])

  const endpoints = useMemo<EndpointItem[]>(() => {
    const fromSpec: EndpointItem[] = []
    const paths = status?.openapi_spec?.paths
    if (paths && typeof paths === 'object') {
      for (const [endpointPath, methodMap] of Object.entries(paths)) {
        if (!methodMap || typeof methodMap !== 'object') continue
        for (const [m, rawMeta] of Object.entries(methodMap)) {
          const methodUpper = m.toUpperCase()
          if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].includes(methodUpper)) continue
          const meta = (rawMeta || {}) as any
          const tags = Array.isArray(meta.tags) ? meta.tags : []
          fromSpec.push({
            method: methodUpper,
            path: endpointPath,
            summary: String(meta.summary || meta.description || ''),
            tag: String(tags[0] || 'untagged'),
            operationId: String(meta.operationId || ''),
          })
        }
      }
    }

    if (fromSpec.length > 0) {
      return fromSpec.sort((a, b) => `${a.tag}:${a.path}:${a.method}`.localeCompare(`${b.tag}:${b.path}:${b.method}`))
    }

    const fallback = (status?.fallback_endpoints || []).map((ep) => ({
      method: ep.method.toUpperCase(),
      path: ep.path,
      summary: ep.description || '',
      tag: 'fallback',
      operationId: '',
    }))
    return fallback.sort((a, b) => `${a.path}:${a.method}`.localeCompare(`${b.path}:${b.method}`))
  }, [status])

  const availableTags = useMemo(() => {
    const unique = new Set<string>()
    for (const ep of endpoints) unique.add(ep.tag || 'untagged')
    return Array.from(unique).sort()
  }, [endpoints])

  const filteredEndpoints = useMemo(() => {
    const q = search.trim().toLowerCase()
    return endpoints.filter((ep) => {
      const byTag = tagFilter === 'all' || ep.tag === tagFilter
      const byQuery =
        q.length === 0 ||
        ep.path.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.operationId.toLowerCase().includes(q)
      return byTag && byQuery
    })
  }, [endpoints, search, tagFilter])

  const parsedHeaders = useMemo(() => {
    try {
      const parsed = headersText.trim() ? JSON.parse(headersText) : {}
      return typeof parsed === 'object' && parsed ? parsed : {}
    } catch {
      return {}
    }
  }, [headersText])

  const curlText = useMemo(() => {
    return buildCurl(status?.api_base_url || 'http://localhost:7860', method, path, parsedHeaders as Record<string, string>, bodyText)
  }, [status, method, path, parsedHeaders, bodyText])

  const applyEndpoint = (ep: EndpointItem) => {
    setMethod(ep.method)
    setPath(ep.path)
    if (ep.method === 'GET' || ep.method === 'HEAD' || ep.method === 'DELETE') {
      setBodyText('')
    } else if (!bodyText.trim()) {
      setBodyText('{\n  \n}')
    }
  }

  const runTest = async () => {
    setRequestRunning(true)
    setRequestError(null)
    try {
      let parsedBody: unknown = undefined
      if (!['GET', 'HEAD'].includes(method) && bodyText.trim()) {
        parsedBody = JSON.parse(bodyText)
      }
      let parsedHeadersObj: Record<string, string> = {}
      if (headersText.trim()) {
        const parsedHeadersCandidate = JSON.parse(headersText)
        if (typeof parsedHeadersCandidate !== 'object' || !parsedHeadersCandidate) {
          throw new Error('Headers must be a JSON object')
        }
        for (const [k, v] of Object.entries(parsedHeadersCandidate)) {
          if (v === null || v === undefined) continue
          parsedHeadersObj[k] = String(v)
        }
      }

      const res = await langflowOpsApi.testDocsEndpoint({
        method,
        path,
        body: parsedBody,
        headers: parsedHeadersObj,
      })
      const data = res.data as TestResponse
      setRequestResult(data)
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          method,
          path,
          bodyText,
          headersText,
          testedAt: data.tested_at,
          statusCode: data.response.status_code,
        },
        ...prev,
      ].slice(0, MAX_HISTORY))
    } catch (e: any) {
      setRequestError(e?.response?.data?.detail || e?.message || 'Request failed')
      setRequestResult(null)
    } finally {
      setRequestRunning(false)
    }
  }

  const runSyncAction = async (kind: 'projects_dry' | 'projects_real' | 'users_preview' | 'users_real') => {
    setSyncBusy(true)
    setSyncError(null)
    setSyncResult(null)
    try {
      if (kind === 'projects_dry') {
        const res = await langflowOpsApi.syncProjectsAndFlows({ dry_run: true })
        setSyncResult(res.data)
      } else if (kind === 'projects_real') {
        const res = await langflowOpsApi.syncProjectsAndFlows({ dry_run: false })
        setSyncResult(res.data)
      } else if (kind === 'users_preview') {
        const res = await langflowOpsApi.previewUsersSync({ deactivate_missing: deactivateMissingUsers })
        setSyncResult(res.data)
      } else {
        const res = await langflowOpsApi.runUsersSync({ deactivate_missing: deactivateMissingUsers })
        setSyncResult(res.data)
      }
      await loadSnapshot()
    } catch (e: any) {
      setSyncError(e?.response?.data?.detail || e?.message || 'Sync request failed')
    } finally {
      setSyncBusy(false)
    }
  }

  const copyCurl = async () => {
    await navigator.clipboard.writeText(curlText)
    setCopiedCurl(true)
    setTimeout(() => setCopiedCurl(false), 1000)
  }

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow Control Center</h1>
          <p className="mt-1 text-muted-foreground">Endpoint explorer, live API tester, and one-click sync operations.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/langflow-mcp" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted">
            Open MCP Manager
          </Link>
          <Link href="/langflow-mcp-lab" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted">
            Open MCP Lab
          </Link>
          <button
            onClick={() => void loadDocsStatus()}
            disabled={statusLoading}
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${statusLoading ? 'animate-spin' : ''}`} />
            Reload Docs
          </button>
          {docsUrl ? (
            <a
              href={docsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted"
            >
              <ExternalLink className="h-4 w-4" />
              Open Swagger
            </a>
          ) : null}
        </div>
      </div>

      {statusError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="surface-card">
          <p className="text-xs text-muted-foreground">API Base URL</p>
          <p className="mt-1 break-all text-sm font-medium">{status?.api_base_url || '-'}</p>
        </div>
        <div className="surface-card">
          <p className="text-xs text-muted-foreground">Swagger/OpenAPI</p>
          <p className="mt-1 text-sm font-medium">{status?.swagger_available ? 'Available' : 'Fallback mode'}</p>
        </div>
        <div className="surface-card">
          <p className="text-xs text-muted-foreground">Documented paths</p>
          <p className="mt-1 text-sm font-medium">{status?.openapi_summary?.paths_count ?? endpoints.length}</p>
        </div>
        <div className="surface-card">
          <p className="text-xs text-muted-foreground">Version</p>
          <p className="mt-1 text-sm font-medium">{status?.openapi_summary?.version || '-'}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="surface-card xl:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Endpoint Explorer</h2>
            <span className="text-xs text-muted-foreground">{filteredEndpoints.length} shown</span>
          </div>
          <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="md:col-span-3 rounded-lg border px-3 py-2 text-sm"
              placeholder="Search path, summary, operation id"
            />
            <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="md:col-span-2 rounded-lg border px-3 py-2 text-sm">
              <option value="all">All tags</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>
          <div className="max-h-[56vh] space-y-2 overflow-auto pr-1">
            {statusLoading ? (
              <div className="rounded-lg border px-3 py-4 text-sm text-muted-foreground">Loading docs endpoints...</div>
            ) : filteredEndpoints.length === 0 ? (
              <div className="rounded-lg border px-3 py-4 text-sm text-muted-foreground">No endpoints matched your filter.</div>
            ) : (
              filteredEndpoints.map((ep) => (
                <button
                  key={`${ep.method}:${ep.path}:${ep.operationId}`}
                  onClick={() => applyEndpoint(ep)}
                  className="w-full rounded-lg border px-3 py-3 text-left transition-colors hover:bg-muted"
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${methodBadgeClass(ep.method)}`}>{ep.method}</span>
                    <code className="truncate text-xs">{ep.path}</code>
                  </div>
                  <p className="text-xs text-muted-foreground">{ep.summary || ep.operationId || '-'}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">tag: {ep.tag}</p>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="surface-card space-y-4 xl:col-span-7">
          <h2 className="text-lg font-semibold">Request Composer</h2>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-6">
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded-lg border px-3 py-2 text-sm md:col-span-1">
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              className="rounded-lg border px-3 py-2 text-sm md:col-span-5"
              placeholder="/api/v1/flows"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 text-xs font-medium text-muted-foreground">Headers (JSON object)</div>
              <textarea
                value={headersText}
                onChange={(e) => setHeadersText(e.target.value)}
                rows={8}
                className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                placeholder='{"Content-Type":"application/json"}'
              />
            </div>
            <div>
              <div className="mb-1 text-xs font-medium text-muted-foreground">Body (for non-GET)</div>
              <textarea
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                rows={8}
                className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                placeholder='{"input_value":"hello"}'
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void runTest()}
              disabled={requestRunning}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send Request
            </button>
            <button onClick={() => void copyCurl()} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted">
              <Copy className="h-4 w-4" />
              {copiedCurl ? 'Copied' : 'Copy cURL'}
            </button>
            {requestError ? <span className="text-sm text-red-700">{requestError}</span> : null}
          </div>

          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">cURL preview</p>
            <pre className="overflow-x-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">{curlText}</pre>
          </div>

          {requestResult ? (
            <div className="rounded-lg border bg-slate-950 p-4 text-xs text-slate-100">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span>Status: {requestResult.response.status_code}</span>
                <span className={requestResult.response.ok ? 'text-green-300' : 'text-red-300'}>
                  {requestResult.response.ok ? 'ok' : 'error'}
                </span>
                <span>Content-Type: {requestResult.response.content_type || '-'}</span>
              </div>
              <pre className="overflow-x-auto">{pretty(requestResult.response.json ?? requestResult.response.text ?? {})}</pre>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="surface-card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent Requests</h2>
            <button onClick={() => setHistory([])} className="rounded-lg border px-3 py-1.5 text-xs hover:bg-muted">
              Clear
            </button>
          </div>
          <div className="space-y-2">
            {history.length === 0 ? (
              <div className="rounded-lg border px-3 py-4 text-sm text-muted-foreground">No request history yet.</div>
            ) : (
              history.map((item) => (
                <div key={item.id} className="rounded-lg border px-3 py-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${methodBadgeClass(item.method)}`}>{item.method}</span>
                      <code className="text-xs">{item.path}</code>
                    </div>
                    <span className="text-xs text-muted-foreground">{new Date(item.testedAt).toLocaleString('ko-KR')}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      last status: {typeof item.statusCode === 'number' ? item.statusCode : '-'}
                    </span>
                    <button
                      onClick={() => {
                        setMethod(item.method)
                        setPath(item.path)
                        setBodyText(item.bodyText)
                        setHeadersText(item.headersText)
                      }}
                      className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Reuse
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="surface-card space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            <h2 className="text-lg font-semibold">Live Snapshot & Sync Actions</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: 'Projects', value: snapshot?.projects_count ?? '-' },
              { label: 'Flows', value: snapshot?.flows_count ?? '-' },
              { label: 'Users', value: snapshot?.users_count ?? '-' },
              { label: 'API Keys', value: snapshot?.api_keys_count ?? '-' },
            ].map((it) => (
              <div key={it.label} className="rounded-lg border px-3 py-2">
                <p className="text-xs text-muted-foreground">{it.label}</p>
                <p className="mt-1 text-xl font-bold">{it.value}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void loadSnapshot()}
              disabled={snapshotLoading}
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${snapshotLoading ? 'animate-spin' : ''}`} />
              Refresh Snapshot
            </button>
            <button
              onClick={() => void runSyncAction('projects_dry')}
              disabled={syncBusy}
              className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
            >
              Dry-run Sync Projects/Flows
            </button>
            <button
              onClick={() => void runSyncAction('projects_real')}
              disabled={syncBusy}
              className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              Run Sync Projects/Flows
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={deactivateMissingUsers}
                onChange={(e) => setDeactivateMissingUsers(e.target.checked)}
              />
              Deactivate missing users
            </label>
            <button
              onClick={() => void runSyncAction('users_preview')}
              disabled={syncBusy}
              className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
            >
              Preview User Sync
            </button>
            <button
              onClick={() => void runSyncAction('users_real')}
              disabled={syncBusy}
              className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
            >
              Run User Sync
            </button>
          </div>

          {syncError ? <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{syncError}</div> : null}

          {syncResult ? (
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Sync response</p>
              <pre className="max-h-64 overflow-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">{pretty(syncResult)}</pre>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
