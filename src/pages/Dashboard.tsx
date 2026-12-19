import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { api } from '../services/api'
import { useCached } from '../hooks/useCached'
import { useChangeoverView } from '../hooks/useChangeoverView'
import { useAuth } from '../context/AuthContext'
import { Card, Loading, Notice, ProgressBar, StatusBadge, Button } from '../components/ui'
import { summarize } from '../lib/summary'
import { fmtDate } from '../lib/status'
import type { Changeover, Masters } from '../types'

function ActiveSummary({ co, models }: { co: Changeover; models: Masters['models'] }) {
  const v = useChangeoverView(co.id)
  const c = summarize(v.rows)
  const pendingSheets = v.submissions.filter((s) => !['APPROVED'].includes(s.status)).length
  const model = models.find((m) => m.id === co.model_id)
  return (
    <Link to={`/c/${co.id}`}>
      <Card className="border-blue-200 bg-blue-50/40">
        <div className="mb-1 flex items-start justify-between gap-2">
          <div><p className="text-xs font-semibold uppercase text-blue-700">Changeover aktif</p><p className="text-lg font-bold">Model berikutnya: {model?.model_name ?? '-'}</p></div>
          <StatusBadge status={co.status} />
        </div>
        <p className="mb-2 text-sm text-slate-600">No. WO: <b>{co.work_order_no ?? '-'}</b> · Deadline: {fmtDate(co.preparation_deadline)}</p>
        <ProgressBar value={c.checked} total={c.total} />
        <div className="mt-3 grid grid-cols-4 gap-2 text-center text-sm">
          <div><b className="block text-lg">{c.total}</b>Material</div>
          <div><b className="block text-lg text-green-700">{c.checked}</b>Checked</div>
          <div><b className="block text-lg text-red-700">{c.shortage}</b>Shortage</div>
          <div><b className="block text-lg">{pendingSheets}</b>Sheet pending</div>
        </div>
      </Card>
    </Link>
  )
}

export default function Dashboard() {
  const { canManage } = useAuth()
  const masters = useCached('masters', api.getMasters)
  const cos = useCached('changeovers', api.getChangeovers)
  const [lineId, setLineId] = useState(localStorage.getItem('mcpms.line') ?? '')

  const lines = masters.data?.lines ?? []
  useEffect(() => { if (lines.length && !lines.some((l) => l.id === lineId)) setLineId(lines[0].id) }, [lines, lineId])
  useEffect(() => { if (lineId) localStorage.setItem('mcpms.line', lineId) }, [lineId])

  if ((masters.loading || cos.loading) && !masters.data) return <Loading />
  if (masters.error && !masters.data) return <Notice tone="error">{masters.error}</Notice>
  const models = masters.data?.models ?? []
  const list = (cos.data ?? []).filter((c) => c.production_line_id === lineId)
  const active = list.find((c) => c.status !== 'COMPLETED')

  return (
    <div className="space-y-4">
      {(masters.stale || cos.stale) && <Notice tone="warn">Menampilkan data tersimpan (offline / server tidak terjangkau).</Notice>}
      <section>
        <h2 className="mb-2 font-bold">1. Pilih Line</h2>
        {lines.length === 0 && <Notice tone="warn">Belum ada line aktif. Aktifkan di tabel production_lines.</Notice>}
        <div className="flex flex-wrap gap-2">
          {lines.map((l) => (
            <button key={l.id} onClick={() => setLineId(l.id)} className={`min-h-11 rounded-xl border px-4 text-sm font-semibold ${l.id === lineId ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white'}`}>{l.line_name}</button>
          ))}
        </div>
      </section>

      {active && <ActiveSummary co={active} models={models} />}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">2. Pilih Model / Changeover</h2>
          {canManage && lineId && <Link to={`/new?line=${lineId}`}><Button className="min-h-9"><Plus size={16} />Changeover Baru</Button></Link>}
        </div>
        {list.length === 0 && <Notice tone="info">Belum ada changeover untuk line ini.{canManage ? ' Buat yang baru.' : ''}</Notice>}
        <div className="space-y-2">
          {list.map((c) => (
            <Link key={c.id} to={`/c/${c.id}`} className="block">
              <Card className="flex items-center justify-between gap-2">
                <div><p className="font-semibold">{models.find((m) => m.id === c.model_id)?.model_name ?? 'Model'}</p><p className="text-xs text-slate-500">WO {c.work_order_no ?? '-'} · Dibuat {fmtDate(c.created_at)}</p></div>
                <StatusBadge status={c.status} />
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
