'use client'

import { useEffect, useMemo, useState } from 'react'
import { RefreshCw, ShieldCheck } from 'lucide-react'
import { langflowMcpApi, projectsApi } from '@/lib/api'

interface ProjectCoverage {
  projectId: string
  projectName: string
  installedNames: string[]
  installedCount: number
  missingRequired: string[]
  error?: string
}

function parseNames(value: unknown): string[] {
  const out: string[] = []
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string') out.push(item)
      else if (item && typeof item === 'object') {
        const anyItem = item as any
        const name = anyItem.name || anyItem.server_name || anyItem.id
        if (typeof name === 'string') out.push(name)
      }
    }
    return Array.from(new Set(out))
  }
  if (value && typeof value === 'object') {
    return parseNames(Object.values(value as Record<string, unknown>))
  }
  return []
}

export default function LangflowMcpInsightsPage() {
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [requiredServersText, setRequiredServersText] = useState('filesystem\nfetch')
  const [projects, setProjects] = useState<any[]>([])
  const [rows, setRows] = useState<ProjectCoverage[]>([])

  const requiredServers = useMemo(
    () =>
      requiredServersText
        .split('\n')
        .map((v) => v.trim())
        .filter(Boolean),
    [requiredServersText],
  )

  const loadProjects = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await projectsApi.listExternal()
      setProjects(Array.isArray(res.data) ? res.data : [])
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Failed to load projects')
      setProjects([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadProjects()
  }, [])

  const scan = async () => {
    setScanning(true)
    setError(null)
    const nextRows: ProjectCoverage[] = []
    try {
      for (const p of projects) {
        const projectId = String(p.id || p.project_id || '')
        const projectName = String(p.name || p.project_name || projectId)
        if (!projectId) continue
        try {
          const res = await langflowMcpApi.getProjectInstalledServers(projectId)
          const data = res.data?.response?.json ?? res.data
          const installedNames = parseNames(data)
          nextRows.push({
            projectId,
            projectName,
            installedNames,
            installedCount: installedNames.length,
            missingRequired: requiredServers.filter((name) => !installedNames.includes(name)),
          })
        } catch (inner: any) {
          nextRows.push({
            projectId,
            projectName,
            installedNames: [],
            installedCount: 0,
            missingRequired: requiredServers,
            error: inner?.response?.data?.detail || inner?.message || 'Failed',
          })
        }
      }
      setRows(nextRows)
    } catch (e: any) {
      setError(e?.message || 'Scan failed')
    } finally {
      setScanning(false)
    }
  }

  const okCount = rows.filter((r) => r.missingRequired.length === 0 && !r.error).length
  const warnCount = rows.filter((r) => r.missingRequired.length > 0 || r.error).length

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow MCP Insights</h1>
          <p className="mt-1 text-muted-foreground">Scan project-by-project MCP coverage and missing required servers.</p>
        </div>
        <button
          onClick={() => void loadProjects()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Reload Projects
        </button>
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="surface-card">
          <p className="text-xs text-muted-foreground">Projects</p>
          <p className="mt-1 text-2xl font-bold">{projects.length}</p>
        </div>
        <div className="surface-card">
          <p className="text-xs text-muted-foreground">Coverage OK</p>
          <p className="mt-1 text-2xl font-bold text-green-700">{okCount}</p>
        </div>
        <div className="surface-card">
          <p className="text-xs text-muted-foreground">Need Attention</p>
          <p className="mt-1 text-2xl font-bold text-yellow-700">{warnCount}</p>
        </div>
      </div>

      <div className="surface-card space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5" />
          <h2 className="text-lg font-semibold">Required MCP Servers</h2>
        </div>
        <p className="text-xs text-muted-foreground">One server name per line. Coverage is checked against this list.</p>
        <textarea
          value={requiredServersText}
          onChange={(e) => setRequiredServersText(e.target.value)}
          rows={5}
          className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
        />
        <button
          onClick={() => void scan()}
          disabled={loading || scanning || projects.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`} />
          Run Coverage Scan
        </button>
      </div>

      <div className="surface-card p-0">
        <div className="border-b p-4">
          <h2 className="text-lg font-semibold">Project Coverage Table</h2>
        </div>
        <div className="data-table-wrap">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium">Project</th>
                <th className="px-4 py-3 text-left text-sm font-medium">Installed</th>
                <th className="px-4 py-3 text-left text-sm font-medium">Missing Required</th>
                <th className="px-4 py-3 text-left text-sm font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.projectId} className="border-t">
                  <td className="px-4 py-3 text-sm">
                    <p className="font-medium">{row.projectName}</p>
                    <p className="text-xs text-muted-foreground">{row.projectId}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <p>{row.installedCount}</p>
                    <p className="text-xs text-muted-foreground">{row.installedNames.join(', ') || '-'}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.missingRequired.length === 0 ? (
                      <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">none</span>
                    ) : (
                      <span className="text-xs text-yellow-800">{row.missingRequired.join(', ')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {row.error ? (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">error</span>
                    ) : row.missingRequired.length === 0 ? (
                      <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">ok</span>
                    ) : (
                      <span className="rounded bg-yellow-100 px-2 py-0.5 text-xs text-yellow-700">needs setup</span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-sm text-muted-foreground">
                    Run coverage scan to populate results.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
