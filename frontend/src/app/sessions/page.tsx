'use client'

import { useState, useEffect } from 'react'
import { History, Trash2, MessageSquare, Clock, User, X, ChevronRight, Search } from 'lucide-react'
import { sessionsApi, projectsApi, flowsApi } from '@/lib/api'

interface Session {
  id: string
  project_id: string
  flow_id: string
  external_user_id: string | null
  status: string
  created_at: string
  updated_at: string
  last_message_at: string | null
}

interface SessionMessage {
  id: string
  session_id: string
  role: string
  content: string
  created_at: string
}

interface 프로젝트 {
  id: string
  name: string
}

interface 플로우 {
  id: string
  name: string
}

export default function SessionPage() {
  const [sessions, setSession] = useState<Session[]>([])
  const [projects, set프로젝트s] = useState<프로젝트[]>([])
  const [flows, set플로우] = useState<플로우[]>([])
  const [loading, setLoading] = useState(true)
  const [selected프로젝트, setSelected프로젝트] = useState('')
  const [selected플로우, setSelected플로우] = useState('')
  const [selectedSession, setSelectedSession] = useState<Session | null>(null)
  const [messages, setMessages] = useState<SessionMessage[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    load프로젝트s()
  }, [])

  useEffect(() => {
    if (selected프로젝트 || selected플로우) {
      loadSession()
    }
  }, [selected프로젝트, selected플로우])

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

  const load플로우 = async (projectId: string) => {
    try {
      const response = await flowsApi.list({ project_id: projectId })
      set플로우(response.data)
    } catch (error) {
      console.error('실패 to load flows:', error)
      setErrorMessage('플로우 목록을 불러오지 못했습니다.')
    }
  }

  const loadSession = async () => {
    try {
      setLoading(true)
      const params: { project_id?: string; flow_id?: string } = {}
      if (selected프로젝트) params.project_id = selected프로젝트
      if (selected플로우) params.flow_id = selected플로우
      
      const response = await sessionsApi.list(params)
      setSession(response.data)
    } catch (error) {
      console.error('실패 to load sessions:', error)
      setErrorMessage('세션 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const loadMessages = async (sessionId: string) => {
    try {
      setMessagesLoading(true)
      const response = await sessionsApi.history(sessionId)
      setMessages(response.data)
    } catch (error) {
      console.error('실패 to load messages:', error)
      setErrorMessage('세션 메시지를 불러오지 못했습니다.')
    } finally {
      setMessagesLoading(false)
    }
  }

  const handleSelectSession = (session: Session) => {
    setSelectedSession(session)
    loadMessages(session.id)
  }

  const handleDeleteSession = async (sessionId: string) => {
    if (!confirm('이 세션을 삭제하시겠습니까? 모든 대화 이력이 삭제됩니다.')) return
    try {
      await sessionsApi.delete(sessionId)
      if (selectedSession?.id === sessionId) {
        setSelectedSession(null)
        setMessages([])
      }
      loadSession()
    } catch (error) {
      console.error('실패 to delete session:', error)
      setErrorMessage('세션 삭제에 실패했습니다.')
    }
  }

  const handle프로젝트Change = (projectId: string) => {
    setSelected프로젝트(projectId)
    setSelected플로우('')
    setSelectedSession(null)
    setMessages([])
    load플로우(projectId)
  }

  const filteredSession = sessions.filter(s => 
    s.external_user_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.id.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const get플로우Name = (flowId: string) => {
    const flow = flows.find(f => f.id === flowId)
    return flow?.name || flowId.slice(0, 8) + '...'
  }

  const get프로젝트Name = (projectId: string) => {
    const project = projects.find(p => p.id === projectId)
    return project?.name || projectId.slice(0, 8) + '...'
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">세션</h1>
          <p className="text-muted-foreground mt-1">대화 세션을 관리합니다</p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-64">
          <label className="block text-sm font-medium mb-1">프로젝트</label>
          <select
            value={selected프로젝트}
            onChange={(e) => handle프로젝트Change(e.target.value)}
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

        <div className="w-64">
          <label className="block text-sm font-medium mb-1">플로우</label>
          <select
            value={selected플로우}
            onChange={(e) => setSelected플로우(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg"
            disabled={!selected프로젝트}
          >
            <option value="">전체 플로우</option>
            {flows.map((flow) => (
              <option key={flow.id} value={flow.id}>
                {flow.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 max-w-md">
          <label className="block text-sm font-medium mb-1">검색</label>
          <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="세션 ID 또는 사용자 ID로 검색..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border rounded-lg"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Session List */}
        <div className="border rounded-lg overflow-hidden">
          <div className="bg-muted px-4 py-3 border-b">
            <h2 className="font-semibold">세션 ({filteredSession.length})</h2>
          </div>

          {loading ? (
            <div className="text-center py-8">로딩 중...</div>
          ) : filteredSession.length === 0 ? (
            <div className="text-center py-12">
              <History className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">세션이 없습니다</p>
            </div>
          ) : (
            <div className="divide-y max-h-[600px] overflow-auto">
              {filteredSession.map((session) => (
                <div
                  key={session.id}
                  onClick={() => handleSelectSession(session)}
                  className={`p-4 cursor-pointer hover:bg-muted/50 transition-colors ${
                    selectedSession?.id === session.id ? 'bg-primary/10' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <User className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">
                          {session.external_user_id || '익명 사용자'}
                        </p>
                        <p className="text-xs text-muted-foreground font-mono">
                          {session.id.slice(0, 12)}...
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{get플로우Name(session.flow_id)}</span>
                    <div className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {session.last_message_at 
                        ? new Date(session.last_message_at).toLocaleString()
                        : new Date(session.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      {/* Session 상세 */}
        <div className="border rounded-lg overflow-hidden">
          <div className="bg-muted px-4 py-3 border-b flex items-center justify-between">
            <h2 className="font-semibold">대화</h2>
            {selectedSession && (
              <button
                onClick={() => handleDeleteSession(selectedSession.id)}
                className="p-1 hover:bg-red-100 rounded text-destructive"
                title="세션 삭제"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          {!selectedSession ? (
            <div className="text-center py-12">
              <MessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">대화를 보려면 세션을 선택하세요</p>
            </div>
          ) : messagesLoading ? (
            <div className="text-center py-8">메시지 불러오는 중...</div>
          ) : messages.length === 0 ? (
            <div className="text-center py-12">
              <MessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">이 세션에는 메시지가 없습니다</p>
            </div>
          ) : (
            <div className="p-4 space-y-4 max-h-[600px] overflow-auto">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg p-3 ${
                      message.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    <div className="text-xs font-medium mb-1">
                      {message.role === 'user' ? '나' : '어시스턴트'}
                    </div>
                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    <div className={`text-xs mt-1 ${
                      message.role === 'user' ? 'text-primary-foreground/70' : 'text-muted-foreground'
                    }`}>
                      {new Date(message.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 세션 상세 패널 */}
      {selectedSession && (
        <div className="border rounded-lg p-4 bg-muted/30">
          <h3 className="font-medium mb-3">세션 상세</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">세션 ID</p>
              <p className="font-mono">{selectedSession.id}</p>
            </div>
            <div>
              <p className="text-muted-foreground">프로젝트</p>
              <p>{get프로젝트Name(selectedSession.project_id)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">플로우</p>
              <p>{get플로우Name(selectedSession.flow_id)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">생성일</p>
              <p>{new Date(selectedSession.created_at).toLocaleString()}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}




