'use client'

import { useState, useEffect } from 'react'
import { CheckCircle, XCircle, Clock, Send, MessageSquare, User } from 'lucide-react'
import { approvalsApi, deploymentsApi } from '@/lib/api'

interface ApprovalRequest {
  id: string
  deployment_id: string
  requested_by: string
  notes: string
  status: string
  approved_by?: string
  approval_notes?: string
  rejected_by?: string
  rejection_reason?: string
  created_at: string
  updated_at: string
}

interface Deployment {
  id: string
  flow_id: string
  environment: string
  status: string
}

export default function 승인Page() {
  const [deployments, setDeployments] = useState<Deployment[]>([])
  const [selectedDeployment, setSelectedDeployment] = useState('')
  const [approvals, set승인] = useState<ApprovalRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [show승인Modal, setShow승인Modal] = useState(false)
  const [show반려Modal, setShow반려Modal] = useState(false)
  const [selectedApproval, setSelectedApproval] = useState<ApprovalRequest | null>(null)
  const [request메모, setRequest메모] = useState('')
  const [approve메모, set승인메모] = useState('')
  const [rejectReason, set반려Reason] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    loadDeployments()
  }, [])

  useEffect(() => {
    if (selectedDeployment) {
      load승인()
    }
  }, [selectedDeployment])

  const loadDeployments = async () => {
    try {
      const response = await deploymentsApi.list()
      // Only show prod deployments that might need approval
      const prodDeployments = response.data.filter((d: Deployment) => d.environment === 'prod')
      setDeployments(prodDeployments)
      if (prodDeployments.length > 0) {
        setSelectedDeployment(prodDeployments[0].id)
      }
    } catch (error) {
      console.error('실패 to load deployments:', error)
      setErrorMessage('배포 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const load승인 = async () => {
    try {
      const response = await approvalsApi.list(selectedDeployment)
      set승인(response.data)
    } catch (error) {
      console.error('실패 to load approvals:', error)
      setErrorMessage('승인 요청 목록을 불러오지 못했습니다.')
    }
  }

  const handleRequestApproval = async () => {
    if (!selectedDeployment || !request메모) return
    setErrorMessage(null)
    try {
      await approvalsApi.create(selectedDeployment, {
        requested_by: 'user',
        notes: request메모
      })
      setShowRequestModal(false)
      setRequest메모('')
      load승인()
    } catch (error) {
      console.error('실패 to request approval:', error)
      setErrorMessage('승인 요청 제출에 실패했습니다.')
    }
  }

  const handle승인 = async () => {
    if (!selectedApproval || !approve메모) return
    setErrorMessage(null)
    try {
      await approvalsApi.approve(selectedDeployment, selectedApproval.id, {
        approved_by: 'approver',
        notes: approve메모
      })
      setShow승인Modal(false)
      set승인메모('')
      setSelectedApproval(null)
      load승인()
    } catch (error) {
      console.error('실패 to approve:', error)
      setErrorMessage('승인 처리에 실패했습니다.')
    }
  }

  const handle반려 = async () => {
    if (!selectedApproval || !rejectReason) return
    setErrorMessage(null)
    try {
      await approvalsApi.reject(selectedDeployment, selectedApproval.id, {
        rejected_by: 'approver',
        reason: rejectReason
      })
      setShow반려Modal(false)
      set반려Reason('')
      setSelectedApproval(null)
      load승인()
    } catch (error) {
      console.error('실패 to reject:', error)
      setErrorMessage('반려 처리에 실패했습니다.')
    }
  }

  const filtered승인 = approvals.filter(a => 
    filter === 'all' || a.status === filter
  )

  const pendingCount = approvals.filter(a => a.status === 'pending').length
  const approvedCount = approvals.filter(a => a.status === 'approved').length
  const rejectedCount = approvals.filter(a => a.status === 'rejected').length

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle className="h-5 w-5 text-green-600" />
      case 'rejected':
        return <XCircle className="h-5 w-5 text-red-600" />
      default:
        return <Clock className="h-5 w-5 text-yellow-600" />
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-green-100 text-green-800'
      case 'rejected':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-yellow-100 text-yellow-800'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Clock className="h-12 w-12 mx-auto text-muted-foreground animate-pulse" />
          <p className="mt-4 text-muted-foreground">로딩 중...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">승인</h1>
          <p className="text-muted-foreground mt-1">운영 배포를 검토하고 승인합니다</p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Deployment Selector */}
      <div className="flex items-center gap-4">
        <div className="w-80">
          <label className="block text-sm font-medium mb-1">운영 배포</label>
          <select
            value={selectedDeployment}
            onChange={(e) => setSelectedDeployment(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg"
          >
            <option value="">배포 선택</option>
            {deployments.map((deployment) => (
              <option key={deployment.id} value={deployment.id}>
                {deployment.flow_id.slice(0, 8)}... - {deployment.environment.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        {selectedDeployment && (
          <button
            onClick={() => setShowRequestModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 mt-5"
          >
            <Send className="h-4 w-4" />
            승인 요청
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="surface-card flex flex-wrap gap-2 p-3">
        {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-4 py-2 rounded-lg ${
              filter === status
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted hover:bg-muted/80'
            }`}
          >
            {status === 'all' ? '전체' : status === 'pending' ? '대기' : status === 'approved' ? '승인' : '반려'}
            <span className="ml-2 text-sm opacity-70">
              ({status === 'all' ? approvals.length : 
                status === 'pending' ? pendingCount :
                status === 'approved' ? approvedCount : rejectedCount})
            </span>
          </button>
        ))}
      </div>

      {/* Approval Requests List */}
      {selectedDeployment ? (
        filtered승인.length === 0 ? (
          <div className="text-center py-12">
            <CheckCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">승인 요청이 없습니다</p>
            <button
              onClick={() => setShowRequestModal(true)}
              className="mt-4 text-primary hover:underline"
            >
              이 배포에 대한 승인 요청
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered승인.map((approval) => (
              <div key={approval.id} className="border rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    {getStatusIcon(approval.status)}
                    <span className={`px-2 py-1 rounded text-sm ${getStatusBadge(approval.status)}`}>
                      {approval.status.toUpperCase()}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      요청자: {approval.requested_by}
                    </span>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {new Date(approval.created_at).toLocaleString()}
                  </span>
                </div>

                {approval.notes && (
                  <div className="flex items-start gap-2 mb-3 text-sm">
                    <MessageSquare className="h-4 w-4 mt-0.5 text-muted-foreground" />
                    <p>{approval.notes}</p>
                  </div>
                )}

                {approval.status === 'approved' && approval.approval_notes && (
                  <div className="bg-green-50 p-3 rounded text-sm">
                    <p className="font-medium">승인자: {approval.approved_by}:</p>
                    <p>{approval.approval_notes}</p>
                  </div>
                )}

                {approval.status === 'rejected' && approval.rejection_reason && (
                  <div className="bg-red-50 p-3 rounded text-sm">
                    <p className="font-medium">반려자: {approval.rejected_by}:</p>
                    <p>{approval.rejection_reason}</p>
                  </div>
                )}

                {approval.status === 'pending' && (
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={() => {
                        setSelectedApproval(approval)
                        setShow승인Modal(true)
                      }}
                      className="flex items-center gap-2 px-3 py-1.5 bg-green-600 text-white rounded hover:bg-green-700"
                    >
                      <CheckCircle className="h-4 w-4" />
                      승인
                    </button>
                    <button
                      onClick={() => {
                        setSelectedApproval(approval)
                        setShow반려Modal(true)
                      }}
                      className="flex items-center gap-2 px-3 py-1.5 bg-red-600 text-white rounded hover:bg-red-700"
                    >
                      <XCircle className="h-4 w-4" />
                      반려
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="text-center py-12">
          <User className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <p className="text-muted-foreground">배포를 선택해 승인 요청을 확인하세요</p>
        </div>
      )}

      {/* 승인 요청 Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">승인 요청</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">메모</label>
                <textarea
                  value={request메모}
                  onChange={(e) => setRequest메모(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                  rows={4}
                  placeholder="변경 사항과 승인 요청 사유를 입력하세요."
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowRequestModal(false)}
                  className="px-4 py-2 border rounded-lg"
                >
                  취소
                </button>
                <button
                  onClick={handleRequestApproval}
                  disabled={!request메모}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  요청 제출
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 승인 Modal */}
      {show승인Modal && selectedApproval && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">배포 승인</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">승인 메모</label>
                <textarea
                  value={approve메모}
                  onChange={(e) => set승인메모(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                  rows={3}
                  placeholder="승인 코멘트를 입력하세요."
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShow승인Modal(false)}
                  className="px-4 py-2 border rounded-lg"
                >
                  취소
                </button>
                <button
                  onClick={handle승인}
                  disabled={!approve메모}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  승인
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 반려 Modal */}
      {show반려Modal && selectedApproval && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <h2 className="text-xl font-bold mb-4">배포 반려</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">반려 사유</label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => set반려Reason(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                  rows={3}
                  placeholder="반려 사유를 입력하세요."
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShow반려Modal(false)}
                  className="px-4 py-2 border rounded-lg"
                >
                  취소
                </button>
                <button
                  onClick={handle반려}
                  disabled={!rejectReason}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  반려
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}




