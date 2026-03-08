'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, Key, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { apiKeysApi, langflowApiKeysApi } from '@/lib/api'

interface APIKey {
  id: string
  project_id: string
  key_prefix: string
  name: string | null
  rate_limit: number
  is_active: boolean
  last_used_at: string | null
}

interface LangflowAPIKey {
  id: string
  user_id: string
  key_prefix: string
  name: string | null
  is_active: boolean
  total_uses: number
  last_used_at: string | null
}

export default function APIKeysPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [apiKeys, setAPIKeys] = useState<APIKey[]>([])
  const [showCreateInternalModal, setShowCreateInternalModal] = useState(false)
  const [newInternalKey, setNewInternalKey] = useState({ name: '', project_id: '', rate_limit: 100 })
  const [createdInternalKey, setCreatedInternalKey] = useState<string | null>(null)

  const [langflowKeys, setLangflowKeys] = useState<LangflowAPIKey[]>([])
  const [showCreateLangflowModal, setShowCreateLangflowModal] = useState(false)
  const [newLangflowKey, setNewLangflowKey] = useState({ name: '' })
  const [createdLangflowKey, setCreatedLangflowKey] = useState<string | null>(null)

  const [copied, setCopied] = useState(false)

  useEffect(() => {
    void loadData()
  }, [])

  const loadData = async () => {
    try {
      setErrorMessage(null)
      const [internalRes, langflowRes] = await Promise.all([
        apiKeysApi.list(),
        langflowApiKeysApi.list(),
      ])
      setAPIKeys(internalRes.data)
      setLangflowKeys(langflowRes.data)
    } catch (error) {
      console.error('API 키 조회 실패:', error)
      setErrorMessage('API 키 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateInternalKey = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const response = await apiKeysApi.create(newInternalKey)
      setCreatedInternalKey(response.data.secret)
      setShowCreateInternalModal(false)
      await loadData()
      setSuccessMessage('내부 API 키를 생성했습니다.')
    } catch (error) {
      console.error('내부 API 키 생성 실패:', error)
      setErrorMessage('내부 API 키 생성에 실패했습니다.')
    }
  }

  const handleCreateLangflowKey = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      const response = await langflowApiKeysApi.create(newLangflowKey)
      setCreatedLangflowKey(response.data.secret)
      setShowCreateLangflowModal(false)
      setNewLangflowKey({ name: '' })
      await loadData()
      setSuccessMessage('Langflow API 키를 생성했습니다.')
    } catch (error) {
      console.error('Langflow API 키 생성 실패:', error)
      setErrorMessage('Langflow API 키 생성에 실패했습니다.')
    }
  }

  const handleRevokeInternalKey = async (id: string) => {
    if (!confirm('이 내부 API 키를 폐기하시겠습니까?')) return
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await apiKeysApi.revoke(id)
      await loadData()
      setSuccessMessage('내부 API 키를 폐기했습니다.')
    } catch (error) {
      console.error('내부 API 키 폐기 실패:', error)
      setErrorMessage('내부 API 키 폐기에 실패했습니다.')
    }
  }

  const handleRevokeLangflowKey = async (id: string) => {
    if (!confirm('이 Langflow API 키를 폐기하시겠습니까?')) return
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await langflowApiKeysApi.revoke(id)
      await loadData()
      setSuccessMessage('Langflow API 키를 폐기했습니다.')
    } catch (error) {
      console.error('Langflow API 키 폐기 실패:', error)
      setErrorMessage('Langflow API 키 폐기에 실패했습니다.')
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">API 키</h1>
          <p className="text-muted-foreground">내부 서비스 및 Langflow API 키를 생성하고 폐기합니다.</p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          새로고침
        </button>
      </div>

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

      {loading ? (
        <div className="text-center py-8">로딩 중...</div>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">내부 서비스 API 키</h2>
              <button
                onClick={() => setShowCreateInternalModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                생성
              </button>
            </div>

            {apiKeys.length === 0 ? (
              <div className="surface-card text-center py-8">
                <Key className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">내부 API 키가 없습니다.</p>
              </div>
            ) : (
              <div className="data-table-wrap">
                <table className="w-full">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium">이름</th>
                      <th className="px-4 py-3 text-left font-medium">접두사</th>
                      <th className="px-4 py-3 text-left font-medium">요청 제한</th>
                      <th className="px-4 py-3 text-left font-medium">상태</th>
                      <th className="px-4 py-3 text-left font-medium">마지막 사용</th>
                      <th className="px-4 py-3 text-right font-medium">작업</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiKeys.map((key) => (
                      <tr key={key.id} className="border-t hover:bg-muted/50">
                        <td className="px-4 py-3">{key.name || '-'}</td>
                        <td className="px-4 py-3 font-mono text-sm">{key.key_prefix}...</td>
                        <td className="px-4 py-3">{key.rate_limit}/분</td>
                        <td className="px-4 py-3">
                          {key.is_active ? (
                            <span className="inline-flex items-center gap-1 text-green-600">
                              <Check className="h-4 w-4" />
                              활성
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-600">
                              <X className="h-4 w-4" />
                              폐기됨
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {key.last_used_at ? new Date(key.last_used_at).toLocaleString() : '사용 이력 없음'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {key.is_active && (
                            <button
                              onClick={() => handleRevokeInternalKey(key.id)}
                              className="p-1 hover:bg-muted rounded text-destructive"
                              title="폐기"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Langflow API 키</h2>
              <button
                onClick={() => setShowCreateLangflowModal(true)}
                className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-muted"
              >
                <Plus className="h-4 w-4" />
                생성
              </button>
            </div>

            {langflowKeys.length === 0 ? (
              <div className="surface-card text-center py-8">
                <Key className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">Langflow API 키가 없습니다.</p>
              </div>
            ) : (
              <div className="data-table-wrap">
                <table className="w-full">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium">이름</th>
                      <th className="px-4 py-3 text-left font-medium">접두사</th>
                      <th className="px-4 py-3 text-left font-medium">사용 횟수</th>
                      <th className="px-4 py-3 text-left font-medium">마지막 사용</th>
                      <th className="px-4 py-3 text-left font-medium">상태</th>
                      <th className="px-4 py-3 text-right font-medium">작업</th>
                    </tr>
                  </thead>
                  <tbody>
                    {langflowKeys.map((key) => (
                      <tr key={key.id} className="border-t hover:bg-muted/50">
                        <td className="px-4 py-3">{key.name || '-'}</td>
                        <td className="px-4 py-3 font-mono text-sm">{key.key_prefix}...</td>
                        <td className="px-4 py-3">{key.total_uses}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {key.last_used_at ? new Date(key.last_used_at).toLocaleString() : '사용 이력 없음'}
                        </td>
                        <td className="px-4 py-3">
                          {key.is_active ? (
                            <span className="inline-flex items-center gap-1 text-green-600">
                              <Check className="h-4 w-4" />
                              활성
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-600">
                              <X className="h-4 w-4" />
                              폐기됨
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {key.is_active && (
                            <button
                              onClick={() => handleRevokeLangflowKey(key.id)}
                              className="p-1 hover:bg-muted rounded text-destructive"
                              title="폐기"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {showCreateInternalModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">내부 API 키 생성</h2>
            <form onSubmit={handleCreateInternalKey} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">이름 (선택)</label>
                <input
                  type="text"
                  value={newInternalKey.name}
                  onChange={(e) => setNewInternalKey({ ...newInternalKey, name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  placeholder="예: 배포 서버 키"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">프로젝트 ID</label>
                <input
                  type="text"
                  value={newInternalKey.project_id}
                  onChange={(e) => setNewInternalKey({ ...newInternalKey, project_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">요청 제한 (요청/분)</label>
                <input
                  type="number"
                  value={newInternalKey.rate_limit}
                  onChange={(e) =>
                    setNewInternalKey({ ...newInternalKey, rate_limit: parseInt(e.target.value, 10) || 100 })
                  }
                  className="w-full px-3 py-2 border rounded-lg"
                  min={1}
                />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCreateInternalModal(false)} className="px-4 py-2 border rounded-lg">
                  취소
                </button>
                <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-lg">
                  생성
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCreateLangflowModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">Langflow API 키 생성</h2>
            <form onSubmit={handleCreateLangflowKey} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">이름 (선택)</label>
                <input
                  type="text"
                  value={newLangflowKey.name}
                  onChange={(e) => setNewLangflowKey({ name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  placeholder="예: Langflow integration key"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCreateLangflowModal(false)} className="px-4 py-2 border rounded-lg">
                  취소
                </button>
                <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-lg">
                  생성
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {(createdInternalKey || createdLangflowKey) && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">API 키 생성 완료</h2>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
              <p className="text-sm text-yellow-800 font-medium mb-2">
                보안을 위해 지금 복사하세요. 이후에는 다시 확인할 수 없습니다.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 p-2 bg-white border rounded text-sm font-mono break-all">
                  {createdInternalKey || createdLangflowKey}
                </code>
                <button
                  onClick={() => copyToClipboard(createdInternalKey || createdLangflowKey || '')}
                  className="p-2 hover:bg-yellow-100 rounded"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              onClick={() => {
                setCreatedInternalKey(null)
                setCreatedLangflowKey(null)
              }}
              className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
