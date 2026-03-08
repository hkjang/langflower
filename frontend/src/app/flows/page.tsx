'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Search, GitBranch, CheckCircle, XCircle, RefreshCw, Copy, Send } from 'lucide-react'
import { flowsApi } from '@/lib/api'

interface Flow {
  id: string
  name: string
  description: string | null
  project_id: string
  project_name?: string | null
  owner_user_id?: string | null
  owner_email?: string | null
  owner_name?: string | null
  langflow_id: string | null
  flow_kind?: 'sample' | 'real'
  is_valid: boolean
  tags: string[]
  created_at: string
  updated_at: string
}

export default function FlowsPage() {
  const router = useRouter()
  const pathname = usePathname()
  const currentPath = pathname || '/flows'
  const searchParams = useSearchParams()
  const projectId = searchParams?.get('project_id') || undefined
  const ownerUserId = searchParams?.get('owner_user_id') || undefined
  const [ownerFilterInput, setOwnerFilterInput] = useState(ownerUserId || '')

  const [flows, setFlows] = useState<Flow[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [kindFilter, setKindFilter] = useState<'all' | 'real' | 'sample'>('all')
  const [syncing, setSyncing] = useState(false)
  const [refreshingLive, setRefreshingLive] = useState(false)
  const [duplicatingFlowId, setDuplicatingFlowId] = useState<string | null>(null)
  const [handoffFlowId, setHandoffFlowId] = useState<string | null>(null)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    loadFlows()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, ownerUserId])

  useEffect(() => {
    setOwnerFilterInput(ownerUserId || '')
  }, [ownerUserId])

  const loadFlows = async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const response = await flowsApi.list({
        project_id: projectId,
        owner_user_id: ownerUserId,
      })
      setFlows(Array.isArray(response.data) ? response.data : [])
    } catch (error) {
      console.error('Failed to load flows:', error)
      setFlows([])
      setErrorMessage('플로우 목록을 불러오지 못했습니다.')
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
      const f = response.data?.flows || {}
      setSyncMessage(`동기화 완료 - 플로우 +${f.created || 0} / 수정 ${f.updated || 0}`)
      await loadFlows()
    } catch (error) {
      console.error('Failed to sync Langflow flows:', error)
      setSyncMessage('동기화 실패: 권한 또는 서버 상태를 확인해주세요.')
      setErrorMessage('동기화에 실패했습니다. 잠시 후 다시 시도해주세요.')
    } finally {
      setSyncing(false)
    }
  }

  const handleRefreshLive = async () => {
    setRefreshingLive(true)
    await loadFlows()
    setRefreshingLive(false)
  }

  const handleDuplicate = async (flow: Flow) => {
    const targetUserInput = window.prompt('복제 대상 사용자 ID 또는 이메일(비우면 본인):', '')
    if (targetUserInput === null) {
      return
    }

    const handoffUserInput = window.prompt('복제 후 전달할 사용자 ID/이메일(선택):', '')
    if (handoffUserInput === null) {
      return
    }

    const handoffMessage = handoffUserInput
      ? window.prompt('전달 메시지(선택):', '') ?? ''
      : ''

    setDuplicatingFlowId(flow.id)
    setSyncMessage(null)
    setErrorMessage(null)
    try {
      await flowsApi.duplicate(flow.id, {
        project_id: flow.project_id,
        target_user_id: targetUserInput.trim() || undefined,
        handoff_to_user_id: handoffUserInput.trim() || undefined,
        handoff_message: handoffMessage || undefined,
      })
      setSyncMessage(`복제 완료: ${flow.name} (사용자 지정/전달 반영)`)
      await loadFlows()
    } catch (error) {
      console.error('Failed to duplicate flow:', error)
      setErrorMessage('플로우 복제에 실패했습니다. 잠시 후 다시 시도해주세요.')
    } finally {
      setDuplicatingFlowId(null)
    }
  }

  const handleHandoff = async (flow: Flow) => {
    const toUserInput = window.prompt('전달할 사용자 ID 또는 이메일:', '')
    if (!toUserInput) return
    const message = window.prompt('전달 메시지(선택):', '') || undefined

    setHandoffFlowId(flow.id)
    setSyncMessage(null)
    setErrorMessage(null)
    try {
      await flowsApi.handoff(flow.id, {
        to_user_id: toUserInput.trim(),
        message,
        access_level: 'editor',
      })
      setSyncMessage(`전달 완료: ${flow.name}`)
    } catch (error) {
      console.error('Failed to handoff flow:', error)
      setErrorMessage('플로우 전달에 실패했습니다. 사용자 정보와 권한을 확인해주세요.')
    } finally {
      setHandoffFlowId(null)
    }
  }

  const filteredFlows = useMemo(() => {
    const q = searchTerm.toLowerCase().trim()
    return flows.filter((flow) => {
      const flowKind = flow.flow_kind || 'real'
      const kindMatched = kindFilter === 'all' || flowKind === kindFilter
      if (!kindMatched) return false
      if (!q) return true
      return (
        flow.name.toLowerCase().includes(q) ||
        (flow.description || '').toLowerCase().includes(q) ||
        (flow.project_name || '').toLowerCase().includes(q) ||
        (flow.owner_name || '').toLowerCase().includes(q) ||
        (flow.owner_email || '').toLowerCase().includes(q)
      )
    })
  }, [flows, searchTerm, kindFilter])

  const applyOwnerFilter = () => {
    const params = new URLSearchParams(searchParams?.toString() || '')
    const value = ownerFilterInput.trim()
    if (value) {
      params.set('owner_user_id', value)
    } else {
      params.delete('owner_user_id')
    }
    const query = params.toString()
    router.replace(query ? `${currentPath}?${query}` : currentPath)
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">플로우</h1>
          <p className="mt-1 text-muted-foreground">
            {projectId ? `선택된 프로젝트(${projectId}) 기준 플로우` : '내부 DB 플로우 목록'}
            {ownerUserId ? ` / 소유자(${ownerUserId})` : ''}
          </p>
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
          {refreshingLive ? '조회 중...' : '목록 새로고침'}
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
      <div className="flex items-center gap-2">
        <button
          onClick={() => setKindFilter('all')}
          className={`rounded-lg border px-3 py-1.5 text-sm ${kindFilter === 'all' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
        >
          전체 ({flows.length})
        </button>
        <button
          onClick={() => setKindFilter('real')}
          className={`rounded-lg border px-3 py-1.5 text-sm ${kindFilter === 'real' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
        >
          실제 ({flows.filter((f) => (f.flow_kind || 'real') === 'real').length})
        </button>
        <button
          onClick={() => setKindFilter('sample')}
          className={`rounded-lg border px-3 py-1.5 text-sm ${kindFilter === 'sample' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
        >
          샘플 ({flows.filter((f) => f.flow_kind === 'sample').length})
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="플로우 검색..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full rounded-lg border py-2 pl-10 pr-4"
        />
      </div>

      <div className="flex max-w-3xl items-center gap-2">
        <input
          type="text"
          value={ownerFilterInput}
          onChange={(e) => setOwnerFilterInput(e.target.value)}
          placeholder="소유자 ID/이메일 필터"
          className="w-full rounded-lg border px-3 py-2 text-sm"
        />
        <button
          onClick={applyOwnerFilter}
          className="rounded-lg border px-3 py-2 text-sm hover:bg-muted"
        >
          적용
        </button>
        <button
          onClick={() => {
            setOwnerFilterInput('')
            const params = new URLSearchParams(searchParams?.toString() || '')
            params.delete('owner_user_id')
            const query = params.toString()
            router.replace(query ? `${currentPath}?${query}` : currentPath)
          }}
          className="rounded-lg border px-3 py-2 text-sm hover:bg-muted"
        >
          해제
        </button>
      </div>

      {loading ? (
        <div className="py-8 text-center text-muted-foreground">불러오는 중...</div>
      ) : filteredFlows.length === 0 ? (
        <div className="py-10 text-center">
          <GitBranch className="mx-auto mb-3 h-12 w-12 text-muted-foreground" />
          <p className="text-muted-foreground">표시할 플로우가 없습니다.</p>
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left font-medium">이름</th>
                <th className="px-4 py-3 text-left font-medium">설명</th>
                <th className="px-4 py-3 text-left font-medium">프로젝트</th>
                <th className="px-4 py-3 text-left font-medium">소유자</th>
                <th className="px-4 py-3 text-left font-medium">상태</th>
                <th className="px-4 py-3 text-left font-medium">구분</th>
                <th className="px-4 py-3 text-left font-medium">수정일</th>
                <th className="px-4 py-3 text-right font-medium">작업</th>
              </tr>
            </thead>
            <tbody>
              {filteredFlows.map((flow) => (
                <tr key={flow.id} className="border-t hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/flows/${flow.id}/viewer`}
                      className="font-medium text-primary hover:underline"
                      title="뷰어로 이동"
                    >
                      {flow.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{flow.description || '-'}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {flow.project_name || flow.project_id || '-'}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {flow.owner_name || flow.owner_email || flow.owner_user_id || '-'}
                  </td>
                  <td className="px-4 py-3">
                    {flow.is_valid ? (
                      <span className="flex items-center gap-1 text-green-600">
                        <CheckCircle className="h-4 w-4" />
                        유효
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-red-600">
                        <XCircle className="h-4 w-4" />
                        비정상
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {(flow.flow_kind || 'real') === 'sample' ? (
                      <span className="rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-800">샘플</span>
                    ) : (
                      <span className="rounded-full bg-blue-100 px-2 py-1 text-xs text-blue-800">실제</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {flow.updated_at ? new Date(flow.updated_at).toLocaleString() : '-'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/flows/${flow.id}/viewer`}
                        className="rounded border px-2 py-1 text-xs hover:bg-muted"
                      >
                        뷰어
                      </Link>
                      <Link
                        href={`/flows/${flow.id}/builder`}
                        className="rounded border px-2 py-1 text-xs hover:bg-muted"
                      >
                        빌더
                      </Link>
                      <button
                        onClick={() => handleDuplicate(flow)}
                        disabled={duplicatingFlowId === flow.id}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                      >
                        <Copy className="h-3 w-3" />
                        {duplicatingFlowId === flow.id ? '복제 중...' : '복제'}
                      </button>
                      <button
                        onClick={() => handleHandoff(flow)}
                        disabled={handoffFlowId === flow.id}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                      >
                        <Send className="h-3 w-3" />
                        {handoffFlowId === flow.id ? '전달 중...' : '전달'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
