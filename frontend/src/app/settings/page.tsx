'use client'

import { useEffect, useState } from 'react'
import { Bell, Building, Check, Copy, Key, Lock, Plus, RefreshCw, Settings, Shield, Trash2, UserPlus, Users, X } from 'lucide-react'
import { apiKeysApi, langflowApiKeysApi, langflowOpsApi, organizationsApi, projectsApi, secretsApi, usersApi } from '@/lib/api'

interface Organization { id: string; name: string }
interface Project { id: string; name: string }
interface ApiKey { id: string; key_prefix: string; name: string | null; rate_limit: number; is_active: boolean; last_used_at: string | null }
interface LangflowApiKey { id: string; user_id: string; key_prefix: string; name: string | null; is_active: boolean; total_uses: number; last_used_at: string | null; created_at: string }
interface Secret { id: string; project_id: string; name: string; description: string | null; is_active: boolean; created_at: string }
interface Member { id: string; email: string; full_name: string | null; role: string; is_active: boolean }

interface LiveSnapshot {
  fetched_at: string
  projects_count: number
  flows_count: number
  users_count: number
  linked_users_count: number
  api_keys_count: number
}

interface SyncResult {
  dry_run?: boolean
  processed?: number
  created?: number
  updated?: number
  skipped?: number
  deactivated?: number
  items?: Array<Record<string, string | number | boolean | null | string[]>>
}

interface OperationResource {
  resource: string
  live: { supported: boolean; endpoint?: string }
  sync: { supported: boolean; endpoint?: string; note?: string; reason?: string; supports_dry_run?: boolean }
}

interface LangflowConnectionConfig {
  configured_db_path: string
  configured_api_url: string
  resolved_db_path: string
  resolved_api_url: string
  db_connected: boolean
}

type TabType = 'general' | 'api-keys' | 'secrets' | 'members' | 'security' | 'notifications' | 'langflow'

const ROLES = ['owner', 'admin', 'editor', 'viewer', 'support', 'auditor']

export default function SettingsPage() {
  const [tab, setTab] = useState<TabType>('general')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [org, setOrg] = useState<Organization | null>(null)
  const [orgName, setOrgName] = useState('')

  const [apiKeys, setApiKeys] = useState<ApiKey[]>([])
  const [langflowApiKeys, setLangflowApiKeys] = useState<LangflowApiKey[]>([])
  const [showCreateKey, setShowCreateKey] = useState(false)
  const [showCreateLangflowKey, setShowCreateLangflowKey] = useState(false)
  const [newKey, setNewKey] = useState({ name: '', project_id: '', rate_limit: 100 })
  const [newLangflowKey, setNewLangflowKey] = useState({ name: '' })
  const [createdKey, setCreatedKey] = useState<string | null>(null)
  const [createdLangflowKey, setCreatedLangflowKey] = useState<string | null>(null)

  const [projects, setProjects] = useState<Project[]>([])
  const [secrets, setSecrets] = useState<Secret[]>([])
  const [showCreateSecret, setShowCreateSecret] = useState(false)
  const [newSecret, setNewSecret] = useState({ name: '', project_id: '', value: '', description: '' })

  const [members, setMembers] = useState<Member[]>([])
  const [showInvite, setShowInvite] = useState(false)
  const [invite, setInvite] = useState({ email: '', full_name: '', role: 'viewer' })
  const [inviteResult, setInviteResult] = useState<{ email: string; temp_password: string } | null>(null)

  const [security, setSecurity] = useState({ minLength: 8, requireUpper: true, requireNum: true, requireSpecial: false, sessionTimeout: 60, force2fa: false })
  const [notifications, setNotifications] = useState({ deployment: true, approval: true, failure: true, invite: false, digest: false })
  const [liveSnapshot, setLiveSnapshot] = useState<LiveSnapshot | null>(null)
  const [opsLoading, setOpsLoading] = useState(false)
  const [opsSyncingProjectsFlows, setOpsSyncingProjectsFlows] = useState(false)
  const [opsPreviewingProjectsFlows, setOpsPreviewingProjectsFlows] = useState(false)
  const [opsPreviewingUsers, setOpsPreviewingUsers] = useState(false)
  const [opsSyncingUsers, setOpsSyncingUsers] = useState(false)
  const [opsDeactivateMissingUsers, setOpsDeactivateMissingUsers] = useState(false)
  const [projectsFlowsSyncResult, setProjectsFlowsSyncResult] = useState<SyncResult | null>(null)
  const [usersSyncResult, setUsersSyncResult] = useState<SyncResult | null>(null)
  const [operationResources, setOperationResources] = useState<OperationResource[]>([])
  const [opsSavingConfig, setOpsSavingConfig] = useState(false)
  const [langflowConfig, setLangflowConfig] = useState<LangflowConnectionConfig>({
    configured_db_path: '',
    configured_api_url: '',
    resolved_db_path: '',
    resolved_api_url: '',
    db_connected: false,
  })

  useEffect(() => {
    void loadBase()
  }, [])

  useEffect(() => {
    if (tab === 'general') void loadOrg()
    if (tab === 'api-keys') {
      void loadApiKeys()
      void loadLangflowApiKeys()
    }
    if (tab === 'secrets') void loadSecrets()
    if (tab === 'members') void loadMembers()
    if (tab === 'langflow') void loadLangflowOps()
  }, [tab])

  const loadBase = async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const p = await projectsApi.list()
      setProjects(p.data)
      if (p.data.length > 0) {
        setNewKey((v) => ({ ...v, project_id: p.data[0].id }))
        setNewSecret((v) => ({ ...v, project_id: p.data[0].id }))
      }
    } catch (e) {
      console.error('기본 데이터 로딩 실패:', e)
      setErrorMessage('기본 데이터를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const loadOrg = async () => {
    try {
      const res = await organizationsApi.list()
      if (res.data.length > 0) {
        setOrg(res.data[0])
        setOrgName(res.data[0].name)
      }
    } catch (e) {
      console.error('조직 조회 실패:', e)
      setErrorMessage('조직 정보를 불러오지 못했습니다.')
    }
  }

  const saveOrg = async () => {
    if (!org) return
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await organizationsApi.update(org.id, { name: orgName })
      await loadOrg()
      setSuccessMessage('조직 설정을 저장했습니다.')
    } catch (e) {
      console.error('조직 저장 실패:', e)
      setErrorMessage('조직 설정 저장에 실패했습니다.')
    }
  }

  const loadApiKeys = async () => {
    try {
      const res = await apiKeysApi.list()
      setApiKeys(res.data)
    } catch (e) {
      console.error('API 키 조회 실패:', e)
      setErrorMessage('내부 API 키 목록을 불러오지 못했습니다.')
    }
  }

  const loadLangflowApiKeys = async () => {
    try {
      const res = await langflowApiKeysApi.list()
      setLangflowApiKeys(res.data)
    } catch (e) {
      console.error('Langflow API 키 조회 실패:', e)
      setErrorMessage('Langflow API 키 목록을 불러오지 못했습니다.')
    }
  }

  const createApiKey = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await apiKeysApi.create(newKey)
      setCreatedKey(res.data.secret)
      setShowCreateKey(false)
      await loadApiKeys()
      setSuccessMessage('내부 API 키를 생성했습니다.')
    } catch (e) {
      console.error('API 키 생성 실패:', e)
      setErrorMessage('내부 API 키 생성에 실패했습니다.')
    }
  }

  const createLangflowApiKey = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await langflowApiKeysApi.create(newLangflowKey)
      setCreatedLangflowKey(res.data.secret)
      setShowCreateLangflowKey(false)
      setNewLangflowKey({ name: '' })
      await loadLangflowApiKeys()
      setSuccessMessage('Langflow API 키를 생성했습니다.')
    } catch (e) {
      console.error('Langflow API 키 생성 실패:', e)
      setErrorMessage('Langflow API 키 생성에 실패했습니다.')
    }
  }

  const revokeApiKey = async (id: string) => {
    if (!confirm('이 API 키를 폐기하시겠습니까?')) return
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await apiKeysApi.revoke(id)
      await loadApiKeys()
      setSuccessMessage('API 키를 폐기했습니다.')
    } catch (e) {
      console.error('API 키 폐기 실패:', e)
      setErrorMessage('API 키 폐기에 실패했습니다.')
    }
  }

  const revokeLangflowApiKey = async (id: string) => {
    if (!confirm('이 Langflow API 키를 폐기하시겠습니까?')) return
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await langflowApiKeysApi.revoke(id)
      await loadLangflowApiKeys()
      setSuccessMessage('Langflow API 키를 폐기했습니다.')
    } catch (e) {
      console.error('Langflow API 키 폐기 실패:', e)
      setErrorMessage('Langflow API 키 폐기에 실패했습니다.')
    }
  }

  const loadSecrets = async () => {
    try {
      const res = await secretsApi.list()
      setSecrets(res.data)
    } catch (e) {
      console.error('시크릿 조회 실패:', e)
      setErrorMessage('시크릿 목록을 불러오지 못했습니다.')
    }
  }

  const createSecret = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await secretsApi.create(newSecret)
      setShowCreateSecret(false)
      setNewSecret({ name: '', project_id: projects[0]?.id || '', value: '', description: '' })
      await loadSecrets()
      setSuccessMessage('시크릿을 추가했습니다.')
    } catch (e) {
      console.error('시크릿 생성 실패:', e)
      setErrorMessage('시크릿 추가에 실패했습니다.')
    }
  }

  const deleteSecret = async (id: string) => {
    if (!confirm('이 시크릿을 삭제하시겠습니까?')) return
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await secretsApi.delete(id)
      await loadSecrets()
      setSuccessMessage('시크릿을 삭제했습니다.')
    } catch (e) {
      console.error('시크릿 삭제 실패:', e)
      setErrorMessage('시크릿 삭제에 실패했습니다.')
    }
  }

  const loadMembers = async () => {
    try {
      const res = await usersApi.list()
      setMembers(res.data)
    } catch (e) {
      console.error('멤버 조회 실패:', e)
      setErrorMessage('멤버 목록을 불러오지 못했습니다.')
    }
  }

  const updateMemberRole = async (id: string, role: string) => {
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await usersApi.update(id, { role })
      await loadMembers()
      setSuccessMessage('멤버 역할을 변경했습니다.')
    } catch (e: any) {
      setErrorMessage(e.response?.data?.detail || '역할 변경에 실패했습니다.')
    }
  }

  const inviteMember = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await usersApi.invite(invite)
      setInviteResult(res.data)
      setShowInvite(false)
      setInvite({ email: '', full_name: '', role: 'viewer' })
      await loadMembers()
      setSuccessMessage('멤버를 초대했습니다.')
    } catch (e: any) {
      setErrorMessage(e.response?.data?.detail || '멤버 초대에 실패했습니다.')
    }
  }

  const loadLangflowOps = async () => {
    setOpsLoading(true)
    setErrorMessage(null)
    try {
      const [snapshot, operationsRes] = await Promise.all([
        langflowOpsApi.liveSnapshot(),
        langflowOpsApi.operations(),
      ])
      setLiveSnapshot(snapshot)
      setOperationResources(Array.isArray(operationsRes.data?.resources) ? operationsRes.data.resources : [])
      if (operationsRes.data?.config) {
        setLangflowConfig({
          configured_db_path: String(operationsRes.data.config.configured_db_path || ''),
          configured_api_url: String(operationsRes.data.config.configured_api_url || ''),
          resolved_db_path: String(operationsRes.data.config.resolved_db_path || ''),
          resolved_api_url: String(operationsRes.data.config.resolved_api_url || ''),
          db_connected: Boolean(operationsRes.data.config.db_connected),
        })
      }
    } catch (e) {
      console.error('Langflow 운영 조회 실패:', e)
      setErrorMessage('Langflow 실시간 상태를 불러오지 못했습니다.')
    } finally {
      setOpsLoading(false)
    }
  }

  const syncProjectsAndFlows = async () => {
    setOpsSyncingProjectsFlows(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await langflowOpsApi.syncProjectsAndFlows()
      const p = res.data?.projects || {}
      const f = res.data?.flows || {}
      setProjectsFlowsSyncResult({
        dry_run: !!res.data?.dry_run,
        created: Number(p.created || 0) + Number(f.created || 0),
        updated: Number(p.updated || 0) + Number(f.updated || 0),
        items: Array.isArray(res.data?.items) ? res.data.items : [],
      })
      await loadLangflowOps()
      setSuccessMessage('프로젝트/플로우 동기화를 완료했습니다.')
    } catch (e) {
      console.error('프로젝트/플로우 동기화 실패:', e)
      setErrorMessage('프로젝트/플로우 동기화에 실패했습니다.')
    } finally {
      setOpsSyncingProjectsFlows(false)
    }
  }

  const previewProjectsAndFlowsSync = async () => {
    setOpsPreviewingProjectsFlows(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await langflowOpsApi.syncProjectsAndFlows({ dry_run: true })
      const p = res.data?.projects || {}
      const f = res.data?.flows || {}
      setProjectsFlowsSyncResult({
        dry_run: true,
        created: Number(p.created || 0) + Number(f.created || 0),
        updated: Number(p.updated || 0) + Number(f.updated || 0),
        items: Array.isArray(res.data?.items) ? res.data.items : [],
      })
      setSuccessMessage('프로젝트/플로우 동기화 미리보기를 완료했습니다.')
    } catch (e) {
      console.error('프로젝트/플로우 동기화 미리보기 실패:', e)
      setErrorMessage('프로젝트/플로우 동기화 미리보기에 실패했습니다.')
    } finally {
      setOpsPreviewingProjectsFlows(false)
    }
  }

  const previewUsersSync = async () => {
    setOpsPreviewingUsers(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await langflowOpsApi.previewUsersSync({ deactivate_missing: opsDeactivateMissingUsers })
      setUsersSyncResult(res.data || null)
      setSuccessMessage('사용자 동기화 미리보기를 완료했습니다.')
      await loadLangflowOps()
    } catch (e) {
      console.error('사용자 동기화 미리보기 실패:', e)
      setErrorMessage('사용자 동기화 미리보기에 실패했습니다.')
    } finally {
      setOpsPreviewingUsers(false)
    }
  }

  const runUsersSync = async () => {
    if (!confirm('사용자 동기화를 실제로 실행하시겠습니까?')) return
    setOpsSyncingUsers(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await langflowOpsApi.runUsersSync({ deactivate_missing: opsDeactivateMissingUsers })
      setUsersSyncResult(res.data || null)
      await loadMembers()
      await loadLangflowOps()
      setSuccessMessage('사용자 동기화를 완료했습니다.')
    } catch (e) {
      console.error('사용자 동기화 실행 실패:', e)
      setErrorMessage('사용자 동기화 실행에 실패했습니다.')
    } finally {
      setOpsSyncingUsers(false)
    }
  }

  const saveLangflowConfig = async () => {
    setOpsSavingConfig(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const res = await langflowOpsApi.updateConfig({
        db_path: langflowConfig.configured_db_path.trim(),
        api_url: langflowConfig.configured_api_url.trim(),
      })
      setLangflowConfig({
        configured_db_path: String(res.data?.configured_db_path || ''),
        configured_api_url: String(res.data?.configured_api_url || ''),
        resolved_db_path: String(res.data?.resolved_db_path || ''),
        resolved_api_url: String(res.data?.resolved_api_url || ''),
        db_connected: Boolean(res.data?.db_connected),
      })
      setSuccessMessage('Langflow 연동 설정을 저장했습니다.')
      await loadLangflowOps()
    } catch (e: any) {
      console.error('Langflow 연동 설정 저장 실패:', e)
      setErrorMessage(e?.response?.data?.detail || 'Langflow 연동 설정 저장에 실패했습니다.')
    } finally {
      setOpsSavingConfig(false)
    }
  }

  const tabs: Array<{ id: TabType; label: string; icon: any }> = [
    { id: 'general', label: '일반', icon: Building },
    { id: 'api-keys', label: 'API 키', icon: Key },
    { id: 'secrets', label: '시크릿', icon: Shield },
    { id: 'members', label: '멤버', icon: Users },
    { id: 'langflow', label: 'Langflow 연동', icon: RefreshCw },
    { id: 'security', label: '보안', icon: Lock },
    { id: 'notifications', label: '알림', icon: Bell },
  ]

  return (
    <div className="page-shell">
      <div className="page-header">
        <div className="flex items-center gap-3">
          <Settings className="h-8 w-8" />
          <div>
            <h1 className="text-3xl font-bold">설정</h1>
            <p className="text-muted-foreground">조직, 보안, 키, 멤버 관련 설정을 관리합니다.</p>
          </div>
        </div>
      </div>

      {loading && (
        <div className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
          데이터를 불러오는 중입니다...
        </div>
      )}

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      <nav className="surface-card flex gap-2 overflow-x-auto p-3">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3 py-2 rounded-lg whitespace-nowrap ${tab === t.id ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
            <span className="inline-flex items-center gap-2"><t.icon className="h-4 w-4" />{t.label}</span>
          </button>
        ))}
      </nav>

      {tab === 'general' && (
        <div className="surface-card space-y-4">
          <h2 className="text-xl font-semibold">조직 설정</h2>
          <div>
            <label className="block text-sm mb-1">조직 이름</label>
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full max-w-md px-3 py-2 border rounded-lg" />
          </div>
          <button onClick={saveOrg} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg">저장</button>
        </div>
      )}

      {tab === 'api-keys' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">내부 서비스 API 키</h3>
              <button onClick={() => setShowCreateKey(true)} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg inline-flex items-center gap-2"><Plus className="h-4 w-4" />API 키 생성</button>
            </div>
            <div className="data-table-wrap">
              <table className="w-full">
                <thead className="bg-muted"><tr><th className="px-4 py-3 text-left">이름</th><th className="px-4 py-3 text-left">접두사</th><th className="px-4 py-3 text-left">상태</th><th className="px-4 py-3 text-right">작업</th></tr></thead>
                <tbody>
                  {apiKeys.map((k) => (
                    <tr key={k.id} className="border-t">
                      <td className="px-4 py-3">{k.name || '-'}</td>
                      <td className="px-4 py-3 font-mono">{k.key_prefix}...</td>
                      <td className="px-4 py-3">{k.is_active ? '활성' : '폐기됨'}</td>
                      <td className="px-4 py-3 text-right">{k.is_active && <button onClick={() => revokeApiKey(k.id)} className="p-1 text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Langflow API 키</h3>
              <button onClick={() => setShowCreateLangflowKey(true)} className="px-4 py-2 border rounded-lg inline-flex items-center gap-2"><Plus className="h-4 w-4" />Langflow 키 생성</button>
            </div>
            <div className="data-table-wrap">
            <table className="w-full">
              <thead className="bg-muted"><tr><th className="px-4 py-3 text-left">이름</th><th className="px-4 py-3 text-left">접두사</th><th className="px-4 py-3 text-left">사용 횟수</th><th className="px-4 py-3 text-left">상태</th><th className="px-4 py-3 text-right">작업</th></tr></thead>
              <tbody>
                {langflowApiKeys.map((k) => (
                  <tr key={k.id} className="border-t">
                    <td className="px-4 py-3">{k.name || '-'}</td>
                    <td className="px-4 py-3 font-mono">{k.key_prefix}...</td>
                    <td className="px-4 py-3">{k.total_uses}</td>
                    <td className="px-4 py-3">{k.is_active ? '활성' : '폐기됨'}</td>
                    <td className="px-4 py-3 text-right">{k.is_active && <button onClick={() => revokeLangflowApiKey(k.id)} className="p-1 text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {tab === 'secrets' && (
        <div className="space-y-4">
          <button onClick={() => setShowCreateSecret(true)} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg inline-flex items-center gap-2"><Plus className="h-4 w-4" />시크릿 추가</button>
          <div className="data-table-wrap">
            <table className="w-full">
              <thead className="bg-muted"><tr><th className="px-4 py-3 text-left">이름</th><th className="px-4 py-3 text-left">프로젝트</th><th className="px-4 py-3 text-left">설명</th><th className="px-4 py-3 text-right">작업</th></tr></thead>
              <tbody>
                {secrets.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="px-4 py-3">{s.name}</td>
                    <td className="px-4 py-3 font-mono text-sm">{s.project_id.slice(0, 8)}...</td>
                    <td className="px-4 py-3">{s.description || '-'}</td>
                    <td className="px-4 py-3 text-right">{s.is_active && <button onClick={() => deleteSecret(s.id)} className="p-1 text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'members' && (
        <div className="space-y-4">
          <button onClick={() => setShowInvite(true)} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg inline-flex items-center gap-2"><UserPlus className="h-4 w-4" />멤버 초대</button>
          <div className="data-table-wrap">
            <table className="w-full">
              <thead className="bg-muted"><tr><th className="px-4 py-3 text-left">멤버</th><th className="px-4 py-3 text-left">역할</th><th className="px-4 py-3 text-left">상태</th></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="px-4 py-3">{m.full_name || m.email}</td>
                    <td className="px-4 py-3">
                      <select value={m.role} onChange={(e) => updateMemberRole(m.id, e.target.value)} className="px-2 py-1 border rounded">
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3">{m.is_active ? '활성' : '비활성'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'langflow' && (
        <div className="space-y-4">
          <div className="surface-card space-y-3">
            <div>
              <h2 className="text-xl font-semibold">연동 설정</h2>
              <p className="text-sm text-muted-foreground">Langflow DB 경로와 서비스 URL을 변경하면 동기화/실행/API 호출에 즉시 반영됩니다.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm">Langflow DB 경로</label>
                <input
                  value={langflowConfig.configured_db_path}
                  onChange={(e) => setLangflowConfig((v) => ({ ...v, configured_db_path: e.target.value }))}
                  placeholder="예: C:/Users/USER/AppData/Roaming/com.LangflowDesktop/data/database.db"
                  className="w-full rounded-lg border px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm">Langflow 서비스 URL</label>
                <input
                  value={langflowConfig.configured_api_url}
                  onChange={(e) => setLangflowConfig((v) => ({ ...v, configured_api_url: e.target.value }))}
                  placeholder="예: http://localhost:7860"
                  className="w-full rounded-lg border px-3 py-2"
                />
              </div>
            </div>
            <div className="rounded-lg border p-3 text-sm">
              <p>적용된 DB 경로: <span className="font-mono">{langflowConfig.resolved_db_path || '-'}</span></p>
              <p>적용된 서비스 URL: <span className="font-mono">{langflowConfig.resolved_api_url || '-'}</span></p>
              <p>DB 연결 상태: {langflowConfig.db_connected ? '연결됨' : '연결 안 됨'}</p>
            </div>
            <div className="flex justify-end">
              <button
                onClick={saveLangflowConfig}
                disabled={opsSavingConfig}
                className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
              >
                {opsSavingConfig ? '저장 중...' : '연동 설정 저장'}
              </button>
            </div>
          </div>

          <div className="surface-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">실시간 조회 (LIVE)</h2>
                <p className="text-sm text-muted-foreground">Langflow 원본 DB를 직접 조회하는 항목입니다.</p>
              </div>
              <button
                onClick={loadLangflowOps}
                disabled={opsLoading}
                className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${opsLoading ? 'animate-spin' : ''}`} />
                {opsLoading ? '조회 중...' : '실시간 갱신'}
              </button>
            </div>

            {!liveSnapshot ? (
              <div className="text-sm text-muted-foreground">조회된 데이터가 없습니다.</div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">프로젝트</p><p className="text-xl font-semibold">{liveSnapshot.projects_count}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">플로우</p><p className="text-xl font-semibold">{liveSnapshot.flows_count}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Langflow 사용자</p><p className="text-xl font-semibold">{liveSnapshot.users_count}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">연결된 사용자</p><p className="text-xl font-semibold">{liveSnapshot.linked_users_count}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Langflow API 키</p><p className="text-xl font-semibold">{liveSnapshot.api_keys_count}</p></div>
              </div>
            )}

            {liveSnapshot?.fetched_at && (
              <p className="text-xs text-muted-foreground">
                마지막 조회: {new Date(liveSnapshot.fetched_at).toLocaleString('ko-KR')}
              </p>
            )}
          </div>

          <div className="surface-card space-y-3">
            <div>
              <h2 className="text-xl font-semibold">연동 가능 항목 매트릭스</h2>
              <p className="text-sm text-muted-foreground">리소스별로 Live 조회와 Sync 지원 여부를 분리해 표시합니다.</p>
            </div>
            {operationResources.length === 0 ? (
              <p className="text-sm text-muted-foreground">표시할 연동 항목이 없습니다.</p>
            ) : (
              <div className="data-table-wrap">
                <table className="w-full">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-3 text-left">리소스</th>
                      <th className="px-4 py-3 text-left">LIVE</th>
                      <th className="px-4 py-3 text-left">SYNC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {operationResources.map((item) => (
                      <tr key={item.resource} className="border-t">
                        <td className="px-4 py-3 font-medium">{item.resource}</td>
                        <td className="px-4 py-3 text-sm">
                          {item.live.supported ? '지원' : '미지원'}
                          {item.live.endpoint ? ` (${item.live.endpoint})` : ''}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          {item.sync.supported ? '지원' : '미지원'}
                          {item.sync.endpoint ? ` (${item.sync.endpoint})` : ''}
                          {item.sync.note ? ` - ${item.sync.note}` : ''}
                          {item.sync.reason ? ` - ${item.sync.reason}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="surface-card space-y-3">
            <div>
              <h2 className="text-xl font-semibold">동기화 작업 (SYNC)</h2>
              <p className="text-sm text-muted-foreground">Langflow 데이터를 내부 관리 DB에 반영하는 항목입니다.</p>
            </div>

            <div className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">프로젝트 + 플로우 동기화</p>
                  <p className="text-sm text-muted-foreground">Langflow 폴더/플로우를 내부 프로젝트/플로우로 반영합니다.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={previewProjectsAndFlowsSync}
                    disabled={opsPreviewingProjectsFlows || opsSyncingProjectsFlows}
                    className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                  >
                    {opsPreviewingProjectsFlows ? '미리보기 중...' : '미리보기'}
                  </button>
                  <button
                    onClick={syncProjectsAndFlows}
                    disabled={opsSyncingProjectsFlows || opsPreviewingProjectsFlows}
                    className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"
                  >
                    {opsSyncingProjectsFlows ? '동기화 중...' : '동기화 실행'}
                  </button>
                </div>
              </div>
              {projectsFlowsSyncResult && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm text-muted-foreground">
                    결과: 생성 {projectsFlowsSyncResult.created || 0}, 업데이트 {projectsFlowsSyncResult.updated || 0}
                    {projectsFlowsSyncResult.dry_run ? ' (미리보기)' : ' (실행)'}
                  </p>
                  {projectsFlowsSyncResult.items && projectsFlowsSyncResult.items.length > 0 && (
                    <div className="data-table-wrap max-h-56">
                      <table className="w-full">
                        <thead className="bg-muted">
                          <tr>
                            <th className="px-3 py-2 text-left">리소스</th>
                            <th className="px-3 py-2 text-left">이름</th>
                            <th className="px-3 py-2 text-left">상태</th>
                          </tr>
                        </thead>
                        <tbody>
                          {projectsFlowsSyncResult.items.slice(0, 50).map((item, idx) => (
                            <tr key={`pf-item-${idx}`} className="border-t">
                              <td className="px-3 py-2 text-sm">{String(item.resource || '-')}</td>
                              <td className="px-3 py-2 text-sm">{String(item.name || item.id || '-')}</td>
                              <td className="px-3 py-2 text-sm">{String(item.status || '-')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-lg border p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">사용자 동기화</p>
                  <p className="text-sm text-muted-foreground">Langflow 사용자 계정과 내부 멤버를 매핑/생성/갱신합니다.</p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={opsDeactivateMissingUsers}
                    onChange={(e) => setOpsDeactivateMissingUsers(e.target.checked)}
                  />
                  미존재 사용자 비활성화
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={previewUsersSync}
                  disabled={opsPreviewingUsers || opsSyncingUsers}
                  className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                >
                  {opsPreviewingUsers ? '미리보기 중...' : '미리보기'}
                </button>
                <button
                  onClick={runUsersSync}
                  disabled={opsSyncingUsers || opsPreviewingUsers}
                  className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"
                >
                  {opsSyncingUsers ? '동기화 중...' : '동기화 실행'}
                </button>
              </div>
              {usersSyncResult && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm text-muted-foreground">
                    결과: 처리 {usersSyncResult.processed || 0}, 생성 {usersSyncResult.created || 0}, 업데이트 {usersSyncResult.updated || 0}, 스킵 {usersSyncResult.skipped || 0}
                    {(usersSyncResult.deactivated || 0) > 0 ? `, 비활성화 ${usersSyncResult.deactivated}` : ''}
                    {usersSyncResult.dry_run ? ' (미리보기)' : ' (실행)'}
                  </p>
                  {usersSyncResult.items && usersSyncResult.items.length > 0 && (
                    <div className="data-table-wrap max-h-56">
                      <table className="w-full">
                        <thead className="bg-muted">
                          <tr>
                            <th className="px-3 py-2 text-left">Langflow ID</th>
                            <th className="px-3 py-2 text-left">매핑 이메일</th>
                            <th className="px-3 py-2 text-left">상태</th>
                          </tr>
                        </thead>
                        <tbody>
                          {usersSyncResult.items.slice(0, 50).map((item, idx) => (
                            <tr key={`user-item-${idx}`} className="border-t">
                              <td className="px-3 py-2 text-sm">{String(item.langflow_user_id || item.internal_user_id || '-')}</td>
                              <td className="px-3 py-2 text-sm">{String(item.mapped_email || '-')}</td>
                              <td className="px-3 py-2 text-sm">{String(item.status || '-')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="surface-card space-y-4">
          <h2 className="text-xl font-semibold">보안 설정</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="block text-sm mb-1">최소 비밀번호 길이</label><input type="number" className="w-full px-3 py-2 border rounded-lg" value={security.minLength} onChange={(e) => setSecurity({ ...security, minLength: parseInt(e.target.value) || 8 })} /></div>
            <div><label className="block text-sm mb-1">세션 타임아웃(분)</label><input type="number" className="w-full px-3 py-2 border rounded-lg" value={security.sessionTimeout} onChange={(e) => setSecurity({ ...security, sessionTimeout: parseInt(e.target.value) || 60 })} /></div>
          </div>
          <label className="flex gap-2"><input type="checkbox" checked={security.requireUpper} onChange={(e) => setSecurity({ ...security, requireUpper: e.target.checked })} /> 대문자 필수</label>
          <label className="flex gap-2"><input type="checkbox" checked={security.requireNum} onChange={(e) => setSecurity({ ...security, requireNum: e.target.checked })} /> 숫자 필수</label>
          <label className="flex gap-2"><input type="checkbox" checked={security.requireSpecial} onChange={(e) => setSecurity({ ...security, requireSpecial: e.target.checked })} /> 특수문자 필수</label>
          <label className="flex gap-2"><input type="checkbox" checked={security.force2fa} onChange={(e) => setSecurity({ ...security, force2fa: e.target.checked })} /> 전체 사용자 2단계 인증</label>
          <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg">보안 설정 저장</button>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="surface-card space-y-4">
          <h2 className="text-xl font-semibold">알림 설정</h2>
          <label className="flex justify-between"><span>배포 알림</span><input type="checkbox" checked={notifications.deployment} onChange={(e) => setNotifications({ ...notifications, deployment: e.target.checked })} /></label>
          <label className="flex justify-between"><span>승인 요청 알림</span><input type="checkbox" checked={notifications.approval} onChange={(e) => setNotifications({ ...notifications, approval: e.target.checked })} /></label>
          <label className="flex justify-between"><span>실패 알림</span><input type="checkbox" checked={notifications.failure} onChange={(e) => setNotifications({ ...notifications, failure: e.target.checked })} /></label>
          <label className="flex justify-between"><span>사용자 초대 알림</span><input type="checkbox" checked={notifications.invite} onChange={(e) => setNotifications({ ...notifications, invite: e.target.checked })} /></label>
          <label className="flex justify-between"><span>주간 요약</span><input type="checkbox" checked={notifications.digest} onChange={(e) => setNotifications({ ...notifications, digest: e.target.checked })} /></label>
          <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg">알림 설정 저장</button>
        </div>
      )}

      {showCreateKey && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h3 className="text-lg font-semibold mb-3">API 키 생성</h3>
            <form onSubmit={createApiKey} className="space-y-3">
              <input placeholder="이름(선택)" value={newKey.name} onChange={(e) => setNewKey({ ...newKey, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              <input placeholder="프로젝트 ID" value={newKey.project_id} onChange={(e) => setNewKey({ ...newKey, project_id: e.target.value })} className="w-full px-3 py-2 border rounded-lg" required />
              <input type="number" placeholder="요청 제한" value={newKey.rate_limit} onChange={(e) => setNewKey({ ...newKey, rate_limit: parseInt(e.target.value) || 100 })} className="w-full px-3 py-2 border rounded-lg" />
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowCreateKey(false)} className="px-3 py-2 border rounded-lg">취소</button><button className="px-3 py-2 bg-primary text-primary-foreground rounded-lg">생성</button></div>
            </form>
          </div>
        </div>
      )}

      {createdKey && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h3 className="text-lg font-semibold mb-2">API 키 생성 완료</h3>
            <p className="text-sm text-muted-foreground mb-2">보안을 위해 지금 복사하세요.</p>
            <div className="flex gap-2 items-center">
              <code className="flex-1 p-2 border rounded bg-muted text-xs break-all">{createdKey}</code>
              <button onClick={() => navigator.clipboard.writeText(createdKey)} className="p-2 border rounded"><Copy className="h-4 w-4" /></button>
            </div>
            <button onClick={() => setCreatedKey(null)} className="w-full mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg">확인</button>
          </div>
        </div>
      )}

      {showCreateLangflowKey && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h3 className="text-lg font-semibold mb-3">Langflow API 키 생성</h3>
            <form onSubmit={createLangflowApiKey} className="space-y-3">
              <input placeholder="이름(선택)" value={newLangflowKey.name} onChange={(e) => setNewLangflowKey({ name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowCreateLangflowKey(false)} className="px-3 py-2 border rounded-lg">취소</button><button className="px-3 py-2 bg-primary text-primary-foreground rounded-lg">생성</button></div>
            </form>
          </div>
        </div>
      )}

      {createdLangflowKey && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h3 className="text-lg font-semibold mb-2">Langflow API 키 생성 완료</h3>
            <p className="text-sm text-muted-foreground mb-2">보안을 위해 지금 복사하세요.</p>
            <div className="flex gap-2 items-center">
              <code className="flex-1 p-2 border rounded bg-muted text-xs break-all">{createdLangflowKey}</code>
              <button onClick={() => navigator.clipboard.writeText(createdLangflowKey)} className="p-2 border rounded"><Copy className="h-4 w-4" /></button>
            </div>
            <button onClick={() => setCreatedLangflowKey(null)} className="w-full mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg">확인</button>
          </div>
        </div>
      )}

      {showCreateSecret && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h3 className="text-lg font-semibold mb-3">시크릿 추가</h3>
            <form onSubmit={createSecret} className="space-y-3">
              <input placeholder="시크릿 이름" value={newSecret.name} onChange={(e) => setNewSecret({ ...newSecret, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" required />
              <select value={newSecret.project_id} onChange={(e) => setNewSecret({ ...newSecret, project_id: e.target.value })} className="w-full px-3 py-2 border rounded-lg" required>
                <option value="">프로젝트 선택</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input placeholder="값" value={newSecret.value} onChange={(e) => setNewSecret({ ...newSecret, value: e.target.value })} className="w-full px-3 py-2 border rounded-lg" required />
              <textarea placeholder="설명(선택)" value={newSecret.description} onChange={(e) => setNewSecret({ ...newSecret, description: e.target.value })} className="w-full px-3 py-2 border rounded-lg" rows={2} />
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowCreateSecret(false)} className="px-3 py-2 border rounded-lg">취소</button><button className="px-3 py-2 bg-primary text-primary-foreground rounded-lg">추가</button></div>
            </form>
          </div>
        </div>
      )}

      {showInvite && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h3 className="text-lg font-semibold mb-3">멤버 초대</h3>
            <form onSubmit={inviteMember} className="space-y-3">
              <input type="email" placeholder="이메일" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" required />
              <input placeholder="이름(선택)" value={invite.full_name} onChange={(e) => setInvite({ ...invite, full_name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })} className="w-full px-3 py-2 border rounded-lg">
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowInvite(false)} className="px-3 py-2 border rounded-lg">취소</button><button className="px-3 py-2 bg-primary text-primary-foreground rounded-lg">초대</button></div>
            </form>
          </div>
        </div>
      )}

      {inviteResult && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h3 className="text-lg font-semibold mb-2">초대 완료</h3>
            <p className="text-sm mb-2"><strong>{inviteResult.email}</strong> 사용자 초대가 완료되었습니다.</p>
            <p className="text-sm text-muted-foreground">임시 비밀번호</p>
            <code className="block mt-1 p-2 border rounded bg-muted text-sm">{inviteResult.temp_password}</code>
            <button onClick={() => setInviteResult(null)} className="w-full mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg">확인</button>
          </div>
        </div>
      )}
    </div>
  )
}
