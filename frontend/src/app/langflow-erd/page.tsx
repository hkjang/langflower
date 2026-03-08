'use client'

import { useEffect, useMemo, useState } from 'react'
import { Copy, Database, GitBranch, RefreshCw } from 'lucide-react'
import { langflowOpsApi } from '@/lib/api'

interface ErdColumn {
  name: string
  type: string
  not_null: boolean
  default_value: string | null
  is_primary_key: boolean
}

interface ErdRelation {
  id: number
  source_table: string
  source_column: string
  target_table: string
  target_column: string
  on_update: string
  on_delete: string
}

interface ErdTable {
  name: string
  columns: ErdColumn[]
  foreign_keys: ErdRelation[]
}

interface ErdResponse {
  db_path: string
  tables_count: number
  relations_count: number
  tables: ErdTable[]
  relationships: ErdRelation[]
  generated_at: string
}

function normalizeName(value: string): string {
  return value.replace(/[^a-zA-Z0-9_]/g, '_').toUpperCase()
}

function buildMermaidSchema(tables: ErdTable[], relations: ErdRelation[]): string {
  const nameMap = new Map<string, string>()
  for (const table of tables) {
    nameMap.set(table.name, normalizeName(table.name))
  }

  const lines: string[] = ['erDiagram']

  for (const table of tables) {
    lines.push(`  ${nameMap.get(table.name)} {`)
    for (const col of table.columns) {
      const type = (col.type || 'TEXT').replace(/\s+/g, '_').toUpperCase()
      const tags = [col.is_primary_key ? 'PK' : '', col.not_null && !col.is_primary_key ? 'NOT_NULL' : '']
        .filter(Boolean)
        .join(',')
      const tagSuffix = tags ? ` "${tags}"` : ''
      lines.push(`    ${type} ${col.name}${tagSuffix}`)
    }
    lines.push('  }')
  }

  for (const rel of relations) {
    const from = nameMap.get(rel.target_table)
    const to = nameMap.get(rel.source_table)
    if (!from || !to) continue
    lines.push(`  ${from} ||--o{ ${to} : "${rel.target_column} <- ${rel.source_column}"`)
  }

  return lines.join('\n')
}

export default function LangflowErdPage() {
  const [data, setData] = useState<ErdResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copyDone, setCopyDone] = useState(false)
  const [diagramSvg, setDiagramSvg] = useState<string>('')
  const [diagramError, setDiagramError] = useState<string | null>(null)

  const loadErd = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await langflowOpsApi.erd()
      setData(res.data as ErdResponse)
    } catch (e: any) {
      setError(e?.response?.data?.detail || 'Langflow ERD를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadErd()
  }, [])

  const mermaidText = useMemo(() => {
    if (!data) return ''
    return buildMermaidSchema(data.tables || [], data.relationships || [])
  }, [data])

  useEffect(() => {
    let mounted = true

    const render = async () => {
      if (!mermaidText) {
        setDiagramSvg('')
        return
      }

      try {
        const mermaid = (await import('mermaid')).default
        mermaid.initialize({
          startOnLoad: false,
          theme: 'default',
          securityLevel: 'loose',
          flowchart: { useMaxWidth: false },
        })

        const result = await mermaid.render(`langflow-erd-${Date.now()}`, mermaidText)
        if (!mounted) return
        setDiagramSvg(result.svg)
        setDiagramError(null)
      } catch (e: any) {
        if (!mounted) return
        setDiagramSvg('')
        setDiagramError(e?.message || 'ERD 다이어그램 렌더링에 실패했습니다.')
      }
    }

    void render()
    return () => {
      mounted = false
    }
  }, [mermaidText])

  const copyMermaid = async () => {
    if (!mermaidText) return
    await navigator.clipboard.writeText(mermaidText)
    setCopyDone(true)
    setTimeout(() => setCopyDone(false), 1200)
  }

  return (
    <div className="page-shell">
      <div className="page-header">
        <div className="flex items-center gap-3">
          <Database className="h-8 w-8" />
          <div>
            <h1 className="text-3xl font-bold">Langflow DB ERD</h1>
            <p className="text-muted-foreground">Langflow 데이터베이스 테이블 관계를 시각적으로 확인합니다.</p>
          </div>
        </div>
        <button
          onClick={loadErd}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          새로고침
        </button>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {loading && <div className="surface-card text-sm text-muted-foreground">ERD 정보를 불러오는 중입니다...</div>}

      {!loading && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="surface-card">
              <p className="text-sm text-muted-foreground">테이블 수</p>
              <p className="mt-1 text-3xl font-bold">{data.tables_count}</p>
            </div>
            <div className="surface-card">
              <p className="text-sm text-muted-foreground">관계(FK) 수</p>
              <p className="mt-1 text-3xl font-bold">{data.relations_count}</p>
            </div>
            <div className="surface-card">
              <p className="text-sm text-muted-foreground">생성 시각</p>
              <p className="mt-1 text-sm font-medium">{new Date(data.generated_at).toLocaleString('ko-KR')}</p>
            </div>
          </div>

          <div className="surface-card space-y-2">
            <p className="text-sm text-muted-foreground">DB 경로</p>
            <code className="block break-all rounded bg-muted p-3 text-xs">{data.db_path}</code>
          </div>

          <div className="surface-card">
            <div className="mb-3 flex items-center gap-2">
              <GitBranch className="h-4 w-4" />
              <h2 className="text-lg font-semibold">ERD 다이어그램</h2>
            </div>
            {diagramError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{diagramError}</div>
            ) : (
              <div className="overflow-auto rounded-lg border bg-white p-3 [&_svg]:min-w-[900px] [&_svg]:h-auto [&_svg]:max-w-none">
                {diagramSvg ? (
                  <div dangerouslySetInnerHTML={{ __html: diagramSvg }} />
                ) : (
                  <div className="text-sm text-muted-foreground">다이어그램 렌더링 중...</div>
                )}
              </div>
            )}
          </div>

          <div className="surface-card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">ERD 코드 (Mermaid)</h2>
              <button onClick={copyMermaid} className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm">
                <Copy className="h-4 w-4" />
                {copyDone ? '복사됨' : '복사'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">{mermaidText}</pre>
          </div>
        </div>
      )}
    </div>
  )
}
