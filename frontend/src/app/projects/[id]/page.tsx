'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Edit, Trash2, Plus, GitBranch, Clock, Settings } from 'lucide-react'
import { projectsApi, flowsApi, deploymentsApi } from '@/lib/api'

interface 프로젝트 {
  id: string
  name: string
  description: string | null
  tags: string[]
  created_at: string
  updated_at: string
}

interface 플로우 {
  id: string
  name: string
  description: string | null
  project_id: string
  is_valid: boolean
  created_at: string
}

interface Deployment {
  id: string
  flow_id: string
  environment: string
  status: string
  is_active: boolean
  deployed_at: string | null
}

export default function 프로젝트DetailPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [project, set프로젝트] = useState<프로젝트 | null>(null)
  const [flows, set플로우] = useState<플로우[]>([])
  const [deployments, setDeployments] = useState<Deployment[]>([])
  const [loading, setLoading] = useState(true)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')

  useEffect(() => {
    load프로젝트()
  }, [params.id])

  const load프로젝트 = async () => {
    try {
      const [projectRes, flowsRes, deploymentsRes] = await Promise.all([
        projectsApi.get(params.id),
        flowsApi.list({ project_id: params.id }),
        deploymentsApi.list({ project_id: params.id })
      ])
      set프로젝트(projectRes.data)
      set플로우(flowsRes.data)
      setDeployments(deploymentsRes.data)
      setEditName(projectRes.data.name)
      setEditDescription(projectRes.data.description || '')
    } catch (error) {
      console.error('실패 to load project:', error)
      router.push('/projects')
    } finally {
      setLoading(false)
    }
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await projectsApi.update(params.id, {
        name: editName,
        description: editDescription || undefined
      })
      setShowEditModal(false)
      load프로젝트()
    } catch (error) {
      console.error('실패 to update project:', error)
    }
  }

  const handleDelete = async () => {
    if (!confirm('이 프로젝트를 Delete하시겠습니까?')) return
    try {
      await projectsApi.delete(params.id)
      router.push('/projects')
    } catch (error) {
      console.error('실패 to delete project:', error)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">로딩 중...</div>
      </div>
    )
  }

  if (!project) return null

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <Link href="/projects" className="flex items-center text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="w-4 h-4 mr-1" />
          프로젝트 목록으로
        </Link>
      </div>

      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold">{project.name}</h1>
          <p className="text-muted-foreground mt-1">{project.description || '설명 없음'}</p>
          <div className="flex gap-2 mt-2">
            {project.tags.map((tag, i) => (
              <span key={i} className="px-2 py-1 bg-secondary text-xs rounded">{tag}</span>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowEditModal(true)} className="flex items-center gap-2 px-4 py-2 border rounded hover:bg-muted">
            <Edit className="w-4 h-4" />
            수정
          </button>
          <button onClick={handleDelete} className="flex items-center gap-2 px-4 py-2 border rounded hover:bg-red-50 text-red-500">
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border rounded-lg p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <GitBranch className="w-5 h-5" />
              플로우 ({flows.length})
            </h2>
            <Link href={`/flows?project=${project.id}`} className="flex items-center gap-1 text-sm text-primary hover:underline">
              <Plus className="w-4 h-4" />
              플로우 추가
            </Link>
          </div>
          {flows.length === 0 ? (
            <p className="text-muted-foreground">이 프로젝트에 플로우가 없습니다</p>
          ) : (
            <div className="space-y-2">
              {flows.map(flow => (
                <Link key={flow.id} href={`/flows/${flow.id}`} className="block p-3 border rounded hover:bg-muted">
                  <div className="font-medium">{flow.name}</div>
                  <div className="text-sm text-muted-foreground">{flow.description || '설명 없음'}</div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="border rounded-lg p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Clock className="w-5 h-5" />
              배포 ({deployments.length})
            </h2>
            <Link href={`/deployments?project=${project.id}`} className="flex items-center gap-1 text-sm text-primary hover:underline">
              <Plus className="w-4 h-4" />
              Add Deployment
            </Link>
          </div>
          {deployments.length === 0 ? (
            <p className="text-muted-foreground">이 프로젝트에는 배포가 없습니다</p>
          ) : (
            <div className="space-y-2">
              {deployments.map(dep => (
                <div key={dep.id} className="p-3 border rounded">
                  <div className="font-medium">{dep.environment}</div>
                  <div className="text-sm text-muted-foreground">상태: {dep.status}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showEditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">프로젝트 수정</h2>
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
    </div>
  )
}




