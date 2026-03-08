'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ExternalLink, RefreshCw, Send } from 'lucide-react'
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

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export default function LangflowApiDocsPage() {
  const [status, setStatus] = useState<DocsStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [method, setMethod] = useState('GET')
  const [path, setPath] = useState('/health')
  const [body, setBody] = useState('{\n  "input_value": "hello"\n}')
  const [running, setRunning] = useState(false)
  const [testError, setTestError] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<TestResponse | null>(null)

  const loadStatus = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await langflowOpsApi.docsStatus()
      setStatus(res.data as DocsStatus)
    } catch (e: any) {
      setError(e?.response?.data?.detail || 'Failed to inspect Langflow docs status.')
      setStatus(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadStatus()
  }, [])

  const preferredDocsPath = useMemo(() => {
    if (!status) return '/docs'
    if (status.docs_ui_urls?.includes('/docs')) return '/docs'
    if (status.docs_ui_urls?.length) return status.docs_ui_urls[0]
    return '/docs'
  }, [status])

  const docsUrl = useMemo(() => {
    if (!status?.api_base_url) return ''
    return `${status.api_base_url}${preferredDocsPath}`
  }, [status, preferredDocsPath])

  const runTest = async () => {
    setRunning(true)
    setTestError(null)
    try {
      let parsedBody: unknown = undefined
      if (method !== 'GET' && method !== 'HEAD' && body.trim()) {
        parsedBody = JSON.parse(body)
      }
      const res = await langflowOpsApi.testDocsEndpoint({
        method,
        path,
        body: parsedBody,
      })
      setTestResult(res.data as TestResponse)
    } catch (e: any) {
      setTestError(e?.response?.data?.detail || e?.message || 'Request failed')
      setTestResult(null)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow REST API Docs</h1>
          <p className="mt-1 text-muted-foreground">Swagger docs first, fallback endpoint docs if unavailable.</p>
        </div>
        <button
          onClick={() => void loadStatus()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <Link href="/langflow-control" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted">
          Open Control Center
        </Link>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {loading ? (
        <div className="surface-card text-sm text-muted-foreground">Loading docs status...</div>
      ) : (
        <>
          {status && (
            <div className="surface-card grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">API Base</p>
                <p className="break-all text-sm font-medium">{status.api_base_url}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Swagger</p>
                <p className="text-sm font-medium">{status.swagger_available ? 'Available' : 'Not found'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">OpenAPI Paths</p>
                <p className="text-sm font-medium">{status.openapi_summary?.paths_count ?? 0}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">OpenAPI Version</p>
                <p className="text-sm font-medium">{status.openapi_summary?.version || '-'}</p>
              </div>
            </div>
          )}

          <div className="surface-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Swagger UI</h2>
              {docsUrl ? (
                <a
                  href={docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open {docsUrl}
                </a>
              ) : null}
            </div>
            {status?.docs_ui_available ? (
              <iframe src={docsUrl} className="h-[70vh] w-full rounded-lg border" title="Langflow Swagger Docs" />
            ) : (
              <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                Swagger UI was not detected from Langflow. Fallback endpoint docs are shown below.
              </div>
            )}
          </div>

          {!status?.docs_ui_available && (
            <div className="surface-card p-0">
              <div className="border-b p-4">
                <h2 className="text-lg font-semibold">Fallback Endpoints</h2>
              </div>
              <div className="data-table-wrap">
                <table className="w-full">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium">Method</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Path</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Description</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Detected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(status?.fallback_endpoints || []).map((ep) => (
                      <tr key={`${ep.method}-${ep.path}`} className="border-t">
                        <td className="px-4 py-3 text-sm font-semibold">{ep.method}</td>
                        <td className="px-4 py-3 text-xs font-mono">{ep.path}</td>
                        <td className="px-4 py-3 text-sm">{ep.description || '-'}</td>
                        <td className="px-4 py-3 text-sm">
                          {ep.detected || '-'} {typeof ep.status_code === 'number' ? `(${ep.status_code})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="surface-card space-y-4">
            <h2 className="text-lg font-semibold">API Tester</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <select value={method} onChange={(e) => setMethod(e.target.value)} className="rounded-lg border px-3 py-2 text-sm">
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
                className="md:col-span-4 rounded-lg border px-3 py-2 text-sm"
                placeholder="/api/v1/flows"
              />
            </div>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
              placeholder='{"key":"value"}'
            />
            <div className="flex items-center gap-2">
              <button
                onClick={() => void runTest()}
                disabled={running}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
              {testError ? <p className="text-sm text-red-700">{testError}</p> : null}
            </div>
            {testResult && (
              <div className="rounded-lg border bg-slate-950 p-4 text-xs text-slate-100">
                <p className="mb-2">
                  Status: {testResult.response.status_code} ({testResult.response.ok ? 'ok' : 'error'})
                </p>
                <pre className="overflow-x-auto">{pretty(testResult.response.json ?? testResult.response.text ?? {})}</pre>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
