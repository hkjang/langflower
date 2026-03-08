'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Edit, Trash2, Plus, GitBranch, Clock, Play, Tag, RotateCcw } from 'lucide-react'
import { flowsApi, versionsApi, executionApi, projectsApi } from '@/lib/api'

interface 플로우 {
  id: string
  name: string
  description: string | null
  project_id: string
  langflow_id: string | null
  is_valid: boolean
  tags: string[]
  created_at: string
  updated_at: string
}

interface 플로우Version {
  id: string
  flow_id: string
  version_type: string
  version_number: number
  version_tag: string | null
  release_notes: string | null
  is_current: boolean
  created_at: string
}

interface 프로젝트 {
  id: string
  name: string
}

export default function 플로우DetailPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [flow, set플로우] = useState<플로우 | null>(null)
  const [versions, setVersions] = useState<플로우Version[]>([])
  const [project, set프로젝트] = useState<프로젝트 | null>(null)
  const [loading, setLoading] = useState(true)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showTestModal, setShowTestModal] = useState(false)
  const [showVersionModal, setShowVersionModal] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [test입력, setTest입력] = useState('')
  const [test출력, setTest출력] = useState('')
  const [testLoading, setTestLoading] = useState(false)
  const [versionLoading, setVersionLoading] = useState(false)

  useEffect(() => {
    load플로우()
  }, [params.id])

  const load플로우 = async () => {
    try {
      const [flowRes, versionsRes] = await Promise.all([
        flowsApi.get(params.id),
        versionsApi.list(params.id)
      ])
      set플로우(flowRes.data)
      setVersions(versionsRes.data)
      setEditName(flowRes.data.name)
      setEditDescription(flowRes.data.description || '')
      
      // Load project
      if (flowRes.data.project_id) {
        const projectRes = await projectsApi.get(flowRes.data.project_id)
        set프로젝트(projectRes.data)
      }
    } catch (error) {
      console.error('실패 to load flow:', error)
      router.push('/flows')
    } finally {
      setLoading(false)
    }
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await flowsApi.update(params.id, {
        name: editName,
        description: editDescription || undefined
      })
      setShowEditModal(false)
      load플로우()
    } catch (error) {
      console.error('실패 to update flow:', error)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this flow?')) return
    try {
      await flowsApi.delete(params.id)
      router.push('/flows')
    } catch (error) {
      console.error('실패 to delete flow:', error)
    }
  }

  const handleTest = async () => {
    if (!test입력.trim()) return
    setTestLoading(true)
    try {
      const res = await executionApi.execute(params.id, { input_text: test입력 })
      setTest출력(res.data.output_text || res.data.response || 'No output')
    } catch (error) {
      console.error('실패 to execute flow:', error)
      setTest출력('Error: 실패 to execute flow')
    } finally {
      setTestLoading(false)
    }
  }

  const handleCreateVersion = async () => {
    setVersionLoading(true)
    try {
      await versionsApi.create(params.id, { version_type: 'draft' })
      setShowVersionModal(false)
      load플로우()
    } catch (error) {
      console.error('실패 to create version:', error)
    } finally {
      setVersionLoading(false)
    }
  }

  const handle릴리스 = async (versionId: string) => {
    try {
      await versionsApi.release(params.id, versionId, { version_tag: `v${Date.now()}` })
      load플로우()
    } catch (error) {
      console.error('실패 to release version:', error)
    }
  }

  const handle롤백 = async (versionId: string) => {
    if (!confirm('Are you sure you want to rollback to this version?')) return
    try {
      await versionsApi.rollback(params.id, versionId)
      load플로우()
    } catch (error) {
      console.error('실패 to rollback:', error)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">로딩 중...</div>
      </div>
    )
  }

  if (!flow) return null

  const currentVersion = versions.find(v => v.is_current)

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <Link href="/flows" className="flex items-center text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="w-4 h-4 mr-1" />
          플로우 목록으로
        </Link>
      </div>

      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold">{flow.name}</h1>
          {project && (
            <Link href={`/projects/${project.id}`} className="text-sm text-muted-foreground hover:text-primary">
              {project.name}
            </Link>
          )}
          <p className="text-muted-foreground mt-1">{flow.description || '설명 없음'}</p>
          <div className="flex gap-2 mt-2">
            {flow.tags.map((tag, i) => (
              <span key={i} className="px-2 py-1 bg-secondary text-xs rounded">{tag}</span>
            ))}
            {flow.is_valid && (
              <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded">Valid</span>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowTestModal(true)} className="flex items-center gap-2 px-4 py-2 border rounded hover:bg-muted">
            <Play className="w-4 h-4" />
            Test
          </button>
          <button onClick={() => setShowEditModal(true)} className="flex items-center gap-2 px-4 py-2 border rounded hover:bg-muted">
            <Edit className="w-4 h-4" />
            Edit
          </button>
          <button onClick={handleDelete} className="flex items-center gap-2 px-4 py-2 border rounded hover:bg-red-50 text-red-500">
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border rounded-lg p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <GitBranch className="w-5 h-5" />
              Versions ({versions.length})
            </h2>
            <button onClick={() => setShowVersionModal(true)} className="flex items-center gap-1 text-sm text-primary hover:underline">
              <Plus className="w-4 h-4" />
              New Version
            </button>
          </div>
          
          {currentVersion && (
            <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded">
              <div className="flex justify-between items-center">
                <div>
                  <span className="font-medium">현재: {currentVersion.version_tag || `v${currentVersion.version_number}`}</span>
                  <span className="text-sm text-muted-foreground ml-2">({currentVersion.version_type})</span>
                </div>
              </div>
            </div>
          )}

          {versions.length === 0 ? (
            <p className="text-muted-foreground">아직 버전이 없습니다</p>
          ) : (
            <div className="space-y-2">
              {versions.map(version => (
                <div key={version.id} className={`p-3 border rounded ${version.is_current ? 'bg-green-50 border-green-200' : ''}`}>
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="font-medium">
                        {version.version_tag || `Version ${version.version_number}`}
                        {version.is_current && <span className="ml-2 text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded">현재</span>}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {version.version_type} ? {new Date(version.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {!version.is_current && version.version_type === 'draft' && (
                        <button onClick={() => handle릴리스(version.id)} className="p-1 text-green-600 hover:bg-green-100 rounded" title="릴리스">
                          <Tag className="w-4 h-4" />
                        </button>
                      )}
                      <button onClick={() => handle롤백(version.id)} className="p-1 text-blue-600 hover:bg-blue-100 rounded" title="롤백">
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border rounded-lg p-6">
          <h2 className="text-xl font-semibold flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5" />
            상세 정보
          </h2>
          <div className="space-y-3">
            <div>
              <div className="text-sm text-muted-foreground">ID</div>
              <div className="font-mono text-sm">{flow.id}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Langflow ID</div>
              <div className="font-mono text-sm">{flow.langflow_id || 'Not linked'}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Created</div>
              <div>{new Date(flow.created_at).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Updated</div>
              <div>{new Date(flow.updated_at).toLocaleString()}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">플로우 수정</h2>
            <form onSubmit={handleUpdate}>
              <div className="mb-4">
                <label className="block text-sm font-medium mb-1">Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="w-full px-3 py-2 border rounded"
                  required
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 border rounded"
                  rows={3}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowEditModal(false)} className="px-4 py-2 border rounded">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Test Modal */}
      {showTestModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-lg">
            <h2 className="text-xl font-semibold mb-4">플로우 테스트</h2>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">입력</label>
              <textarea
                value={test입력}
                onChange={e => setTest입력(e.target.value)}
                className="w-full px-3 py-2 border rounded"
                rows={3}
                placeholder="Enter test input..."
              />
            </div>
            <button
              onClick={handleTest}
              disabled={testLoading || !test입력.trim()}
              className="w-full px-4 py-2 bg-primary text-primary-foreground rounded mb-4 disabled:opacity-50"
            >
              {testLoading ? '실행 중...' : 'Run'}
            </button>
            {test출력 && (
              <div>
                <label className="block text-sm font-medium mb-1">출력</label>
                <div className="p-3 bg-muted rounded whitespace-pre-wrap">{test출력}</div>
              </div>
            )}
            <div className="flex justify-end mt-4">
              <button onClick={() => { setShowTestModal(false); setTest출력(''); }} className="px-4 py-2 border rounded">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Version Modal */}
      {showVersionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">새 버전 생성</h2>
            <p className="text-muted-foreground mb-4">Create a new draft version of this flow?</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowVersionModal(false)} className="px-4 py-2 border rounded">Cancel</button>
              <button onClick={handleCreateVersion} disabled={versionLoading} className="px-4 py-2 bg-primary text-primary-foreground rounded disabled:opacity-50">
                {versionLoading ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}




