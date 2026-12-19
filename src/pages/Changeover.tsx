import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Pencil, Plus } from 'lucide-react'
import { api } from '../services/api'
import { useCached } from '../hooks/useCached'
import { useChangeoverView } from '../hooks/useChangeoverView'
import { useAuth } from '../context/AuthContext'
import { BackLink, Button, Card, Loading, Notice, ProgressBar, StatusBadge, inputCls } from '../components/ui'
import { summarize } from '../lib/summary'
import { fmt, fmtDate } from '../lib/status'

function WorkOrder({ id, value, canEdit, onSaved }: { id: string; value: string | null; canEdit: boolean; onSaved: () => void }) {
  const [editing, setEditing] = useState(false)
  const [v, setV] = useState(value ?? '')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save() {
    if (!v.trim()) return setErr('Nomor WO wajib diisi')
    if (!navigator.onLine) return setErr('Butuh koneksi internet')
    setBusy(true); setErr(null)
    try { await api.updateWorkOrder(id, v.trim()); setEditing(false); onSaved() }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }
  if (!editing) {
    return (
      <p className="text-sm text-slate-600">No. WO: <b>{value || '-'}</b>
        {canEdit && <button className="ml-2 text-blue-700 underline" onClick={() => { setV(value ?? ''); setErr(null); setEditing(true) }}>Ubah</button>}
      </p>
    )
  }
  return (
    <div className="mt-1 space-y-2">
      <input className={inputCls} value={v} onChange={(e) => setV(e.target.value)} placeholder="Nomor WO" />
      {err && <Notice tone="error">{err}</Notice>}
      <div className="flex gap-2"><Button disabled={busy} onClick={save}>Simpan</Button><Button variant="secondary" onClick={() => setEditing(false)}>Batal</Button></div>
    </div>
  )
}

export default function Changeover() {
  const { id = '' } = useParams()
  const { canManage, canReview } = useAuth()
  const masters = useCached('masters', api.getMasters)
  const v = useChangeoverView(id)

  if (v.loading && !v.changeover) return <Loading />
  if (!v.changeover) return <Notice tone="error">{v.error ?? 'Changeover tidak ditemukan'}</Notice>
  const co = v.changeover
  const groups = masters.data?.groups ?? []
  const model = masters.data?.models.find((m) => m.id === co.model_id)
  const line = masters.data?.lines.find((l) => l.id === co.production_line_id)
  const total = summarize(v.rows)

  const groupIds = [...new Set(v.rows.map((r) => r.material.responsibility_group_id))]
  const subOf = (gid: string) => v.submissions.find((s) => s.responsibility_group_id === gid)
  const alerts = {
    shortage: total.shortage,
    incomplete: v.rows.filter((r) => r.status === 'NOT_CHECKED' || r.status === 'INCOMPLETE').length,
    unsubmitted: groupIds.filter((g) => ['DRAFT', 'IN_PROGRESS', undefined].includes(subOf(g)?.status)).length,
    rejected: groupIds.filter((g) => subOf(g)?.status === 'REJECTED').length,
    pendingApproval: groupIds.filter((g) => ['SUBMITTED', 'UNDER_REVIEW'].includes(subOf(g)?.status ?? '')).length,
    outdated: v.rows.filter((r) => r.outdated).length,
  }

  return (
    <div className="space-y-4">
      <BackLink to="/">Dashboard</BackLink>
      {v.stale && <Notice tone="warn">Menampilkan data tersimpan. Data akan diperbarui saat online.</Notice>}
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div><p className="text-xs text-slate-500">Line {line?.line_name}</p><h1 className="text-xl font-bold">{model?.model_name ?? 'Model'}</h1><WorkOrder id={id} value={co.work_order_no} canEdit={canManage} onSaved={v.reload} /><p className="text-sm text-slate-600">Deadline: {fmtDate(co.preparation_deadline)}</p></div>
          <StatusBadge status={co.status} />
        </div>
        <div className="mt-3"><ProgressBar value={total.checked} total={total.total} /><p className="mt-1 text-sm text-slate-600">{total.checked} dari {total.total} material CHECKED</p></div>
      </Card>

      {(alerts.shortage || alerts.incomplete || alerts.rejected || alerts.pendingApproval || alerts.outdated) > 0 && (
        <div className="space-y-2">
          {alerts.shortage > 0 && <Notice tone="error">{alerts.shortage} material SHORTAGE</Notice>}
          {alerts.rejected > 0 && <Notice tone="error">{alerts.rejected} checksheet ditolak, perlu koreksi</Notice>}
          {alerts.incomplete > 0 && <Notice tone="warn">{alerts.incomplete} material belum lengkap diperiksa</Notice>}
          {alerts.unsubmitted > 0 && <Notice tone="warn">{alerts.unsubmitted} checksheet belum disubmit</Notice>}
          {alerts.pendingApproval > 0 && <Notice tone="info">{alerts.pendingApproval} checksheet menunggu approval</Notice>}
          {alerts.outdated > 0 && <Notice tone="warn">{alerts.outdated} material planning-nya berubah setelah diisi</Notice>}
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="font-bold">3. Daftar Material per Group</h2>
        {canManage && <Link to={`/c/${id}/add`}><Button className="min-h-9"><Plus size={16} />Add Material</Button></Link>}
      </div>
      {v.rows.length === 0 && <Notice tone="info">Belum ada material.{canManage ? ' Tambahkan dengan tombol Add Material.' : ''}</Notice>}

      {groupIds.map((gid) => {
        const rows = v.rows.filter((r) => r.material.responsibility_group_id === gid)
        const c = summarize(rows)
        const sub = subOf(gid)
        return (
          <Card key={gid}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-bold">{groups.find((g) => g.id === gid)?.group_name ?? 'Group'}</h3>
              <StatusBadge status={sub?.status ?? 'DRAFT'} />
            </div>
            <div className="mb-3 grid grid-cols-4 gap-1 text-center text-xs">
              <div className="rounded-lg bg-slate-50 py-1"><b className="block text-base">{c.total}</b>Total</div>
              <div className="rounded-lg bg-green-50 py-1"><b className="block text-base text-green-700">{c.checked}</b>Checked</div>
              <div className="rounded-lg bg-red-50 py-1"><b className="block text-base text-red-700">{c.shortage}</b>Shortage</div>
              <div className="rounded-lg bg-orange-50 py-1"><b className="block text-base text-orange-700">{c.pending + c.over}</b>Pending</div>
            </div>
            <ul className="divide-y divide-slate-100">
              {rows.map((r) => (
                <li key={r.material.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0"><p className="truncate font-medium">{r.material.material_name}</p><p className="text-xs text-slate-500">Planning {fmt(r.material.planning_quantity)} {r.material.unit}{r.actual !== null && ` · Aktual ${fmt(r.actual)}`}</p></div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    {canManage && <Link to={`/c/${id}/material/${r.material.id}`} aria-label="Ubah" className="p-1 text-slate-400"><Pencil size={16} /></Link>}
                  </div>
                </li>
              ))}
            </ul>
            <Link to={`/c/${id}/g/${gid}`}>
              {canReview(gid) && ['SUBMITTED', 'UNDER_REVIEW'].includes(sub?.status ?? '')
                ? <Button variant="success" className="mt-3 w-full">Review & Setujui</Button>
                : <Button className="mt-3 w-full">Buka Checksheet</Button>}
            </Link>
          </Card>
        )
      })}
    </div>
  )
}
