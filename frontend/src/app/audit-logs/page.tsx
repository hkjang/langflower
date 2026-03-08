'use client'

import { useState, useEffect } from 'react'
import {
  FileText,
  Search,
  Download,
  User,
  Clock,
  ChevronDown,
  ChevronUp,
  Eye,
  Edit,
  Trash2,
  Key,
  Rocket,
  Settings,
  GitBranch,
  CheckCircle,
  XCircle,
  Plus
} from 'lucide-react'
import { auditLogsApi, projectsApi } from '@/lib/api'

interface AuditLog {
  id: string
  organization_id: string
  project_id: string | null
  user_id: string | null
  action: string
  resource_type: string
  resource_id: string | null
  details: object | null
  ip_address: string | null
  user_agent: string | null
  created_at: string
}

interface 프로젝트 {
  id: string
  name: string
}

const actionIcons: Record<string, any> = {
  'create': Plus,
  'read': Eye,
  'update': Edit,
  'delete': Trash2,
  'login': Key,
  'deploy': Rocket,
  'settings': Settings,
  'flow': GitBranch,
  'approve': CheckCircle,
  'reject': XCircle,
}

const actionColors: Record<string, string> = {
  'create': 'bg-green-100 text-green-800',
  'read': 'bg-blue-100 text-blue-800',
  'update': 'bg-yellow-100 text-yellow-800',
  'delete': 'bg-red-100 text-red-800',
  'login': 'bg-purple-100 text-purple-800',
  'deploy': 'bg-indigo-100 text-indigo-800',
  'settings': 'bg-gray-100 text-gray-800',
  'flow': 'bg-cyan-100 text-cyan-800',
  'approve': 'bg-green-100 text-green-800',
  'reject': 'bg-red-100 text-red-800',
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [projects, set프로젝트s] = useState<프로젝트[]>([])
  const [loading, setLoading] = useState(true)
  const [selected프로젝트, setSelected프로젝트] = useState('')
  const [selected작업, setSelected작업] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [dateRange, setDateRange] = useState('7d')
  const [expandedLog, setExpandedLog] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    load프로젝트s()
  }, [])

  useEffect(() => {
    loadLogs()
  }, [selected프로젝트, selected작업, dateRange, page])

  const load프로젝트s = async () => {
    try {
      const response = await projectsApi.list()
      set프로젝트s(response.data)
    } catch (error) {
      console.error('실패 to load projects:', error)
      setErrorMessage('프로젝트 목록을 불러오지 못했습니다.')
    }
  }

  const loadLogs = async () => {
    try {
      setLoading(true)
      const params: Record<string, string> = {
        page: page.toString(),
        limit: '20'
      }
      if (selected프로젝트) params.project_id = selected프로젝트
      if (selected작업) params.action = selected작업
      if (dateRange) params.date_range = dateRange
      
      const response = await auditLogsApi.list(params)
      setLogs(response.data.logs || response.data || [])
      setTotalPages(response.data.total_pages || 1)
      setErrorMessage(null)
    } catch (error) {
      console.error('실패 to load audit logs:', error)
      setLogs([])
      setErrorMessage('감사 로그를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const get작업Icon = (action: string) => {
    for (const [key, icon] of Object.entries(actionIcons)) {
      if (action.includes(key)) return icon
    }
    return FileText
  }

  const get작업Color = (action: string) => {
    for (const [key, color] of Object.entries(actionColors)) {
      if (action.includes(key)) return color
    }
    return 'bg-gray-100 text-gray-800'
  }

  const get프로젝트Name = (projectId: string | null) => {
    if (!projectId) return '-'
    const project = projects.find(p => p.id === projectId)
    return project?.name || projectId.slice(0, 8) + '...'
  }

  const format작업 = (action: string) => {
    return action.charAt(0).toUpperCase() + action.slice(1)
  }

  const filteredLogs = logs.filter(log => {
    if (searchTerm) {
      const search = searchTerm.toLowerCase()
      return (
        log.action.toLowerCase().includes(search) ||
        log.resource_type.toLowerCase().includes(search) ||
        log.user_id?.toLowerCase().includes(search) ||
        log.resource_id?.toLowerCase().includes(search)
      )
    }
    return true
  })

  const exportLogs = () => {
    const csv = [
      ['Timestamp', '작업', 'Resource Type', 'User ID', '프로젝트 ID', '리소스 ID', 'IP Address'].join(','),
      ...filteredLogs.map(log => [
        log.created_at,
        log.action,
        log.resource_type,
        log.user_id || '',
        log.project_id || '',
        log.resource_id || '',
        log.ip_address || ''
      ].join(','))
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">감사 로그</h1>
          <p className="text-muted-foreground mt-1">시스템 활동과 변경 이력을 추적합니다</p>
        </div>
        <button
          onClick={exportLogs}
          className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted"
        >
          <Download className="h-4 w-4" />
          CSV 내보내기
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Filters */}
      <div className="surface-card flex flex-wrap items-end gap-4 p-4">
        <div className="w-64">
          <label className="block text-sm font-medium mb-1">프로젝트</label>
          <select
            value={selected프로젝트}
            onChange={(e) => setSelected프로젝트(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg"
          >
            <option value="">전체 프로젝트</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>

        <div className="w-48">
          <label className="block text-sm font-medium mb-1">작업</label>
          <select
            value={selected작업}
            onChange={(e) => setSelected작업(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg"
          >
            <option value="">전체 작업</option>
            <option value="create">생성</option>
            <option value="read">조회</option>
            <option value="update">수정</option>
            <option value="delete">삭제</option>
            <option value="login">로그인</option>
            <option value="logout">로그아웃</option>
            <option value="deploy">배포</option>
            <option value="approve">승인</option>
            <option value="reject">반려</option>
          </select>
        </div>

        <div className="w-48">
          <label className="block text-sm font-medium mb-1">기간</label>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg"
          >
            <option value="1d">최근 24시간</option>
            <option value="7d">최근 7일</option>
            <option value="30d">최근 30일</option>
            <option value="90d">최근 90일</option>
          </select>
        </div>

        <div className="flex-1 max-w-md">
          <label className="block text-sm font-medium mb-1">검색</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="로그 검색..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="surface-card overflow-hidden p-0">
        <div className="bg-muted px-4 py-3 border-b flex items-center justify-between">
          <h2 className="font-semibold">활동 로그 ({filteredLogs.length}건)</h2>
        </div>

        {loading ? (
          <div className="text-center py-8">로딩 중...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-12">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">감사 로그가 없습니다</p>
          </div>
        ) : (
          <div className="divide-y">
            {filteredLogs.map((log) => {
              const 작업Icon = get작업Icon(log.action)
              return (
                <div key={log.id}>
                  <div
                    className="p-4 hover:bg-muted/50 cursor-pointer"
                    onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${get작업Color(log.action)}`}>
                          <작업Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${get작업Color(log.action)}`}>
                              {format작업(log.action)}
                            </span>
                            <span className="font-medium">{log.resource_type}</span>
                          </div>
                          <div className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                            <User className="h-3 w-3" />
                            {log.user_id || '시스템'}
                            {log.project_id && (
                              <>
                                <span>•</span>
                                <span>{get프로젝트Name(log.project_id)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        {log.ip_address && (
                          <span className="text-xs text-muted-foreground font-mono">
                            {log.ip_address}
                          </span>
                        )}
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Clock className="h-4 w-4" />
                          {new Date(log.created_at).toLocaleString()}
                        </div>
                        {expandedLog === log.id ? (
                          <ChevronUp className="h-5 w-5 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="h-5 w-5 text-muted-foreground" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expanded 상세 정보 */}
                  {expandedLog === log.id && (
                    <div className="px-4 pb-4 bg-muted/30">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">로그 ID</p>
                          <p className="font-mono text-xs">{log.id}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">조직 ID</p>
                          <p className="font-mono text-xs">{log.organization_id}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">리소스 ID</p>
                          <p className="font-mono text-xs">{log.resource_id || '-'}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">User 에이전트</p>
                          <p className="text-xs truncate">{log.user_agent || '-'}</p>
                        </div>
                      </div>
                      {log.details && (
                        <div className="mt-4">
                          <p className="text-muted-foreground text-sm mb-1">상세 정보</p>
                          <pre className="bg-white p-3 rounded border text-xs overflow-auto">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            페이지 {page} / {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="px-3 py-1 border rounded hover:bg-muted disabled:opacity-50"
            >
              이전
            </button>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
              className="px-3 py-1 border rounded hover:bg-muted disabled:opacity-50"
            >
              다음
            </button>
          </div>
        </div>
      )}
    </div>
  )
}




