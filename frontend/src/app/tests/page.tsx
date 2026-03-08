'use client'

import { useState, useEffect } from 'react'
import { FlaskConical, Plus, Play, Trash2, CheckCircle, XCircle, X, GitBranch, FileText } from 'lucide-react'
import { testsApi, flowsApi } from '@/lib/api'

interface TestCase {
  id: string
  flow_id: string
  name: string
  input_text: string
  expected_output: string | null
  created_at: string
}

interface TestResult {
  id: string
  test_id: string
  test_name: string
  flow_id: string
  status: string
  actual_output: string
  passed: boolean
  executed_at: string
}

interface 플로우 {
  id: string
  name: string
}

export default function 테스트Page() {
  const [flows, set플로우] = useState<플로우[]>([])
  const [selected플로우, setSelected플로우] = useState('')
  const [testCases, setTestCases] = useState<TestCase[]>([])
  const [testResults, setTestResults] = useState<TestResult[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [running테스트, setRunning테스트] = useState(false)
  const [newTest, setNewTest] = useState({ name: '', input_text: '', expected_output: '' })
  const [showResults, setShowResults] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    load플로우()
  }, [])

  useEffect(() => {
    if (selected플로우) {
      loadTestCases()
      setShowResults(false)
    }
  }, [selected플로우])

  const load플로우 = async () => {
    try {
      const response = await flowsApi.list({ flow_kind: 'real' })
      set플로우(response.data)
      if (response.data.length > 0) {
        setSelected플로우(response.data[0].id)
      }
    } catch (error) {
      console.error('실패 to load flows:', error)
      setErrorMessage('플로우 목록을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const loadTestCases = async () => {
    try {
      const response = await testsApi.list(selected플로우)
      setTestCases(response.data)
    } catch (error) {
      console.error('실패 to load test cases:', error)
      setErrorMessage('테스트 케이스를 불러오지 못했습니다.')
    }
  }

  const handleCreateTest = async () => {
    if (!selected플로우 || !newTest.name || !newTest.input_text) return
    setErrorMessage(null)
    try {
      await testsApi.create(selected플로우, {
        name: newTest.name,
        input_text: newTest.input_text,
        expected_output: newTest.expected_output || undefined
      })
      setShowCreateModal(false)
      setNewTest({ name: '', input_text: '', expected_output: '' })
      loadTestCases()
    } catch (error) {
      console.error('실패 to create test:', error)
      setErrorMessage('테스트 생성에 실패했습니다.')
    }
  }

  const handleDeleteTest = async (testId: string) => {
    if (!confirm('이 테스트를 삭제하시겠습니까?')) return
    try {
      await testsApi.delete(selected플로우, testId)
      loadTestCases()
    } catch (error) {
      console.error('실패 to delete test:', error)
      setErrorMessage('테스트 삭제에 실패했습니다.')
    }
  }

  const handleRunAll테스트 = async () => {
    if (!selected플로우 || testCases.length === 0) return
    setRunning테스트(true)
    setErrorMessage(null)
    try {
      const response = await testsApi.runAll(selected플로우)
      setTestResults(response.data.results || [])
      setShowResults(true)
    } catch (error) {
      console.error('실패 to run tests:', error)
      setErrorMessage('전체 테스트 실행에 실패했습니다.')
    } finally {
      setRunning테스트(false)
    }
  }

  const handleRunSingleTest = async (testId: string) => {
    setErrorMessage(null)
    try {
      const response = await testsApi.runOne(selected플로우, testId)
      setTestResults([response.data])
      setShowResults(true)
    } catch (error) {
      console.error('실패 to run test:', error)
      setErrorMessage('테스트 실행에 실패했습니다.')
    }
  }

  const passedCount = testResults.filter(r => r.passed).length
  const failedCount = testResults.filter(r => !r.passed).length

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <FlaskConical className="h-12 w-12 mx-auto text-muted-foreground animate-pulse" />
          <p className="mt-4 text-muted-foreground">로딩 중...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">테스트</h1>
          <p className="text-muted-foreground mt-1">플로우 테스트를 생성하고 실행합니다</p>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* 플로우 Selector */}
      <div className="flex items-center gap-4">
        <div className="w-64">
          <label className="block text-sm font-medium mb-1">플로우 선택</label>
          <select
            value={selected플로우}
            onChange={(e) => setSelected플로우(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg"
          >
            <option value="">플로우 선택</option>
            {flows.map((flow) => (
              <option key={flow.id} value={flow.id}>
                {flow.name}
              </option>
            ))}
          </select>
        </div>

        {selected플로우 && (
          <div className="flex gap-2 mt-5">
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              새 테스트
            </button>
            <button
              onClick={handleRunAll테스트}
              disabled={running테스트 || testCases.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {running테스트 ? '실행 중...' : '전체 테스트 실행'}
            </button>
          </div>
        )}
      </div>

      {/* 테스트 결과 Summary */}
      {showResults && testResults.length > 0 && (
        <div className="bg-muted p-4 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold">테스트 결과</h3>
            <button
              onClick={() => setShowResults(false)}
              className="p-1 hover:bg-muted-foreground/20 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-4">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              <span className="font-medium">{passedCount} 성공</span>
            </div>
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-600" />
              <span className="font-medium">{failedCount} 실패</span>
            </div>
          </div>
        </div>
      )}

      {/* Test Cases List */}
      {selected플로우 ? (
        testCases.length === 0 ? (
          <div className="text-center py-12">
            <FlaskConical className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">아직 테스트 케이스가 없습니다</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-4 text-primary hover:underline"
            >
              첫 번째 테스트 만들기
            </button>
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="w-full">
              <thead className="bg-muted">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">테스트 이름</th>
                  <th className="px-4 py-3 text-left font-medium">입력</th>
                  <th className="px-4 py-3 text-left font-medium">기대 출력</th>
                  <th className="px-4 py-3 text-left font-medium">생성일</th>
                  <th className="px-4 py-3 text-right font-medium">작업</th>
                </tr>
              </thead>
              <tbody>
                {testCases.map((test) => (
                  <tr key={test.id} className="border-t hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        <span className="font-medium">{test.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">
                      {test.input_text}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">
                      {test.expected_output || '-'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(test.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleRunSingleTest(test.id)}
                          className="p-1 hover:bg-muted rounded"
                          title="테스트 실행"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteTest(test.id)}
                          className="p-1 hover:bg-muted rounded text-destructive"
                          title="테스트 삭제"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="text-center py-12">
          <GitBranch className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <p className="text-muted-foreground">테스트를 보거나 생성하려면 플로우를 선택하세요</p>
        </div>
      )}

      {/* 테스트 결과 Detail */}
      {showResults && testResults.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <div className="bg-muted px-4 py-3 font-medium">상세 결과</div>
          <div className="divide-y">
            {testResults.map((result) => (
              <div key={result.id} className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {result.passed ? (
                      <CheckCircle className="h-5 w-5 text-green-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-600" />
                    )}
                    <span className="font-medium">{result.test_name}</span>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {new Date(result.executed_at).toLocaleString()}
                  </span>
                </div>
                <div className="text-sm text-muted-foreground">
                  <p>출력: {result.actual_output}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 테스트 생성 Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background p-6 rounded-lg w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">테스트 케이스 생성</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 hover:bg-muted rounded"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">테스트 이름</label>
                <input
                  type="text"
                  value={newTest.name}
                  onChange={(e) => setNewTest({ ...newTest, name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  placeholder="예: 인사 응답 테스트"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">입력 텍스트</label>
                <textarea
                  value={newTest.input_text}
                  onChange={(e) => setNewTest({ ...newTest, input_text: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  rows={3}
                  placeholder="플로우 입력 텍스트를 입력하세요."
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">기대 출력 (선택)</label>
                <textarea
                  value={newTest.expected_output}
                  onChange={(e) => setNewTest({ ...newTest, expected_output: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  rows={2}
                  placeholder="검증할 기대 결과를 입력하세요."
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border rounded-lg"
                >
                  취소
                </button>
                <button
                  onClick={handleCreateTest}
                  disabled={!newTest.name || !newTest.input_text}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  테스트 생성
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}




