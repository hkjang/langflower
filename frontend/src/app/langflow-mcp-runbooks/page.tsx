'use client'

import { useEffect, useState } from 'react'
import { BookOpen, Play, RefreshCw } from 'lucide-react'
import { langflowMcpApi, projectsApi } from '@/lib/api'

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export default function LangflowMcpRunbooksPage() {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [projects, setProjects] = useState<any[]>([])
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([])
  const [result, setResult] = useState<any>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await projectsApi.listExternal()
      const list = Array.isArray(res.data) ? res.data : []
      setProjects(list)
      setSelectedProjectIds((prev) =>
        prev.length > 0 ? prev : list.slice(0, 2).map((p: any) => String(p.id || p.project_id || '')).filter(Boolean),
      )
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to load projects')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const runBootstrapRunbook = async () => {
    if (selectedProjectIds.length === 0) {
      setError('Select at least one project')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const steps: any[] = []

      const addFilesystem = await langflowMcpApi.addServer('filesystem', {
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-filesystem', 'D:/project/langflower'],
      })
      steps.push({ step: 'add filesystem server', data: addFilesystem.data })

      const addFetch = await langflowMcpApi.addServer('fetch', {
        command: 'uvx',
        args: ['mcp-server-fetch'],
      })
      steps.push({ step: 'add fetch server', data: addFetch.data })

      const installFilesystem = await langflowMcpApi.bulkInstallProjectServer({
        project_ids: selectedProjectIds,
        client: 'filesystem',
        transport: 'streamablehttp',
      })
      steps.push({ step: 'install filesystem to projects', data: installFilesystem.data })

      const installFetch = await langflowMcpApi.bulkInstallProjectServer({
        project_ids: selectedProjectIds,
        client: 'fetch',
        transport: 'streamablehttp',
      })
      steps.push({ step: 'install fetch to projects', data: installFetch.data })

      setResult({
        runbook: 'Bootstrap Dev MCP',
        project_ids: selectedProjectIds,
        steps,
        completed_at: new Date().toISOString(),
      })
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Runbook failed')
    } finally {
      setBusy(false)
    }
  }

  const runHardResetRunbook = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const listRes = await langflowMcpApi.listServers()
      const list = Array.isArray(listRes.data?.response?.json) ? listRes.data.response.json : []
      const serverNames = list
        .map((s: any) => String(s?.name || s?.server_name || '').trim())
        .filter(Boolean)

      if (serverNames.length === 0) {
        setResult({
          runbook: 'Hard Reset MCP Registry',
          message: 'No servers found to delete',
          completed_at: new Date().toISOString(),
        })
        return
      }

      const deleteRes = await langflowMcpApi.bulkDeleteServers({ server_names: serverNames })
      setResult({
        runbook: 'Hard Reset MCP Registry',
        deleted_servers: serverNames,
        data: deleteRes.data,
        completed_at: new Date().toISOString(),
      })
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Runbook failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow MCP Runbooks</h1>
          <p className="mt-1 text-muted-foreground">Execute repeatable MCP setup workflows in one click.</p>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Reload
        </button>
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      <div className="surface-card space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5" />
          <h2 className="text-lg font-semibold">Project Targets</h2>
        </div>
        <div className="max-h-52 space-y-2 overflow-auto rounded-lg border p-3">
          {projects.map((p) => {
            const id = String(p.id || p.project_id || '')
            const name = String(p.name || p.project_name || id)
            const checked = selectedProjectIds.includes(id)
            return (
              <label key={id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    setSelectedProjectIds((prev) =>
                      e.target.checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id),
                    )
                  }
                />
                <span>{name}</span>
              </label>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="surface-card space-y-3">
          <h3 className="text-base font-semibold">Runbook: Bootstrap Dev MCP</h3>
          <p className="text-sm text-muted-foreground">
            Add `filesystem` + `fetch` servers, then bulk-install both into selected projects.
          </p>
          <button
            onClick={() => void runBootstrapRunbook()}
            disabled={busy || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            Run Bootstrap
          </button>
        </div>

        <div className="surface-card space-y-3">
          <h3 className="text-base font-semibold">Runbook: Hard Reset MCP Registry</h3>
          <p className="text-sm text-muted-foreground">
            Delete all currently registered MCP servers in one action.
          </p>
          <button
            onClick={() => void runHardResetRunbook()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-4 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            Run Hard Reset
          </button>
        </div>
      </div>

      <div className="surface-card">
        <h3 className="mb-2 text-sm font-semibold">Runbook Result</h3>
        <pre className="max-h-[460px] overflow-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">{pretty(result || {})}</pre>
      </div>
    </div>
  )
}
