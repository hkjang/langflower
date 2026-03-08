'use client'

import { useEffect, useState } from 'react'
import { Check, MoreVertical, RefreshCw, Search, Shield, UserPlus, Users, X } from 'lucide-react'
import { langflowUsersApi, usersApi } from '@/lib/api'

interface UserItem {
  id: string
  email: string
  full_name: string | null
  role: string
  is_active: boolean
  created_at: string
}

interface LangflowUserItem {
  langflow_user_id: string
  username: string
  mapped_email: string
  is_active: boolean
  is_superuser: boolean
  internal_user_id: string | null
  sync_status: string
}

interface LangflowSyncResult {
  ok: boolean
  organization_id: string
  dry_run: boolean
  processed: number
  created: number
  updated: number
  skipped: number
  deactivated: number
  items: Array<Record<string, string | number | boolean | null | string[]>>
}

const ROLES = ['owner', 'admin', 'editor', 'viewer', 'support', 'auditor']

export default function UsersPage() {
  const [users, setUsers] = useState<UserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null)
  const [actionMenuId, setActionMenuId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncPreviewing, setSyncPreviewing] = useState(false)
  const [deactivateMissing, setDeactivateMissing] = useState(false)
  const [langflowUsers, setLangflowUsers] = useState<LangflowUserItem[]>([])
  const [syncResult, setSyncResult] = useState<LangflowSyncResult | null>(null)

  const [showInviteModal, setShowInviteModal] = useState(false)
  const [inviteData, setInviteData] = useState({ email: '', full_name: '', role: 'viewer' })
  const [inviting, setInviting] = useState(false)
  const [inviteResult, setInviteResult] = useState<{ email: string; temp_password: string } | null>(null)

  useEffect(() => {
    loadUsers()
  }, [searchQuery, roleFilter, statusFilter])

  const loadUsers = async () => {
    try {
      setLoading(true)
      setErrorMessage(null)
      const params: { search?: string; role?: string; is_active?: boolean } = {}
      if (searchQuery) params.search = searchQuery
      if (roleFilter) params.role = roleFilter
      if (statusFilter === 'active') params.is_active = true
      if (statusFilter === 'inactive') params.is_active = false
      const res = await usersApi.list(params)
      setUsers(res.data)
    } catch (error) {
      console.error('사용자 목록 조회 실패:', error)
      setErrorMessage('사용자 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const loadLangflowUsers = async () => {
    try {
      const res = await langflowUsersApi.list()
      setLangflowUsers(res.data)
    } catch (error) {
      console.error('Langflow 사용자 조회 실패:', error)
      setErrorMessage('Langflow 사용자 정보를 불러오지 못했습니다.')
    }
  }

  const handleRoleChange = async (userId: string, role: string) => {
    try {
      await usersApi.update(userId, { role })
      setEditingRoleId(null)
      loadUsers()
    } catch (error: any) {
      setErrorMessage(error.response?.data?.detail || '역할 변경에 실패했습니다.')
    }
  }

  const handleToggleActive = async (user: UserItem) => {
    const actionText = user.is_active ? '비활성화' : '재활성화'
    if (!confirm(`${user.email} 사용자를 ${actionText}하시겠습니까?`)) return

    try {
      if (user.is_active) {
        await usersApi.deactivate(user.id)
      } else {
        await usersApi.update(user.id, { is_active: true })
      }
      loadUsers()
    } catch (error: any) {
      setErrorMessage(error.response?.data?.detail || `${actionText}에 실패했습니다.`)
    }
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setInviting(true)
      const res = await usersApi.invite(inviteData)
      setInviteResult(res.data)
      setShowInviteModal(false)
      setInviteData({ email: '', full_name: '', role: 'viewer' })
      loadUsers()
    } catch (error: any) {
      setErrorMessage(error.response?.data?.detail || '사용자 초대에 실패했습니다.')
    } finally {
      setInviting(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadUsers()
    await loadLangflowUsers()
    setRefreshing(false)
  }

  const handleSyncPreview = async () => {
    try {
      setSyncPreviewing(true)
      setErrorMessage(null)
      const res = await langflowUsersApi.sync({ dry_run: true, deactivate_missing: deactivateMissing })
      setSyncResult(res.data)
      await loadLangflowUsers()
    } catch (error: any) {
      setErrorMessage(error.response?.data?.detail || '동기화 미리보기에 실패했습니다.')
    } finally {
      setSyncPreviewing(false)
    }
  }

  const handleSyncExecute = async () => {
    if (!confirm('Langflow 사용자 동기화를 실행하시겠습니까?')) return
    try {
      setSyncing(true)
      setErrorMessage(null)
      const res = await langflowUsersApi.sync({ dry_run: false, deactivate_missing: deactivateMissing })
      setSyncResult(res.data)
      await loadUsers()
      await loadLangflowUsers()
    } catch (error: any) {
      setErrorMessage(error.response?.data?.detail || '동기화 실행에 실패했습니다.')
    } finally {
      setSyncing(false)
    }
  }

  useEffect(() => {
    loadLangflowUsers()
  }, [])

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">사용자 관리</h1>
          <p className="text-muted-foreground">사용자, 역할, 상태를 관리합니다.</p>
        </div>
        <button
          onClick={() => setShowInviteModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
        >
          <UserPlus className="h-4 w-4" />
          사용자 초대
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      <div className="surface-card flex flex-wrap items-center gap-3 p-4">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="이름 또는 이메일 검색..."
            className="w-full pl-10 pr-3 py-2 border rounded-lg"
          />
        </div>

        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-3 py-2 border rounded-lg">
          <option value="">전체 역할</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border rounded-lg">
          <option value="">전체 상태</option>
          <option value="active">활성</option>
          <option value="inactive">비활성</option>
        </select>

        <button onClick={handleRefresh} disabled={refreshing} className="p-2 border rounded-lg hover:bg-muted disabled:opacity-50" title="새로고침">
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Langflow 사용자 동기화</h2>
            <p className="text-sm text-muted-foreground">Langflow 사용자와 내부 계정 매핑을 정렬합니다.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={deactivateMissing}
                onChange={(e) => setDeactivateMissing(e.target.checked)}
              />
              Langflow에 없는 계정 비활성화
            </label>
            <button
              onClick={handleSyncPreview}
              disabled={syncPreviewing || syncing}
              className="px-3 py-2 border rounded-lg hover:bg-muted disabled:opacity-50"
            >
              {syncPreviewing ? '미리보기 중...' : '미리보기'}
            </button>
            <button
              onClick={handleSyncExecute}
              disabled={syncing || syncPreviewing}
              className="px-3 py-2 bg-primary text-primary-foreground rounded-lg disabled:opacity-50"
            >
              {syncing ? '동기화 중...' : '동기화 실행'}
            </button>
          </div>
        </div>

        <div className="text-sm text-muted-foreground">
          Langflow 사용자 {langflowUsers.length}명, 연결됨{' '}
          {langflowUsers.filter((u) => u.sync_status === 'linked').length}명, 미연결{' '}
          {langflowUsers.filter((u) => u.sync_status !== 'linked').length}명
        </div>

        {syncResult && (
          <div className="rounded-lg border p-3 text-sm">
            <p>
              처리 {syncResult.processed} / 생성 {syncResult.created} / 업데이트 {syncResult.updated} / 스킵 {syncResult.skipped}
              {syncResult.deactivated > 0 ? ` / 비활성화 ${syncResult.deactivated}` : ''}
              {syncResult.dry_run ? ' (미리보기 결과)' : ' (실행 결과)'}
            </p>
          </div>
        )}
      </div>

      {loading ? (
        <div className="text-center py-12">
          <RefreshCw className="h-8 w-8 mx-auto animate-spin text-muted-foreground mb-2" />
          <p className="text-muted-foreground">사용자 불러오는 중...</p>
        </div>
      ) : users.length === 0 ? (
        <div className="surface-card text-center py-12">
          <Users className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <p className="font-medium">사용자가 없습니다.</p>
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-3 text-left">사용자</th>
                <th className="px-4 py-3 text-left">역할</th>
                <th className="px-4 py-3 text-left">상태</th>
                <th className="px-4 py-3 text-left">가입일</th>
                <th className="px-4 py-3 text-right">작업</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium">{user.full_name || '-'}</p>
                      <p className="text-sm text-muted-foreground">{user.email}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {editingRoleId === user.id ? (
                      <select
                        defaultValue={user.role}
                        onChange={(e) => handleRoleChange(user.id, e.target.value)}
                        onBlur={() => setEditingRoleId(null)}
                        autoFocus
                        className="px-2 py-1 border rounded text-sm"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    ) : (
                      <button
                        onClick={() => setEditingRoleId(user.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-muted"
                      >
                        <Shield className="h-3 w-3" />
                        {user.role}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {user.is_active ? (
                      <span className="inline-flex items-center gap-1 text-green-600 text-sm">
                        <Check className="h-4 w-4" /> 활성
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-600 text-sm">
                        <X className="h-4 w-4" /> 비활성
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {new Date(user.created_at).toLocaleDateString('ko-KR')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="relative inline-block">
                      <button onClick={() => setActionMenuId(actionMenuId === user.id ? null : user.id)} className="p-1 hover:bg-muted rounded">
                        <MoreVertical className="h-4 w-4" />
                      </button>
                      {actionMenuId === user.id && (
                        <div className="absolute right-0 mt-1 w-40 bg-white border rounded-lg shadow-lg py-1 z-10">
                          <button
                            onClick={() => { setEditingRoleId(user.id); setActionMenuId(null) }}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-muted"
                          >
                            역할 변경
                          </button>
                          <button
                            onClick={() => { handleToggleActive(user); setActionMenuId(null) }}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-muted"
                          >
                            {user.is_active ? '비활성화' : '재활성화'}
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showInviteModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">사용자 초대</h2>
            <form onSubmit={handleInvite} className="space-y-4">
              <div>
                <label className="block text-sm mb-1">이메일</label>
                <input type="email" required value={inviteData.email} onChange={(e) => setInviteData({ ...inviteData, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-sm mb-1">이름 (선택)</label>
                <input value={inviteData.full_name} onChange={(e) => setInviteData({ ...inviteData, full_name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-sm mb-1">역할</label>
                <select value={inviteData.role} onChange={(e) => setInviteData({ ...inviteData, role: e.target.value })} className="w-full px-3 py-2 border rounded-lg">
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowInviteModal(false)} className="px-4 py-2 border rounded-lg">취소</button>
                <button type="submit" disabled={inviting} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg disabled:opacity-50">
                  {inviting ? '초대 중...' : '초대 보내기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {inviteResult && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-3">초대 완료</h2>
            <p className="text-sm mb-2"><strong>{inviteResult.email}</strong> 계정을 생성했습니다.</p>
            <p className="text-sm text-muted-foreground mb-1">임시 비밀번호</p>
            <code className="block p-2 border rounded bg-muted text-sm">{inviteResult.temp_password}</code>
            <button onClick={() => setInviteResult(null)} className="w-full mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg">확인</button>
          </div>
        </div>
      )}
    </div>
  )
}
