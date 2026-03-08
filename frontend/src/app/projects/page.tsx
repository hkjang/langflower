'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, FolderKanban, ExternalLink, RefreshCw } from 'lucide-react'
import { flowsApi, projectsApi } from '@/lib/api'

interface ExternalProject {
  id: string
  name: string
  description: string | null
  flow_count?: number
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ExternalProject[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [refreshingLive, setRefreshingLive] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    loadProjects()
  }, [])

  const loadProjects = async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const response = await projectsApi.listExternal()
      setProjects(Array.isArray(response.data) ? response.data : [])
    } catch (error) {
      console.error('Failed to load Langflow projects:', error)
      setProjects([])
      setErrorMessage('프로젝트 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const handleSync = async () => {
    setSyncing(true)
    setSyncMessage(null)
    setErrorMessage(null)
    try {
      const response = await flowsApi.syncLangflow()
      const p = response.data?.projects || {}
      const f = response.data?.flows || {}
      setSyncMessage(`동기화 완료 - 프로젝트 +${p.created || 0} / 수정 ${p.updated || 0}, 플로우 +${f.created || 0} / 수정 ${f.updated || 0}`)
      await loadProjects()
    } catch (error) {
      console.error('Failed to sync Langflow data:', error)
      setSyncMessage('동기화 실패: 권한 또는 서버 상태를 확인해주세요.')
      setErrorMessage('동기화에 실패했습니다. 잠시 후 다시 시도해주세요.')
    } finally {
      setSyncing(false)
    }
  }

  const handleRefreshLive = async () => {
    setRefreshingLive(true)
    await loadProjects()
    setRefreshingLive(false)
  }

  const filteredProjects = useMemo(() => {
    const q = searchTerm.toLowerCase().trim()
    if (!q) return projects
    return projects.filter((p) => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q))
  }, [projects, searchTerm])

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">프로젝트 (Langflow)</h1>
          <p className="mt-1 text-muted-foreground">Langflow 폴더 기준으로 프로젝트를 표시합니다.</p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      <div className="surface-card flex flex-wrap items-center gap-3 p-4">
        <button
          onClick={handleRefreshLive}
          disabled={refreshingLive}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshingLive ? 'animate-spin' : ''}`} />
          {refreshingLive ? '실시간 조회 중...' : '실시간 조회 갱신'}
        </button>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? '동기화 중...' : '내부 DB 동기화'}
        </button>
        {syncMessage && <p className="text-sm text-muted-foreground">{syncMessage}</p>}
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="프로젝트 검색..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full rounded-lg border py-2 pl-10 pr-4"
        />
      </div>

      {loading ? (
        <div className="py-8 text-center text-muted-foreground">불러오는 중...</div>
      ) : filteredProjects.length === 0 ? (
        <div className="py-10 text-center">
          <FolderKanban className="mx-auto mb-3 h-12 w-12 text-muted-foreground" />
          <p className="text-muted-foreground">표시할 프로젝트가 없습니다.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => (
            <div key={project.id} className="surface-card p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <FolderKanban className="mt-0.5 h-5 w-5 text-primary" />
                  <div>
                    <h3 className="font-semibold">{project.name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{project.description || '설명 없음'}</p>
                  </div>
                </div>
              </div>

              <div className="mb-4 text-xs text-muted-foreground">
                플로우 수: {project.flow_count ?? 0}
              </div>

              <Link
                href={`/flows?project_id=${project.id}`}
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                플로우 보기
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
