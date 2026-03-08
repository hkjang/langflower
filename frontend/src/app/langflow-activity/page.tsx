'use client'

import { useEffect, useMemo, useState } from 'react'
import { MessageSquare, RefreshCw, Workflow } from 'lucide-react'
import { langflowOpsApi } from '@/lib/api'

interface LangflowMessage {
  id: string
  timestamp: string
  sender: string
  sender_name: string
  session_id: string
  flow_id: string | null
  text: string | null
  error: boolean
  category: string | null
  properties?: unknown
  content_blocks?: unknown
}

interface LangflowTransaction {
  id: string
  timestamp: string
  vertex_id: string
  target_id: string | null
  flow_id: string
  status: string
  error: string | null
  inputs?: unknown
  outputs?: unknown
}

interface LangflowActivityResponse {
  db_path: string
  limit: number
  filters: {
    flow_id: string | null
    session_id: string | null
    transaction_status: string | null
  }
  messages_count: number
  transactions_count: number
  messages: LangflowMessage[]
  transactions: LangflowTransaction[]
  fetched_at: string
}

const DEFAULT_LIMIT = 50

function truncateText(value: string | null | undefined, max = 120): string {
  if (!value) return '-'
  return value.length > max ? `${value.slice(0, max)}...` : value
}

function previewJson(value: unknown, max = 100): string {
  if (value === null || value === undefined) return '-'
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > max ? `${text.slice(0, max)}...` : text
}

export default function LangflowActivityPage() {
  const [data, setData] = useState<LangflowActivityResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [limit, setLimit] = useState(DEFAULT_LIMIT)
  const [flowId, setFlowId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [transactionStatus, setTransactionStatus] = useState('')

  const loadActivity = async (showSpinner = false) => {
    if (showSpinner) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)
    try {
      const res = await langflowOpsApi.activity({
        limit,
        flow_id: flowId.trim() || undefined,
        session_id: sessionId.trim() || undefined,
        transaction_status: transactionStatus.trim() || undefined,
      })
      setData(res.data as LangflowActivityResponse)
    } catch (e: any) {
      setError(e?.response?.data?.detail || 'Failed to load Langflow activity.')
      setData(null)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadActivity()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const transactionStatuses = useMemo(() => {
    const set = new Set<string>()
    for (const tx of data?.transactions || []) {
      if (tx.status) set.add(tx.status)
    }
    return Array.from(set).sort()
  }, [data])

  return (
    <div className="page-shell space-y-6">
      <div className="page-header">
        <div>
          <h1 className="text-3xl font-bold">Langflow Messages / Transactions</h1>
          <p className="mt-1 text-muted-foreground">Live view of Langflow message and transaction records from the external DB.</p>
        </div>
        <button
          onClick={() => void loadActivity(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="surface-card grid grid-cols-1 gap-4 md:grid-cols-4">
        <div>
          <label className="mb-1 block text-sm font-medium">Limit</label>
          <input
            type="number"
            min={1}
            max={200}
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value || DEFAULT_LIMIT))}
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Flow ID (optional)</label>
          <input
            type="text"
            value={flowId}
            onChange={(e) => setFlowId(e.target.value)}
            placeholder="e.g. 4a0287bf..."
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Session ID (optional)</label>
          <input
            type="text"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            placeholder="e.g. 4a0287bf-..."
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Transaction Status (optional)</label>
          <input
            list="transaction-status-options"
            value={transactionStatus}
            onChange={(e) => setTransactionStatus(e.target.value)}
            placeholder="e.g. success, error"
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
          <datalist id="transaction-status-options">
            {transactionStatuses.map((status) => (
              <option key={status} value={status} />
            ))}
          </datalist>
        </div>
        <div className="md:col-span-4 flex items-center gap-2">
          <button
            onClick={() => void loadActivity(true)}
            disabled={loading || refreshing}
            className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            Apply Filters
          </button>
          <button
            onClick={() => {
              setLimit(DEFAULT_LIMIT)
              setFlowId('')
              setSessionId('')
              setTransactionStatus('')
            }}
            className="rounded-lg border px-4 py-2 text-sm hover:bg-muted"
          >
            Clear
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {loading ? (
        <div className="surface-card text-sm text-muted-foreground">Loading activity...</div>
      ) : data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="surface-card">
              <p className="text-sm text-muted-foreground">Messages</p>
              <p className="mt-1 text-3xl font-bold">{data.messages_count}</p>
            </div>
            <div className="surface-card">
              <p className="text-sm text-muted-foreground">Transactions</p>
              <p className="mt-1 text-3xl font-bold">{data.transactions_count}</p>
            </div>
            <div className="surface-card">
              <p className="text-sm text-muted-foreground">Fetched</p>
              <p className="mt-1 text-sm font-medium">{new Date(data.fetched_at).toLocaleString('ko-KR')}</p>
            </div>
          </div>

          <div className="surface-card">
            <p className="mb-2 text-sm text-muted-foreground">DB Path</p>
            <code className="block break-all rounded bg-muted p-2 text-xs">{data.db_path}</code>
          </div>

          <div className="surface-card p-0">
            <div className="flex items-center gap-2 border-b p-4">
              <MessageSquare className="h-4 w-4" />
              <h2 className="text-lg font-semibold">Messages</h2>
            </div>
            {data.messages.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">No message records found for current filters.</div>
            ) : (
              <div className="data-table-wrap">
                <table className="w-full">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium">Timestamp</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Sender</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Session</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Flow</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Text</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.messages.map((msg) => (
                      <tr key={msg.id} className="border-t hover:bg-muted/50">
                        <td className="px-4 py-3 text-sm">{new Date(msg.timestamp).toLocaleString('ko-KR')}</td>
                        <td className="px-4 py-3 text-sm">
                          {msg.sender_name || msg.sender}
                          {msg.error ? <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">error</span> : null}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono">{msg.session_id || '-'}</td>
                        <td className="px-4 py-3 text-xs font-mono">{msg.flow_id || '-'}</td>
                        <td className="px-4 py-3 text-sm">{truncateText(msg.text, 140)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="surface-card p-0">
            <div className="flex items-center gap-2 border-b p-4">
              <Workflow className="h-4 w-4" />
              <h2 className="text-lg font-semibold">Transactions</h2>
            </div>
            {data.transactions.length === 0 ? (
              <div className="p-6 text-sm text-muted-foreground">No transaction records found for current filters.</div>
            ) : (
              <div className="data-table-wrap">
                <table className="w-full">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium">Timestamp</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Status</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Flow</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Vertex</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Error</th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Input / Output</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.map((tx) => (
                      <tr key={tx.id} className="border-t hover:bg-muted/50">
                        <td className="px-4 py-3 text-sm">{new Date(tx.timestamp).toLocaleString('ko-KR')}</td>
                        <td className="px-4 py-3 text-sm">{tx.status || '-'}</td>
                        <td className="px-4 py-3 text-xs font-mono">{tx.flow_id || '-'}</td>
                        <td className="px-4 py-3 text-xs font-mono">{tx.vertex_id || '-'}</td>
                        <td className="px-4 py-3 text-sm">{truncateText(tx.error, 80)}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          in: {previewJson(tx.inputs, 70)} / out: {previewJson(tx.outputs, 70)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
