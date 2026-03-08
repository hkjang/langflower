'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ExternalLink, RefreshCw, Server, Trash2, Wrench } from 'lucide-react'
import { langflowMcpApi, projectsApi } from '@/lib/api'

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function asArray(value: unknown): any[] {
  if (Array.isArray(value)) return value
  if (value && typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>)
    if (keys.length === 1 && Array.isArray((value as any)[keys[0]])) {
      return (value as any)[keys[0]]
    }
  }
  return []
}

export default function LangflowMcpPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [servers, setServers] = useState<any[]>([])
  const [projects, setProjects] = useState<any[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [projectTools, setProjectTools] = useState<any>(null)
  const [installedServers, setInstalledServers] = useState<any>(null)
  const [composerUrl, setComposerUrl] = useState<string | null>(null)

  const [serverName, setServerName] = useState('')
  const [serverConfigText, setServerConfigText] = useState('{\n  \n}')
  const [serverBusy, setServerBusy] = useState(false)

  const [installClient, setInstallClient] = useState('')
  const [installTransport, setInstallTransport] = useState<'sse' | 'streamablehttp'>('streamablehttp')
  const [projectBusy, setProjectBusy] = useState(false)

  const [settingsText, setSettingsText] = useState('{\n  "settings": []\n}')
  const [lastResult, setLastResult] = useState<any>(null)
  const serverPresets = useMemo(
    () => [
      {
        label: 'filesystem',
        name: 'filesystem',
        config: '{\n  "command": "npx",\n  "args": ["-y", "@modelcontextprotocol/server-filesystem", "D:/project/langflower"]\n}',
      },
      {
        label: 'fetch',
        name: 'fetch',
        config: '{\n  "command": "uvx",\n  "args": ["mcp-server-fetch"]\n}',
      },
      {
        label: 'github',
        name: 'github',
        config: '{\n  "command": "npx",\n  "args": ["-y", "@modelcontextprotocol/server-github"],\n  "env": {\n    "GITHUB_PERSONAL_ACCESS_TOKEN": "<token>"\n  }\n}',
      },
    ],
    [],
  )

  const loadAll = async (showRefresh = false) => {
    if (showRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const [serversRes, projectsRes] = await Promise.all([
        langflowMcpApi.listServers({ action_count: true }),
        projectsApi.listExternal(),
      ])
      const serversData = serversRes.data?.response?.json ?? serversRes.data
      const projectsData = projectsRes.data
      setServers(asArray(serversData))
      setProjects(Array.isArray(projectsData) ? projectsData : [])

      const defaultProjectId =
        selectedProjectId ||
        (Array.isArray(projectsData) && projectsData.length > 0
          ? String(projectsData[0].id || projectsData[0].project_id || '')
          : '')
      setSelectedProjectId(defaultProjectId)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to load MCP manager')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadProjectMcp = async (projectId: string) => {
    if (!projectId) return
    setProjectBusy(true)
    setError(null)
    try {
      const [toolsRes, installedRes, composerRes] = await Promise.all([
        langflowMcpApi.listProjectTools(projectId),
        langflowMcpApi.getProjectInstalledServers(projectId),
        langflowMcpApi.getProjectComposerUrl(projectId),
      ])
      setProjectTools(toolsRes.data?.response?.json ?? toolsRes.data)
      setInstalledServers(installedRes.data?.response?.json ?? installedRes.data)
      const composer = composerRes.data?.response?.json ?? composerRes.data
      const urlCandidate = composer?.url || composer?.composer_url || composer?.response?.url || null
      setComposerUrl(typeof urlCandidate === 'string' ? urlCandidate : null)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to load project MCP data')
      setProjectTools(null)
      setInstalledServers(null)
      setComposerUrl(null)
    } finally {
      setProjectBusy(false)
    }
  }

  useEffect(() => {
    if (selectedProjectId) {
      void loadProjectMcp(selectedProjectId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId])

  const serverNames = useMemo(() => {
    const names: string[] = []
    for (const item of servers) {
      const name = item?.name || item?.server_name || item?.id
      if (typeof name === 'string' && name.trim()) names.push(name)
    }
    return Array.from(new Set(names)).sort()
  }, [servers])

  const runServerAction = async (mode: 'add' | 'update' | 'delete' | 'get') => {
    if (!serverName.trim()) {
      setError('Server name is required')
      return
    }
    setServerBusy(true)
    setError(null)
    setLastResult(null)
    try {
      if (mode === 'delete') {
        const res = await langflowMcpApi.deleteServer(serverName.trim())
        setLastResult(res.data)
      } else if (mode === 'get') {
        const res = await langflowMcpApi.getServer(serverName.trim())
        setLastResult(res.data)
      } else {
        const parsed = JSON.parse(serverConfigText)
        if (mode === 'add') {
          const res = await langflowMcpApi.addServer(serverName.trim(), parsed)
          setLastResult(res.data)
        } else {
          const res = await langflowMcpApi.updateServer(serverName.trim(), parsed)
          setLastResult(res.data)
        }
      }
      await loadAll(true)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || `Failed to ${mode} MCP server`)
    } finally {
      setServerBusy(false)
    }
  }

  const installToProject = async () => {
    if (!selectedProjectId.trim()) {
      setError('Project id is required')
      return
    }
    if (!installClient.trim()) {
      setError('Client(server) name is required for installation')
      return
    }
    setProjectBusy(true)
    setError(null)
    setLastResult(null)
    try {
      const res = await langflowMcpApi.installProjectServer(selectedProjectId.trim(), {
        client: installClient.trim(),
        transport: installTransport,
      })
      setLastResult(res.data)
      await loadProjectMcp(selectedProjectId.trim())
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to install MCP server to project')
    } finally {
      setProjectBusy(false)
    }
  }

  const updateProjectSettings = async () => {
    if (!selectedProjectId.trim()) {
      setError('Project id is required')
      return
    }
    setProjectBusy(true)
    setError(null)
    setLastResult(null)
    try {
      const parsed = JSON.parse(settingsText)
      const res = await langflowMcpApi.updateProjectSettings(selectedProjectId.trim(), parsed)
      setLastResult(res.data)
      await loadProjectMcp(selectedProjectId.trim())
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to update MCP project settings')
    } finally {
      setProjectBusy(false)
    }
  }

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow MCP Manager</h1>
          <p className="mt-1 text-muted-foreground">Manage MCP servers and install/configure them per project.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/langflow-mcp-bulk" className="rounded-lg border px-4 py-2 text-sm hover:bg-muted">
            Open MCP Bulk Ops
          </Link>
          <button
            onClick={() => void loadAll(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{String(error)}</div> : null}

      {loading ? (
        <div className="surface-card text-sm text-muted-foreground">Loading MCP data...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="surface-card">
              <p className="text-xs text-muted-foreground">Registered servers</p>
              <p className="mt-1 text-2xl font-bold">{servers.length}</p>
            </div>
            <div className="surface-card">
              <p className="text-xs text-muted-foreground">Projects</p>
              <p className="mt-1 text-2xl font-bold">{projects.length}</p>
            </div>
            <div className="surface-card">
              <p className="text-xs text-muted-foreground">Selected project</p>
              <p className="mt-1 truncate text-sm font-medium">{selectedProjectId || '-'}</p>
            </div>
            <div className="surface-card">
              <p className="text-xs text-muted-foreground">Composer</p>
              {composerUrl ? (
                <a href={composerUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-primary hover:underline">
                  Open <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Not available</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="surface-card space-y-3">
              <div className="flex items-center gap-2">
                <Server className="h-5 w-5" />
                <h2 className="text-lg font-semibold">Server Registry</h2>
              </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Known server names</p>
              <div className="flex flex-wrap gap-2">
                  {serverNames.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No server names discovered</span>
                  ) : (
                    serverNames.map((name) => (
                      <button
                        key={name}
                        onClick={() => setServerName(name)}
                        className="rounded-full border px-2.5 py-1 text-xs hover:bg-white"
                      >
                        {name}
                      </button>
                    ))
                  )}
                </div>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Quick presets</p>
                <div className="flex flex-wrap gap-2">
                  {serverPresets.map((preset) => (
                    <button
                      key={preset.label}
                      onClick={() => {
                        setServerName(preset.name)
                        setServerConfigText(preset.config)
                      }}
                      className="rounded-full border px-2.5 py-1 text-xs hover:bg-white"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={serverName}
                onChange={(e) => setServerName(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
                placeholder="server_name"
              />
              <textarea
                value={serverConfigText}
                onChange={(e) => setServerConfigText(e.target.value)}
                rows={12}
                className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                placeholder='{"command":"npx","args":["-y","@modelcontextprotocol/server-filesystem","/workspace"]}'
              />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void runServerAction('get')}
                  disabled={serverBusy}
                  className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
                >
                  Get
                </button>
                <button
                  onClick={() => void runServerAction('add')}
                  disabled={serverBusy}
                  className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  Add
                </button>
                <button
                  onClick={() => void runServerAction('update')}
                  disabled={serverBusy}
                  className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
                >
                  Update
                </button>
                <button
                  onClick={() => void runServerAction('delete')}
                  disabled={serverBusy}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>

            <div className="surface-card space-y-3">
              <div className="flex items-center gap-2">
                <Wrench className="h-5 w-5" />
                <h2 className="text-lg font-semibold">Project MCP</h2>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  <option value="">Select project</option>
                  {projects.map((p) => {
                    const id = String(p.id || p.project_id || '')
                    const name = String(p.name || p.project_name || id)
                    return (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    )
                  })}
                </select>
                <button
                  onClick={() => void loadProjectMcp(selectedProjectId)}
                  disabled={!selectedProjectId || projectBusy}
                  className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
                >
                  Reload Project MCP
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                <input
                  type="text"
                  value={installClient}
                  onChange={(e) => setInstallClient(e.target.value)}
                  placeholder="client(server) name"
                  className="rounded-lg border px-3 py-2 text-sm md:col-span-2"
                />
                <select value={installTransport} onChange={(e) => setInstallTransport(e.target.value as any)} className="rounded-lg border px-3 py-2 text-sm">
                  <option value="streamablehttp">streamablehttp</option>
                  <option value="sse">sse</option>
                </select>
              </div>
              <button
                onClick={() => void installToProject()}
                disabled={!selectedProjectId || projectBusy}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                Install MCP Server To Project
              </button>

              <textarea
                value={settingsText}
                onChange={(e) => setSettingsText(e.target.value)}
                rows={10}
                className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
                placeholder='{"settings":[{"id":"uuid","mcp_enabled":true}]}'
              />
              <button
                onClick={() => void updateProjectSettings()}
                disabled={!selectedProjectId || projectBusy}
                className="rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                Update Project MCP Settings
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="surface-card xl:col-span-1">
              <h3 className="mb-2 text-sm font-semibold">Installed Servers (Project)</h3>
              <pre className="max-h-[360px] overflow-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">{pretty(installedServers || {})}</pre>
            </div>
            <div className="surface-card xl:col-span-1">
              <h3 className="mb-2 text-sm font-semibold">Project Tools</h3>
              <pre className="max-h-[360px] overflow-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">{pretty(projectTools || {})}</pre>
            </div>
            <div className="surface-card xl:col-span-1">
              <h3 className="mb-2 text-sm font-semibold">Last API Result</h3>
              <pre className="max-h-[360px] overflow-auto rounded-lg border bg-slate-950 p-3 text-xs text-slate-100">{pretty(lastResult || {})}</pre>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
