'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowRight,
  Clock,
  FileText,
  FolderKanban,
  GitBranch,
  Plus,
  RefreshCw,
  Rocket,
  Server,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react'
import { systemApi } from '@/lib/api'

type Status = 'healthy' | 'degraded' | 'unhealthy' | 'unknown'

interface DashboardData {
  counts: {
    users: number
    projects: number
    flows: number
    active_deployments: number
  }
  deployments_by_env: {
    dev: number
    stage: number
    prod: number
  }
  recent_activity: Array<{
    id: string
    action: string
    resource_type: string
    resource_id: string
    user_id: string
    created_at: string
    changes?: unknown
    details?: unknown
  }>
  usage_summary: {
    total_tokens: number
    total_requests: number
    total_cost: number
  }
}

interface HealthComponent {
  status: Status
  error?: string
  detail?: string
  status_code?: number
  memory_percent?: number
}

interface HealthData {
  overall: Status
  database: HealthComponent
  langflow_api: HealthComponent
  system: HealthComponent
}

const EMPTY_DASHBOARD: DashboardData = {
  counts: { users: 0, projects: 0, flows: 0, active_deployments: 0 },
  deployments_by_env: { dev: 0, stage: 0, prod: 0 },
  recent_activity: [],
  usage_summary: { total_tokens: 0, total_requests: 0, total_cost: 0 },
}

const EMPTY_HEALTH: HealthData = {
  overall: 'unknown',
  database: { status: 'unknown' },
  langflow_api: { status: 'unknown' },
  system: { status: 'unknown' },
}

function toStatus(value: unknown): Status {
  if (value === 'healthy' || value === 'degraded' || value === 'unhealthy' || value === 'unknown') {
    return value
  }
  return 'unknown'
}

function normalizeDashboard(raw: any): DashboardData {
  const deployments = raw?.deployments_by_env ?? raw?.deployments_by_environment ?? {}
  return {
    counts: {
      users: Number(raw?.counts?.users ?? 0),
      projects: Number(raw?.counts?.projects ?? 0),
      flows: Number(raw?.counts?.flows ?? 0),
      active_deployments: Number(raw?.counts?.active_deployments ?? 0),
    },
    deployments_by_env: {
      dev: Number(deployments.dev ?? 0),
      stage: Number(deployments.stage ?? 0),
      prod: Number(deployments.prod ?? 0),
    },
    recent_activity: Array.isArray(raw?.recent_activity) ? raw.recent_activity : [],
    usage_summary: {
      total_tokens: Number(raw?.usage_summary?.total_tokens ?? 0),
      total_requests: Number(raw?.usage_summary?.total_requests ?? 0),
      total_cost: Number(raw?.usage_summary?.total_cost ?? 0),
    },
  }
}

function normalizeHealth(raw: any): HealthData {
  const source = raw?.components ? raw.components : raw
  return {
    overall: toStatus(raw?.overall ?? raw?.status),
    database: {
      status: toStatus(source?.database?.status),
      error: source?.database?.error,
      detail: source?.database?.detail,
    },
    langflow_api: {
      status: toStatus(source?.langflow_api?.status),
      error: source?.langflow_api?.error,
      detail: source?.langflow_api?.detail,
      status_code: source?.langflow_api?.status_code,
    },
    system: {
      status: toStatus(source?.system?.status),
      error: source?.system?.error,
      detail: source?.system?.detail,
      memory_percent: source?.system?.memory_percent,
    },
  }
}

export default function Home() {
  const [dashboard, setDashboard] = useState<DashboardData>(EMPTY_DASHBOARD)
  const [health, setHealth] = useState<HealthData>(EMPTY_HEALTH)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  useEffect(() => {
    void loadData()
  }, [])

  const loadData = async () => {
    try {
      const [dashRes, healthRes] = await Promise.allSettled([systemApi.dashboard(), systemApi.health()])

      if (dashRes.status === 'fulfilled') {
        setDashboard(normalizeDashboard(dashRes.value.data))
      }

      if (healthRes.status === 'fulfilled') {
        setHealth(normalizeHealth(healthRes.value.data))
      } else {
        setHealth((prev) => ({ ...prev, overall: 'unknown' }))
      }

      setLastUpdated(new Date())
    } catch (error) {
      console.error('Failed to load dashboard:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }

  const statusDot = (status: Status) => {
    const color =
      status === 'healthy' ? 'bg-green-500' : status === 'degraded' ? 'bg-yellow-500' : status === 'unknown' ? 'bg-slate-400' : 'bg-red-500'
    return <span className={`inline-block h-2.5 w-2.5 rounded-full ${color}`} />
  }

  const statusText = (status: Status) => {
    if (status === 'healthy') return '정상'
    if (status === 'degraded') return '주의'
    if (status === 'unhealthy') return '장애'
    return '확인 필요'
  }

  const overallBadgeClass = useMemo(() => {
    if (health.overall === 'healthy') return 'bg-green-50 text-green-700 border-green-200'
    if (health.overall === 'degraded') return 'bg-yellow-50 text-yellow-700 border-yellow-200'
    if (health.overall === 'unhealthy') return 'bg-red-50 text-red-700 border-red-200'
    return 'bg-slate-100 text-slate-700 border-slate-200'
  }, [health.overall])

  const formatNumber = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
    return n.toString()
  }

  const formatCost = (c: number) => `$${c.toFixed(2)}`

  const formatTime = (ts: string) => {
    const d = new Date(ts)
    const now = new Date()
    const diffMin = Math.floor((now.getTime() - d.getTime()) / 60000)

    if (diffMin < 1) return '방금 전'
    if (diffMin < 60) return `${diffMin}분 전`

    const diffHr = Math.floor(diffMin / 60)
    if (diffHr < 24) return `${diffHr}시간 전`

    return d.toLocaleDateString('ko-KR')
  }

  const envDeploys = dashboard.deployments_by_env
  const envTotal = envDeploys.dev + envDeploys.stage + envDeploys.prod

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">대시보드</h1>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="animate-pulse rounded-lg border p-6">
              <div className="mb-3 h-4 w-20 rounded bg-muted" />
              <div className="h-8 w-16 rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">대시보드</h1>
          <p className="mt-1 text-muted-foreground">Langflow 관리 서비스 운영 현황</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full border px-3 py-1 text-sm font-medium ${overallBadgeClass}`}>
            시스템 {statusText(health.overall)}
          </span>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 rounded-lg border px-4 py-2 transition-colors hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>
      </div>

      <div className="surface-card flex flex-wrap items-center gap-6">
        <span className="text-sm font-medium text-muted-foreground">시스템 상태</span>
        <div className="flex items-center gap-2">
          {statusDot(health.database.status)}
          <span className="text-sm">데이터베이스 ({statusText(health.database.status)})</span>
        </div>
        <div className="flex items-center gap-2">
          {statusDot(health.langflow_api.status)}
          <span className="text-sm">Langflow API ({statusText(health.langflow_api.status)})</span>
        </div>
        <div className="flex items-center gap-2">
          {statusDot(health.system.status)}
          <span className="text-sm">
            시스템 ({statusText(health.system.status)}
            {typeof health.system.memory_percent === 'number' ? ` / 메모리 ${health.system.memory_percent.toFixed(0)}%` : ''})
          </span>
        </div>
        {lastUpdated && (
          <span className="ml-auto text-xs text-muted-foreground">업데이트: {lastUpdated.toLocaleTimeString('ko-KR')}</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Link href="/admin/users" className="surface-card group p-6 transition-shadow hover:shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">전체 사용자</span>
            <Users className="h-5 w-5 text-blue-500" />
          </div>
          <p className="text-3xl font-bold">{dashboard.counts.users}</p>
          <p className="mt-1 text-xs text-muted-foreground transition-colors group-hover:text-primary">
            사용자 관리 <ArrowRight className="inline h-3 w-3" />
          </p>
        </Link>

        <Link href="/projects" className="surface-card group p-6 transition-shadow hover:shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">프로젝트</span>
            <FolderKanban className="h-5 w-5 text-purple-500" />
          </div>
          <p className="text-3xl font-bold">{dashboard.counts.projects}</p>
          <p className="mt-1 text-xs text-muted-foreground transition-colors group-hover:text-primary">
            프로젝트 보기 <ArrowRight className="inline h-3 w-3" />
          </p>
        </Link>

        <Link href="/flows" className="surface-card group p-6 transition-shadow hover:shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">플로우</span>
            <GitBranch className="h-5 w-5 text-green-500" />
          </div>
          <p className="text-3xl font-bold">{dashboard.counts.flows}</p>
          <p className="mt-1 text-xs text-muted-foreground transition-colors group-hover:text-primary">
            플로우 보기 <ArrowRight className="inline h-3 w-3" />
          </p>
        </Link>

        <Link href="/deployments" className="surface-card group p-6 transition-shadow hover:shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">활성 배포</span>
            <Rocket className="h-5 w-5 text-orange-500" />
          </div>
          <p className="text-3xl font-bold">{dashboard.counts.active_deployments}</p>
          <p className="mt-1 text-xs text-muted-foreground transition-colors group-hover:text-primary">
            배포 보기 <ArrowRight className="inline h-3 w-3" />
          </p>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="surface-card p-0">
          <div className="flex items-center justify-between border-b p-4">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-muted-foreground" />
              <h2 className="font-semibold">최근 활동</h2>
            </div>
            <Link href="/audit-logs" className="text-sm text-primary hover:underline">
              전체 보기
            </Link>
          </div>
          <div className="divide-y">
            {dashboard.recent_activity.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                <Clock className="mx-auto mb-2 h-8 w-8 opacity-50" />
                <p>최근 활동이 없습니다</p>
              </div>
            ) : (
              dashboard.recent_activity.slice(0, 8).map((item) => (
                <div key={item.id} className="flex items-center justify-between px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {item.action} <span className="text-muted-foreground">{item.resource_type}</span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{item.resource_id?.slice(0, 8)}...</p>
                  </div>
                  <span className="ml-4 whitespace-nowrap text-xs text-muted-foreground">{formatTime(item.created_at)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="surface-card p-0">
            <div className="flex items-center gap-2 border-b p-4">
              <TrendingUp className="h-5 w-5 text-muted-foreground" />
              <h2 className="font-semibold">사용량 요약</h2>
            </div>
            <div className="grid grid-cols-3 gap-4 p-4">
              <div className="rounded-lg bg-muted/30 p-3 text-center">
                <p className="text-2xl font-bold text-blue-600">{formatNumber(dashboard.usage_summary.total_tokens)}</p>
                <p className="mt-1 text-xs text-muted-foreground">총 토큰</p>
              </div>
              <div className="rounded-lg bg-muted/30 p-3 text-center">
                <p className="text-2xl font-bold text-green-600">{formatNumber(dashboard.usage_summary.total_requests)}</p>
                <p className="mt-1 text-xs text-muted-foreground">요청 수</p>
              </div>
              <div className="rounded-lg bg-muted/30 p-3 text-center">
                <p className="text-2xl font-bold text-orange-600">{formatCost(dashboard.usage_summary.total_cost)}</p>
                <p className="mt-1 text-xs text-muted-foreground">총 비용</p>
              </div>
            </div>
          </div>

          <div className="surface-card p-0">
            <div className="flex items-center gap-2 border-b p-4">
              <Server className="h-5 w-5 text-muted-foreground" />
              <h2 className="font-semibold">환경별 배포</h2>
            </div>
            <div className="grid grid-cols-3 gap-4 p-4">
              {[
                { key: 'dev', label: '개발', value: envDeploys.dev, color: 'bg-blue-500' },
                { key: 'stage', label: '스테이징', value: envDeploys.stage, color: 'bg-yellow-500' },
                { key: 'prod', label: '운영', value: envDeploys.prod, color: 'bg-green-500' },
              ].map((env) => (
                <div key={env.key} className="rounded-lg border p-3 text-center">
                  <p className="text-2xl font-bold">{env.value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{env.label}</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${env.color}`} style={{ width: `${Math.min((env.value / (envTotal || 1)) * 100, 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="surface-card p-4">
        <h2 className="mb-3 font-semibold">빠른 작업</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/admin/users"
            className="flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm text-blue-700 transition-colors hover:bg-blue-100"
          >
            <UserPlus className="h-4 w-4" />
            사용자 관리
          </Link>
          <Link
            href="/projects"
            className="flex items-center gap-2 rounded-lg bg-purple-50 px-4 py-2 text-sm text-purple-700 transition-colors hover:bg-purple-100"
          >
            <Plus className="h-4 w-4" />
            새 프로젝트
          </Link>
          <Link
            href="/audit-logs"
            className="flex items-center gap-2 rounded-lg bg-gray-50 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100"
          >
            <FileText className="h-4 w-4" />
            감사 로그
          </Link>
          <Link
            href="/cost"
            className="flex items-center gap-2 rounded-lg bg-green-50 px-4 py-2 text-sm text-green-700 transition-colors hover:bg-green-100"
          >
            <TrendingUp className="h-4 w-4" />
            비용 분석
          </Link>
        </div>
      </div>
    </div>
  )
}
