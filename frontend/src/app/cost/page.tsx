'use client'

import { useState, useEffect } from 'react'
import { DollarSign, BarChart3, Settings, AlertTriangle, CheckCircle } from 'lucide-react'
import { costApi, projectsApi } from '@/lib/api'

interface UsageData {
  total_tokens: number
  total_requests: number
  total_cost: number
  by_project: Record<string, { tokens: number; requests: number; cost: number }>
  by_flow: Record<string, { tokens: number; requests: number; cost: number }>
}

interface Quota {
  monthly_tokens: number
  monthly_requests: number
  used_tokens: number
  used_requests: number
}

interface Project {
  id: string
  name: string
}

export default function CostPage() {
  const [usage, setUsage] = useState<UsageData | null>(null)
  const [quotas, setQuotas] = useState<Record<string, Quota>>({})
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProject, setSelectedProject] = useState('')
  const [loading, setLoading] = useState(true)
  const [showQuotaModal, setShowQuotaModal] = useState(false)
  const [quotaForm, setQuotaForm] = useState({ monthly_tokens: 1000000, monthly_requests: 10000 })
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      const [usageRes, quotasRes, projectsRes] = await Promise.all([
        costApi.getUsage(),
        costApi.getQuotas(),
        projectsApi.list()
      ])
      setUsage(usageRes.data)
      setQuotas(quotasRes.data)
      setProjects(projectsRes.data)
      if (projectsRes.data.length > 0) {
        setSelectedProject(projectsRes.data[0].id)
      }
    } catch (error) {
      console.error('Failed to load data:', error)
      setErrorMessage('비용/할당량 정보를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const handleSetQuota = async () => {
    if (!selectedProject) return
    setErrorMessage(null)
    try {
      await costApi.setQuota(selectedProject, quotaForm)
      setShowQuotaModal(false)
      loadData()
    } catch (error) {
      console.error('Failed to set quota:', error)
      setErrorMessage('할당량 저장에 실패했습니다.')
    }
  }

  const getQuotaPercentage = (quota: Quota) => {
    if (!quota || quota.monthly_tokens === 0) return 0
    return Math.round((quota.used_tokens / quota.monthly_tokens) * 100)
  }

  const getQuotaColor = (percentage: number) => {
    if (percentage >= 90) return 'bg-red-500'
    if (percentage >= 70) return 'bg-yellow-500'
    return 'bg-green-500'
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <DollarSign className="h-12 w-12 mx-auto text-muted-foreground animate-pulse" />
          <p className="mt-4 text-muted-foreground">로딩 중...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">비용 및 할당량</h1>
          <p className="text-muted-foreground mt-1">사용량 추적 및 할당량 관리</p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card p-6">
          <div className="flex items-center gap-3 mb-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <span className="text-sm text-muted-foreground">총 요청 수</span>
          </div>
          <p className="text-3xl font-bold">{usage?.total_requests.toLocaleString('ko-KR') || 0}</p>
        </div>

        <div className="surface-card p-6">
          <div className="flex items-center gap-3 mb-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <span className="text-sm text-muted-foreground">총 토큰</span>
          </div>
          <p className="text-3xl font-bold">{(usage?.total_tokens || 0).toLocaleString('ko-KR')}</p>
        </div>

        <div className="surface-card p-6">
          <div className="flex items-center gap-3 mb-2">
            <DollarSign className="h-5 w-5 text-green-600" />
            <span className="text-sm text-muted-foreground">총 비용</span>
          </div>
          <p className="text-3xl font-bold">${(usage?.total_cost || 0).toFixed(4)}</p>
        </div>
      </div>

      {/* Project Quotas */}
      <div className="surface-card p-0">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">프로젝트 할당량</h2>
          {selectedProject && (
            <button
              onClick={() => {
                const currentQuota = quotas[selectedProject]
                if (currentQuota) {
                  setQuotaForm({
                    monthly_tokens: currentQuota.monthly_tokens,
                    monthly_requests: currentQuota.monthly_requests
                  })
                }
                setShowQuotaModal(true)
              }}
              className="flex items-center gap-2 px-3 py-1.5 text-sm border rounded hover:bg-muted"
            >
              <Settings className="h-4 w-4" />
              할당량 설정
            </button>
          )}
        </div>

        <div className="p-4">
          <div className="mb-4">
            <label className="block text-sm font-medium mb-1">프로젝트 선택</label>
            <select
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg max-w-xs"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          {selectedProject && quotas[selectedProject] ? (
            <div className="space-y-4">
              {/* Token Quota */}
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span>토큰 사용량</span>
                  <span>
                    {quotas[selectedProject].used_tokens.toLocaleString('ko-KR')} / {quotas[selectedProject].monthly_tokens.toLocaleString('ko-KR')}
                  </span>
                </div>
                <div className="h-3 bg-muted rounded-full overflow-hidden">
                  <div
                    className={`h-full ${getQuotaColor(getQuotaPercentage(quotas[selectedProject]))} transition-all`}
                    style={{ width: `${Math.min(getQuotaPercentage(quotas[selectedProject]), 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground mt-1">
                  <span>{getQuotaPercentage(quotas[selectedProject])}% 사용</span>
                  {getQuotaPercentage(quotas[selectedProject]) >= 90 && (
                    <span className="flex items-center gap-1 text-red-600">
                      <AlertTriangle className="h-3 w-3" />
                      한도 근접
                    </span>
                  )}
                </div>
              </div>

              {/* Request Quota */}
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span>요청 사용량</span>
                  <span>
                    {quotas[selectedProject].used_requests.toLocaleString('ko-KR')} / {quotas[selectedProject].monthly_requests.toLocaleString('ko-KR')}
                  </span>
                </div>
                <div className="h-3 bg-muted rounded-full overflow-hidden">
                  <div
                    className={`h-full ${getQuotaColor(
                      quotas[selectedProject].monthly_requests > 0
                        ? Math.round((quotas[selectedProject].used_requests / quotas[selectedProject].monthly_requests) * 100)
                        : 0
                    )} transition-all`}
                    style={{
                      width: `${
                        quotas[selectedProject].monthly_requests > 0
                          ? Math.min(
                              Math.round(
                                (quotas[selectedProject].used_requests / quotas[selectedProject].monthly_requests) * 100
                              ),
                              100
                            )
                          : 0
                      }%`
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <CheckCircle className="h-8 w-8 mx-auto mb-2 text-green-600" />
              <p>이 프로젝트에 할당량이 설정되지 않았습니다</p>
              <button
                onClick={() => setShowQuotaModal(true)}
                className="mt-2 text-primary hover:underline"
              >
                할당량 설정
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Usage by Project */}
      {usage?.by_project && Object.keys(usage.by_project).length > 0 && (
        <div className="surface-card p-0">
          <div className="p-4 border-b">
            <h2 className="text-lg font-semibold">프로젝트별 사용량</h2>
          </div>
          <div className="divide-y">
            {Object.entries(usage.by_project).map(([projectId, data]) => (
              <div key={projectId} className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-medium">{projectId.slice(0, 8)}...</p>
                  <p className="text-sm text-muted-foreground">
                    {data.requests.toLocaleString('ko-KR')} 요청
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-medium">{data.tokens.toLocaleString('ko-KR')} 토큰</p>
                  <p className="text-sm text-muted-foreground">${data.cost.toFixed(4)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Set Quota Modal */}
      {showQuotaModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">할당량 설정</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">월간 토큰 한도</label>
                <input
                  type="number"
                  value={quotaForm.monthly_tokens}
                  onChange={(e) => setQuotaForm({ ...quotaForm, monthly_tokens: parseInt(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">월간 요청 한도</label>
                <input
                  type="number"
                  value={quotaForm.monthly_requests}
                  onChange={(e) => setQuotaForm({ ...quotaForm, monthly_requests: parseInt(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowQuotaModal(false)}
                  className="px-4 py-2 border rounded-lg"
                >
                  취소
                </button>
                <button
                  onClick={handleSetQuota}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  할당량 저장
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
