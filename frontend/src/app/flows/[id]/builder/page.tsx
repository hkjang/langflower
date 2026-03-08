'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowLeft, ExternalLink, RefreshCw } from 'lucide-react'

function toHyphenatedUuidIfPossible(value: string): string {
  const raw = (value || '').trim()
  const hexOnly = raw.replace(/-/g, '')
  if (/^[0-9a-fA-F]{32}$/.test(hexOnly)) {
    return `${hexOnly.slice(0, 8)}-${hexOnly.slice(8, 12)}-${hexOnly.slice(12, 16)}-${hexOnly.slice(16, 20)}-${hexOnly.slice(20)}`
  }
  return raw
}

export default function FlowBuilderPage({ params }: { params: { id: string } }) {
  const [frameKey, setFrameKey] = useState(0)
  const normalizedFlowId = useMemo(() => toHyphenatedUuidIfPossible(params.id), [params.id])
  const editorUrl = useMemo(() => `http://localhost:7860/flow/${normalizedFlowId}`, [normalizedFlowId])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href={`/flows/${params.id}/viewer`}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            플로우 뷰어로
          </Link>
          <h1 className="mt-2 text-2xl font-bold">Langflow 빌더</h1>
          <p className="text-sm text-muted-foreground">임베드 경로: {editorUrl}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFrameKey((v) => v + 1)}
            className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            새로고침
          </button>
          <a
            href={editorUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90"
          >
            <ExternalLink className="h-4 w-4" />
            새 탭 열기
          </a>
        </div>
      </div>

      <div className="h-[78vh] overflow-hidden rounded-lg border bg-white">
        <iframe
          key={frameKey}
          title="Langflow Builder"
          src={editorUrl}
          className="h-full w-full"
          allow="clipboard-read; clipboard-write"
        />
      </div>
    </div>
  )
}

