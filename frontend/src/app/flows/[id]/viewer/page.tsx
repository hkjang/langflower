'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, GitBranch, Play, RefreshCw, Save, Code2, Move, Check, PenSquare } from 'lucide-react'
import { executionApi, flowsApi, projectsApi, versionsApi } from '@/lib/api'

interface Flow {
  id: string
  name: string
  description: string | null
  project_id: string
  langflow_id: string | null
  langflow_data: any
  is_valid: boolean
  tags: string[]
  created_at: string
  updated_at: string
}

interface Project {
  id: string
  name: string
}

interface FlowVersion {
  id: string
  flow_id: string
  version_type: string
  version_number: number
  version_tag: string | null
  release_notes: string | null
  is_current: boolean
  created_at: string
}

interface ExecuteResponse {
  output_text?: string
  response?: string
  error_message?: string
}

interface CanvasNode {
  id: string
  label: string
  x: number
  y: number
  type?: string
}

interface CanvasEdge {
  id: string
  source: string
  target: string
}

function toPrettyJson(input: any): string {
  return JSON.stringify(input ?? {}, null, 2)
}

function safeParseJson(text: string): { ok: true; value: any } | { ok: false; message: string } {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Invalid JSON' }
  }
}

function extractNodesAndEdges(raw: any): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const data = raw ?? {}
  const maybeNodes = Array.isArray(data.nodes)
    ? data.nodes
    : Array.isArray(data?.data?.nodes)
      ? data.data.nodes
      : []

  const maybeEdges = Array.isArray(data.edges)
    ? data.edges
    : Array.isArray(data?.data?.edges)
      ? data.data.edges
      : []

  const nodes: CanvasNode[] = maybeNodes.map((node: any, idx: number) => {
    const p = node?.position ?? node?.data?.position ?? {}
    const x = Number.isFinite(Number(p?.x)) ? Number(p.x) : 80 + (idx % 4) * 180
    const y = Number.isFinite(Number(p?.y)) ? Number(p.y) : 80 + Math.floor(idx / 4) * 120
    const label =
      node?.data?.label ||
      node?.data?.node?.display_name ||
      node?.data?.node?.template?.display_name ||
      node?.type ||
      `Node ${idx + 1}`

    return {
      id: String(node?.id ?? `node-${idx + 1}`),
      label: String(label),
      x,
      y,
      type: node?.type ? String(node.type) : undefined,
    }
  })

  const edges: CanvasEdge[] = maybeEdges.map((edge: any, idx: number) => ({
    id: String(edge?.id ?? `edge-${idx + 1}`),
    source: String(edge?.source ?? ''),
    target: String(edge?.target ?? ''),
  }))

  return { nodes, edges }
}

function applyNodesToJson(raw: any, canvasNodes: CanvasNode[]): any {
  const data = structuredClone(raw ?? {})
  const targetNodes = Array.isArray(data.nodes)
    ? data.nodes
    : Array.isArray(data?.data?.nodes)
      ? data.data.nodes
      : null

  if (!targetNodes) {
    return {
      ...data,
      nodes: canvasNodes.map((node) => ({
        id: node.id,
        type: node.type ?? 'customNode',
        position: { x: node.x, y: node.y },
        data: { label: node.label },
      })),
      edges: Array.isArray(data.edges) ? data.edges : [],
    }
  }

  const nodeMap = new Map(canvasNodes.map((node) => [node.id, node]))

  for (const node of targetNodes) {
    const found = nodeMap.get(String(node?.id))
    if (!found) continue
    if (node.position && typeof node.position === 'object') {
      node.position.x = found.x
      node.position.y = found.y
    } else if (node.data?.position && typeof node.data.position === 'object') {
      node.data.position.x = found.x
      node.data.position.y = found.y
    } else {
      node.position = { x: found.x, y: found.y }
    }
  }

  return data
}

export default function FlowViewerPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const canvasRef = useRef<HTMLDivElement | null>(null)

  const [flow, setFlow] = useState<Flow | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [versions, setVersions] = useState<FlowVersion[]>([])
  const [syncingForEdit, setSyncingForEdit] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [inputText, setInputText] = useState('')
  const [outputText, setOutputText] = useState('')
  const [executing, setExecuting] = useState(false)

  const [jsonText, setJsonText] = useState('{}')
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [savingJson, setSavingJson] = useState(false)
  const [jsonSaved, setJsonSaved] = useState(false)

  const [canvasNodes, setCanvasNodes] = useState<CanvasNode[]>([])
  const [canvasEdges, setCanvasEdges] = useState<CanvasEdge[]>([])
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })

  const currentVersion = useMemo(
    () => versions.find((version) => version.is_current) ?? null,
    [versions]
  )

  const loadFlowScreen = async () => {
    setLoading(true)
    setError(null)
    try {
      let flowData: Flow | null = null

      try {
        const [flowRes, versionsRes] = await Promise.all([
          flowsApi.get(params.id),
          versionsApi.list(params.id),
        ])
        flowData = flowRes.data
        setVersions(Array.isArray(versionsRes.data) ? versionsRes.data : [])
      } catch {
        // If flow is only in Langflow DB, sync first, then retry internal read.
        setSyncingForEdit(true)
        await flowsApi.syncLangflow()
        const [flowResAfterSync, versionsResAfterSync] = await Promise.all([
          flowsApi.get(params.id),
          versionsApi.list(params.id),
        ])
        flowData = flowResAfterSync.data
        setVersions(Array.isArray(versionsResAfterSync.data) ? versionsResAfterSync.data : [])
      } finally {
        setSyncingForEdit(false)
      }

      if (!flowData) {
        throw new Error('Flow data is empty')
      }

      setFlow(flowData)

      const nextJsonText = toPrettyJson(flowData.langflow_data ?? {})
      setJsonText(nextJsonText)
      setJsonError(null)

      const { nodes, edges } = extractNodesAndEdges(flowData.langflow_data)
      setCanvasNodes(nodes)
      setCanvasEdges(edges)

      if (flowData.project_id) {
        try {
          const projectRes = await projectsApi.get(flowData.project_id)
          setProject(projectRes.data)
        } catch {
          setProject(null)
        }
      } else {
        setProject(null)
      }
    } catch (e) {
      console.error('Failed to load flow viewer data.', e)
      setError('플로우 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFlowScreen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  useEffect(() => {
    if (!draggingNodeId) return

    const onMouseMove = (event: MouseEvent) => {
      if (!canvasRef.current) return
      const rect = canvasRef.current.getBoundingClientRect()
      const x = event.clientX - rect.left - dragOffset.x
      const y = event.clientY - rect.top - dragOffset.y

      setCanvasNodes((prev) =>
        prev.map((node) =>
          node.id === draggingNodeId
            ? {
                ...node,
                x: Math.max(0, Math.min(x, rect.width - 180)),
                y: Math.max(0, Math.min(y, rect.height - 72)),
              }
            : node
        )
      )
    }

    const onMouseUp = () => {
      setDraggingNodeId(null)
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)

    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [draggingNodeId, dragOffset])

  const handleExecute = async () => {
    if (!inputText.trim()) return
    setExecuting(true)
    setOutputText('')
    try {
      const response = await executionApi.execute(params.id, { input_text: inputText })
      const data = response.data as ExecuteResponse
      if (data.error_message) {
        setOutputText(`실행 오류: ${data.error_message}`)
      } else {
        setOutputText(data.output_text || data.response || '출력 결과가 없습니다.')
      }
    } catch (e) {
      console.error('Failed to execute flow.', e)
      setOutputText('실행 중 오류가 발생했습니다.')
    } finally {
      setExecuting(false)
    }
  }

  const handleSaveJson = async () => {
    const parsed = safeParseJson(jsonText)
    if (!parsed.ok) {
      setJsonError(parsed.message)
      return
    }

    setSavingJson(true)
    setJsonError(null)
    setJsonSaved(false)
    try {
      await flowsApi.update(params.id, { langflow_data: parsed.value })
      setFlow((prev) => (prev ? { ...prev, langflow_data: parsed.value } : prev))
      const { nodes, edges } = extractNodesAndEdges(parsed.value)
      setCanvasNodes(nodes)
      setCanvasEdges(edges)
      setJsonSaved(true)
      setTimeout(() => setJsonSaved(false), 1800)
    } catch (e) {
      console.error('Failed to save flow JSON.', e)
      setJsonError('JSON 저장에 실패했습니다.')
    } finally {
      setSavingJson(false)
    }
  }

  const handlePrettifyJson = () => {
    const parsed = safeParseJson(jsonText)
    if (!parsed.ok) {
      setJsonError(parsed.message)
      return
    }
    setJsonError(null)
    setJsonText(toPrettyJson(parsed.value))
  }

  const handleApplyJsonToCanvas = () => {
    const parsed = safeParseJson(jsonText)
    if (!parsed.ok) {
      setJsonError(parsed.message)
      return
    }
    setJsonError(null)
    const { nodes, edges } = extractNodesAndEdges(parsed.value)
    setCanvasNodes(nodes)
    setCanvasEdges(edges)
  }

  const handleApplyCanvasToJson = () => {
    const parsed = safeParseJson(jsonText)
    if (!parsed.ok) {
      setJsonError(parsed.message)
      return
    }
    setJsonError(null)
    const patched = applyNodesToJson(parsed.value, canvasNodes)
    setJsonText(toPrettyJson(patched))
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center text-muted-foreground">플로우 화면을 불러오는 중...</div>
      </div>
    )
  }

  if (error || !flow) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 rounded-lg border p-6">
        <h1 className="text-xl font-semibold">플로우 화면 오류</h1>
        <p className="text-sm text-muted-foreground">{error ?? '플로우를 찾을 수 없습니다.'}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={loadFlowScreen}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-muted"
          >
            다시 시도
          </button>
          <button
            type="button"
            onClick={() => router.push('/flows')}
            className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
          >
            플로우 목록으로
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/flows"
            className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            플로우 목록으로
          </Link>
          <h1 className="text-3xl font-bold">{flow.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {project ? `프로젝트: ${project.name}` : '프로젝트 정보 없음'}
          </p>
          {syncingForEdit && (
            <p className="mt-1 text-xs text-muted-foreground">편집 가능하도록 Langflow 데이터를 동기화하는 중...</p>
          )}
        </div>
        <div className="flex gap-2">
          <Link
            href={`/flows/${params.id}/builder`}
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted"
          >
            <PenSquare className="h-4 w-4" />
            Langflow 빌더
          </Link>
          <button
            type="button"
            onClick={loadFlowScreen}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
          >
            <RefreshCw className="h-4 w-4" />
            새로고침
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border p-5">
          <h2 className="mb-4 text-lg font-semibold">기본 정보</h2>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-muted-foreground">플로우 ID</dt>
              <dd className="font-mono break-all">{flow.id}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Langflow ID</dt>
              <dd className="font-mono break-all">{flow.langflow_id || '-'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">상태</dt>
              <dd>{flow.is_valid ? '유효' : '검증 필요'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">버전 수</dt>
              <dd>{versions.length}</dd>
            </div>
            {currentVersion && (
              <div>
                <dt className="text-muted-foreground">현재 버전</dt>
                <dd>{currentVersion.version_tag || `v${currentVersion.version_number}`}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className="rounded-lg border p-5">
          <h2 className="mb-4 text-lg font-semibold">간단 실행 테스트</h2>
          <div className="space-y-3">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={4}
              placeholder="테스트 입력값을 작성하세요."
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={handleExecute}
              disabled={syncingForEdit || executing || !inputText.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {executing ? '실행 중...' : '실행'}
            </button>
            <div className="min-h-[80px] whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">
              {outputText || '아직 실행 결과가 없습니다.'}
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-lg border p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-lg font-semibold">
            <Code2 className="h-5 w-5" />
            JSON 편집기 (langflow_data)
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrettifyJson}
              className="rounded-lg border px-3 py-2 text-sm hover:bg-muted"
            >
              정렬
            </button>
            <button
              type="button"
              onClick={handleApplyJsonToCanvas}
              className="rounded-lg border px-3 py-2 text-sm hover:bg-muted"
            >
              JSON -&gt; UI
            </button>
            <button
              type="button"
              onClick={handleApplyCanvasToJson}
              className="rounded-lg border px-3 py-2 text-sm hover:bg-muted"
            >
              UI -&gt; JSON
            </button>
            <button
              type="button"
              onClick={handleSaveJson}
              disabled={syncingForEdit || savingJson}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingJson ? '저장 중...' : 'JSON 저장'}
            </button>
          </div>
        </div>

        {jsonError && <p className="mb-2 text-sm text-red-600">JSON 오류: {jsonError}</p>}
        {jsonSaved && (
          <p className="mb-2 inline-flex items-center gap-1 text-sm text-green-700">
            <Check className="h-4 w-4" /> 저장 완료
          </p>
        )}

        <textarea
          value={jsonText}
          onChange={(e) => {
            setJsonText(e.target.value)
            if (jsonError) setJsonError(null)
          }}
          rows={16}
          className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
          spellCheck={false}
        />
      </section>

      <section className="rounded-lg border p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="inline-flex items-center gap-2 text-lg font-semibold">
            <Move className="h-5 w-5" />
            드래그 빌더 (노드 위치 편집)
          </h2>
          <p className="text-xs text-muted-foreground">
            노드를 드래그한 뒤 "UI -&gt; JSON" + "JSON 저장" 순서로 반영됩니다.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          <div className="rounded-lg border bg-muted/30 p-3 lg:col-span-1">
            <div className="mb-2 text-sm font-medium">Edges ({canvasEdges.length})</div>
            <div className="max-h-[340px] space-y-1 overflow-auto text-xs text-muted-foreground">
              {canvasEdges.length === 0 ? (
                <p>엣지 없음</p>
              ) : (
                canvasEdges.map((edge) => (
                  <div key={edge.id} className="rounded bg-background p-2">
                    {edge.source} -&gt; {edge.target}
                  </div>
                ))
              )}
            </div>
          </div>

          <div
            ref={canvasRef}
            className="relative h-[420px] rounded-lg border bg-white lg:col-span-3"
          >
            {canvasNodes.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                JSON 안에 노드 데이터가 없어서 표시할 항목이 없습니다.
              </div>
            ) : (
              canvasNodes.map((node) => (
                <div
                  key={node.id}
                  onMouseDown={(event) => {
                    if (!canvasRef.current) return
                    const nodeRect = (event.currentTarget as HTMLDivElement).getBoundingClientRect()
                    setDragOffset({
                      x: event.clientX - nodeRect.left,
                      y: event.clientY - nodeRect.top,
                    })
                    setDraggingNodeId(node.id)
                  }}
                  className="absolute w-[180px] cursor-move rounded-lg border bg-blue-50 p-3 shadow-sm"
                  style={{ left: node.x, top: node.y }}
                >
                  <div className="truncate text-sm font-semibold">{node.label}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{node.id}</div>
                  {node.type && <div className="mt-1 text-[11px] text-blue-700">{node.type}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="rounded-lg border p-5">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <GitBranch className="h-5 w-5" />
          버전 정보 ({versions.length})
        </h2>
        {versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">등록된 버전이 없습니다.</p>
        ) : (
          <div className="space-y-2">
            {versions.map((version) => (
              <div key={version.id} className="rounded border p-3 text-sm">
                <div className="font-medium">
                  {version.version_tag || `v${version.version_number}`}
                  {version.is_current ? ' (현재)' : ''}
                </div>
                <div className="text-muted-foreground">
                  {version.version_type} | {new Date(version.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
