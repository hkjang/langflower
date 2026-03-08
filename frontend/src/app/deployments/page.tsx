'use client'

import { useState, useEffect } from 'react'
import { Rocket, Clock, CheckCircle, XCircle, RotateCcw, Play, Plus, X, GitBranch } from 'lucide-react'
import { deploymentsApi, flowsApi, versionsApi, projectsApi } from '@/lib/api'

interface Deployment {
  id: string
  flow_id: string
  flow_version_id: string
  project_id: string
  environment: string
  status: string
  is_active: boolean
  deployed_at: string | null
  deployed_by: string | null
  created_at: string
}

interface 플로우 {
  id: string
  name: string
}

interface 플로우Version {
  id: string
  version_number: number
  version_type: string
}

interface 프로젝트 {
  id: string
  name: string
}

export default function DeploymentsPage() {
  const [deployments, setDeployments] = useState<Deployment[]>([])
  const [flows, set플로우] = useState<플로우[]>([])
  const [versions, setVersions] = useState<플로우Version[]>([])
  const [projects, set프로젝트s] = useState<프로젝트[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [filter, setFilter] = useState<string>('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [selected플로우, setSelected플로우] = useState('')
  const [selectedVersion, setSelectedVersion] = useState('')
  const [selected프로젝트, setSelected프로젝트] = useState('')
  const [selectedEnvironment, setSelectedEnvironment] = useState('dev')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    loadDeployments()
    load플로우()
    load프로젝트s()
  }, [])

  const load플로우 = async () => {
    try {
      const response = await flowsApi.list({ flow_kind: 'real' })
      set플로우(response.data)
      if (response.data.length > 0) {
        setSelected플로우(response.data[0].id)
      }
    } catch (error) {
      console.error('실패 to load flows:', error)
      setErrorMessage('플로우 목록을 불러오지 못했습니다.')
    }
  }

  const load프로젝트s = async () => {
    try {
      const response = await projectsApi.list()
      set프로젝트s(response.data)
      if (response.data.length > 0) {
        setSelected프로젝트(response.data[0].id)
      }
    } catch (error) {
      console.error('실패 to load projects:', error)
      setErrorMessage('프로젝트 목록을 불러오지 못했습니다.')
    }
  }

  const loadVersions = async (flowId: string) => {
    try {
      const response = await versionsApi.list(flowId)
      const released = response.data.filter((v: 플로우Version) => v.version_type === 'release')
      setVersions(released)
      if (released.length > 0) {
        setSelectedVersion(released[0].id)
      } else {
        setVersions(response.data)
        if (response.data.length > 0) {
          setSelectedVersion(response.data[0].id)
        }
      }
    } catch (error) {
      console.error('실패 to load versions:', error)
    }
  }

  useEffect(() => {
    if (selected플로우) {
      loadVersions(selected플로우)
    }
  }, [selected플로우])

  const handleCreateDeployment = async () => {
    if (!selected플로우 || !selectedVersion || !selected프로젝트) return
    setCreating(true)
    setErrorMessage(null)
    try {
      await deploymentsApi.create({
        flow_id: selected플로우,
        flow_version_id: selectedVersion,
        project_id: selected프로젝트,
        environment: selectedEnvironment
      })
      setShowCreateModal(false)
      loadDeployments()
      setSelected플로우('')
      setSelectedVersion('')
      setSelected프로젝트('')
      setSelectedEnvironment('dev')
    } catch (error) {
      console.error('실패 to create deployment:', error)
      setErrorMessage('배포 생성에 실패했습니다. 입력값과 서버 상태를 확인해주세요.')
    } finally {
      setCreating(false)
    }
  }

  const loadDeployments = async () => {
    try {
      const response = await deploymentsApi.list()
      setDeployments(response.data)
    } catch (error) {
      console.error('실패 to load deployments:', error)
      setErrorMessage('배포 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    setErrorMessage(null)
    await Promise.all([loadDeployments(), load플로우(), load프로젝트s()])
    setRefreshing(false)
  }

  const handle롤백 = async (id: string) => {
    if (!confirm('이 배포를 롤백하시겠습니까?')) return
    try {
      await deploymentsApi.rollback(id)
      loadDeployments()
    } catch (error) {
      console.error('실패 to rollback deployment:', error)
      setErrorMessage('롤백에 실패했습니다.')
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return <CheckCircle className="h-4 w-4 text-green-600" />
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-600" />
      case 'deploying':
        return <Clock className="h-4 w-4 text-yellow-600" />
      default:
        return <Clock className="h-4 w-4 text-gray-600" />
    }
  }

  const getStatusBadge = (status: string) => {
    const colors = {
      active: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800',
      deploying: 'bg-yellow-100 text-yellow-800',
      pending: 'bg-gray-100 text-gray-800',
      rolled_back: 'bg-gray-100 text-gray-800',
    }
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800'
  }

  const filteredDeployments = deployments.filter(d => 
    filter === 'all' || d.environment === filter
  )

  const envCounts = {
    all: deployments.length,
    prod: deployments.filter(d => d.environment === 'prod').length,
    stage: deployments.filter(d => d.environment === 'stage').length,
    dev: deployments.filter(d => d.environment === 'dev').length,
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">배포</h1>
          <p className="mt-1 text-muted-foreground">환경별 배포 상태를 확인하고 새 배포를 생성합니다.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
          >
            <RotateCcw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            새로고침
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            새 배포
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      <div className="surface-card flex flex-wrap gap-2 p-3">
        {(['all', 'prod', 'stage', 'dev'] as const).map((env) => (
          <button
            key={env}
            onClick={() => setFilter(env)}
            className={`px-4 py-2 rounded-lg ${
              filter === env
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted hover:bg-muted/80'
            }`}
          >
            {env === 'all' ? '전체' : env.toUpperCase()}
            <span className="ml-2 text-sm opacity-70">({envCounts[env]})</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-8">로딩 중...</div>
      ) : filteredDeployments.length === 0 ? (
        <div className="text-center py-8">
          <Rocket className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <p className="text-muted-foreground">배포가 없습니다</p>
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left font-medium">플로우 ID</th>
                <th className="px-4 py-3 text-left font-medium">환경</th>
                <th className="px-4 py-3 text-left font-medium">상태</th>
                <th className="px-4 py-3 text-left font-medium">버전</th>
                <th className="px-4 py-3 text-left font-medium">배포 일시</th>
                <th className="px-4 py-3 text-right font-medium">작업</th>
              </tr>
            </thead>
            <tbody>
              {filteredDeployments.map((deployment) => (
                <tr key={deployment.id} className="border-t hover:bg-muted/50">
                  <td className="px-4 py-3 font-mono text-sm">
                    {deployment.flow_id.slice(0, 8)}...
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      deployment.environment === 'prod' 
                        ? 'bg-red-100 text-red-800'
                        : deployment.environment === 'stage'
                        ? 'bg-yellow-100 text-yellow-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}>
                      {deployment.environment.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {getStatusIcon(deployment.status)}
                      <span className={`px-2 py-1 rounded text-xs ${getStatusBadge(deployment.status)}`}>
                        {deployment.status}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-sm text-muted-foreground">
                    {deployment.flow_version_id.slice(0, 8)}...
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {deployment.deployed_at 
                      ? new Date(deployment.deployed_at).toLocaleString('ko-KR')
                      : '-'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button 
                        className="rounded border px-2 py-1 text-xs hover:bg-muted"
                        title="상세 보기"
                      >
                        <Play className="inline h-3.5 w-3.5" /> 상세
                      </button>
                      {deployment.status === 'active' && (
                        <button
                          onClick={() => handle롤백(deployment.id)}
                          className="rounded border px-2 py-1 text-xs hover:bg-muted"
                          title="롤백"
                        >
                          <RotateCcw className="inline h-3.5 w-3.5" /> 롤백
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">배포 만들기</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 hover:bg-muted rounded"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">프로젝트</label>
                <select
                  value={selected프로젝트}
                  onChange={(e) => setSelected프로젝트(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                >
                  <option value="">프로젝트 선택</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1">플로우</label>
                <select
                  value={selected플로우}
                  onChange={(e) => setSelected플로우(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                >
                  <option value="">플로우 선택</option>
                  {flows.map((flow) => (
                    <option key={flow.id} value={flow.id}>
                      {flow.name}
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1">버전</label>
                <select
                  value={selectedVersion}
                  onChange={(e) => setSelectedVersion(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                  disabled={!selected플로우 || versions.length === 0}
                >
                  <option value="">버전 선택</option>
                  {versions.map((version) => (
                    <option key={version.id} value={version.id}>
                      v{version.version_number} ({version.version_type})
                    </option>
                  ))}
                </select>
                {selected플로우 && versions.length === 0 && (
                  <p className="text-xs text-yellow-600 mt-1">
                    이 플로우에 릴리스된 버전이 없습니다
                  </p>
                )}
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-1">환경</label>
                <select
                  value={selectedEnvironment}
                  onChange={(e) => setSelectedEnvironment(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                >
                  <option value="dev">개발</option>
                  <option value="stage">스테이징</option>
                  <option value="prod">운영</option>
                </select>
              </div>
              
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border rounded-lg"
                >
                  취소
                </button>
                <button
                  onClick={handleCreateDeployment}
                  disabled={!selected플로우 || !selectedVersion || !selected프로젝트 || creating}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  {creating ? '생성 중...' : '배포 생성'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}




