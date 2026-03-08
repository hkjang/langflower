'use client'

import { useEffect, useMemo, useState } from 'react'
import { Layers, RefreshCw } from 'lucide-react'
import { langflowMcpApi, projectsApi } from '@/lib/api'

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export default function LangflowMcpBulkPage() {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [projects, setProjects] = useState<any[]>([])
  const [serverNames, setServerNames] = useState<string[]>([])

  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([])
  const [selectedServerNames, setSelectedServerNames] = useState<string[]>([])

  const [installClient, setInstallClient] = useState('filesystem')
  const [installTransport, setInstallTransport] = useState<'sse' | 'streamablehttp'>('streamablehttp')
  const [settingsText, setSettingsText] = useState('[\n  \n]')
  const [authSettingsText, setAuthSettingsText] = useState('')
  const [result, setResult] = useState<any>(null)

  const allProjectIds = useMemo(
    () => projects.map((p) => String(p.id || p.project_id || '')).filter(Boolean),
    [projects],
  )

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [projectsRes, serversRes] = await Promise.all([
        projectsApi.listExternal(),
        langflowMcpApi.listServers({ action_count: true }),
      ])
      const projectData = Array.isArray(projectsRes.data) ? projectsRes.data : []
      setProjects(projectData)
      const list = serversRes.data?.response?.json ?? serversRes.data
      const names = new Set<string>()
      if (Array.isArray(list)) {
        for (const item of list) {
          const name = item?.name || item?.server_name || item?.id
          if (typeof name === 'string' && name.trim()) names.add(name)
        }
      }
      setServerNames(Array.from(names).sort())
      setSelectedProjectIds((prev) => (prev.length > 0 ? prev : projectData.slice(0, 3).map((p: any) => String(p.id || p.project_id || '')).filter(Boolean)))
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to load bulk page data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const runBulkInstall = async () => {
    if (selectedProjectIds.length === 0) {
      setError('Select at least one project')
      return
    }
    if (!installClient.trim()) {
      setError('Client is required')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const res = await langflowMcpApi.bulkInstallProjectServer({
        project_ids: selectedProjectIds,
        client: installClient.trim(),
        transport: installTransport,
      })
      setResult(res.data)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Bulk install failed')
    } finally {
      setBusy(false)
    }
  }

  const runBulkSettings = async () => {
    if (selectedProjectIds.length === 0) {
      setError('Select at least one project')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const settings = JSON.parse(settingsText)
      const authSettings = authSettingsText.trim() ? JSON.parse(authSettingsText) : undefined
      const res = await langflowMcpApi.bulkUpdateProjectSettings({
        project_ids: selectedProjectIds,
        settings,
        auth_settings: authSettings,
      })
      setResult(res.data)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Bulk settings update failed')
    } finally {
      setBusy(false)
    }
  }

  const runBulkDeleteServers = async () => {
    if (selectedServerNames.length === 0) {
      setError('Select at least one server')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const res = await langflowMcpApi.bulkDeleteServers({
        server_names: selectedServerNames,
      })
      setResult(res.data)
      await load()
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Bulk delete failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow MCP Bulk Operations</h1>
          <p className="mt-1 text-muted-foreground">Operate many projects and servers in one action.</p>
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

      {loading ? (
        <div className="surface-card text-sm text-muted-foreground">Loading bulk operation data...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="surface-card space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5" />
                <h2 className="text-lg font-semibold">Target Projects</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setSelectedProjectIds(allProjectIds)} className="rounded border px-2 py-1 text-xs hover:bg-muted">
                  Select all
                </button>
                <button onClick={() => setSelectedProjectIds([])} className="rounded border px-2 py-1 text-xs hover:bg-muted">
                  Clear
                </button>
              </div>
              <div className="max-h-[280px] space-y-2 overflow-auto rounded-lg border p-3">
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

            <div className="surface-card space-y-3">
              <h2 className="text-lg font-semibold">Target Servers (for bulk delete)</h2>
              <div className="max-h-[280px] space-y-2 overflow-auto rounded-lg border p-3">
                {serverNames.map((name) => (
                  <label key={name} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedServerNames.includes(name)}
                      onChange={(e) =>
                        setSelectedServerNames((prev) =>
                          e.target.checked ? Array.from(new Set([...prev, name])) : prev.filter((x) => x !== name),
                        )
                      }
                    />
                    <span>{name}</span>
                  </label>
                ))}
                {serverNames.length === 0 ? <p className="text-xs text-muted-foreground">No servers found.</p> : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="surface-card space-y-3">
              <h3 className="text-base font-semibold">Bulk Install Server To Projects</h3>
              <input
                value={installClient}
                onChange={(e) => setInstallClient(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                placeholder="client/server name"
              />
              <select
                value={installTransport}
                onChange={(e) => setInstallTransport(e.target.value as 'sse' | 'streamablehttp')}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              >
                <option value="streamablehttp">streamablehttp</option>
                <option value="sse">sse</option>
              </select>
              <button
                onClick={() => void runBulkInstall()}
                disabled={busy}
                className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                Run Bulk Install
              </button>
            </div>

            <div className="surface-card space-y-3">
              <h3 className="text-base font-semibold">Bulk Update Project Settings</h3>
              <textarea
                value={settingsText}
                onChange={(e) => setSettingsText(e.target.value)}
                rows={6}
                className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                placeholder='[{"id":"uuid","mcp_enabled":true}]'
              />
              <textarea
                value={authSettingsText}
                onChange={(e) => setAuthSettingsText(e.target.value)}
                rows={4}
                className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                placeholder='{"token":"..."} (optional)'
              />
              <button
                onClick={() => void runBulkSettings()}
                disabled={busy}
                className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                Run Bulk Settings Update
              </button>
            </div>

            <div className="surface-card space-y-3">
              <h3 className="text-base font-semibold">Bulk Delete Servers</h3>
              <p className="text-xs text-muted-foreground">Deletes selected server names from MCP registry.</p>
              <button
                onClick={() => void runBulkDeleteServers()}
                disabled={busy}
                className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Run Bulk Delete
              </button>
            </div>
          </div>

          <div className="surface-card">
            <h3 className="mb-2 text-sm font-semibold">Bulk Result</h3>
            <pre className="max-h-[420px] overflow-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">{pretty(result || {})}</pre>
          </div>
        </>
      )}
    </div>
  )
}
