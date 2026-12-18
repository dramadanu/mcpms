import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../services/api'
import { useCached } from '../hooks/useCached'
import { useChangeoverView } from '../hooks/useChangeoverView'
import { useAuth } from '../context/AuthContext'
import { useOnline } from '../hooks/useOnline'
import { BackLink, Button, Card, Loading, Notice, ProgressBar, StatusBadge, inputCls } from '../components/ui'
import MaterialCard from '../components/MaterialCard'
import { summarize } from '../lib/summary'
import { fmtDate } from '../lib/status'
import { syncAll } from '../offline/sync'
import { db } from '../lib/db'
import type { Approval, Submission } from '../types'

const roleLabel = { process_engineer: 'Process Engineer', leader: 'Group/Team Leader' }

function ApprovalHistory({ sub }: { sub: Submission }) {
  const list = [...(sub.approvals ?? [])].sort((a, b) => b.decided_at.localeCompare(a.decided_at))
  const cur = list.filter((a) => a.revision === sub.revision && a.decision === 'APPROVED')
  const has = (r: Approval['approver_role']) => cur.some((a) => a.approver_role === r)
  return (
    <Card>
      <h3 className="mb-2 font-bold">Approval (revisi {sub.revision})</h3>
      <div className="mb-2 flex gap-2 text-sm">
        <span className={`rounded-full px-3 py-1 ${has('process_engineer') ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>{has('process_engineer') ? '✓' : '○'} Process Engineer</span>
        <span className={`rounded-full px-3 py-1 ${has('leader') ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>{has('leader') ? '✓' : '○'} Leader</span>
      </div>
      {list.length === 0 ? <p className="text-sm text-slate-500">Belum ada keputusan.</p> : (
        <ul className="space-y-2 text-sm">
          {list.map((a) => (
            <li key={a.id} className="rounded-lg bg-slate-50 p-2">
              <p><StatusBadge status={a.decision} /> <b>{a.profiles?.full_name || roleLabel[a.approver_role]}</b> · {roleLabel[a.approver_role]} · rev {a.revision}</p>
              {a.comments && <p className="mt-1 text-slate-700">“{a.comments}”</p>}
              <p className="text-xs text-slate-400">{fmtDate(a.decided_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function Checksheet() {
  const { id = '', gid = '' } = useParams()
  const { userId, canEditGroup, canReview } = useAuth()
  const online = useOnline()
  const masters = useCached('masters', api.getMasters)
  const v = useChangeoverView(id)
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [comment, setComment] = useState('')

  if (v.loading && !v.changeover) return <Loading />
  if (!v.changeover) return <Notice tone="error">{v.error ?? 'Data tidak ditemukan'}</Notice>

  const group = masters.data?.groups.find((g) => g.id === gid)
  const rows = v.rows.filter((r) => r.material.responsibility_group_id === gid)
  const sub = v.submissions.find((s) => s.responsibility_group_id === gid)
  const status = sub?.status ?? 'DRAFT'
  const locked = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(status)
  const editable = canEditGroup(gid) && !locked
  const c = summarize(rows)
  const incomplete = rows.filter((r) => r.status === 'NOT_CHECKED' || r.status === 'INCOMPLETE').length
  const canSubmit = canEditGroup(gid) && !locked && rows.length > 0 && incomplete === 0
  const myDecision = sub?.approvals?.find((a) => a.revision === sub.revision && a.approver_id === userId)
  const iAmReviewer = canReview(gid)
  const submitted = ['SUBMITTED', 'UNDER_REVIEW'].includes(status)
  const reviewReason =
    status === 'APPROVED' ? 'Checksheet ini sudah disetujui lengkap (PE + Leader).'
    : status === 'REJECTED' ? 'Checksheet ditolak. Menunggu PIC memperbaiki lalu submit ulang.'
    : !submitted ? 'Belum bisa direview: checksheet belum disubmit. Isi semua material (jumlah + foto), lalu klik tombol "Submit Checksheet" di atas.'
    : myDecision ? `Anda sudah memberi keputusan (${myDecision.decision}) untuk revisi ini. Menunggu persetujuan lain.`
    : !online ? 'Approval wajib online.' : null
  const blockers = c.shortage + incomplete

  async function run(fn: () => Promise<unknown>, okText: string) {
    setMsg(null); setBusy(true)
    try { await fn(); setMsg({ tone: 'ok', text: okText }); setComment(''); await v.reload() }
    catch (e) { setMsg({ tone: 'error', text: (e as Error).message }) }
    finally { setBusy(false) }
  }
  const submit = () => run(async () => {
    if (!navigator.onLine) throw new Error('Submit membutuhkan koneksi internet. Data Anda aman tersimpan lokal.')
    await syncAll(true)
    const left = await db.localChecks.where('changeover_id').equals(id).filter((x) => x.group_id === gid && x.sync !== 'SYNCED').count()
    if (left > 0) throw new Error('Masih ada data yang belum tersinkron ke server. Coba lagi sebentar.')
    await api.submit(id, gid)
  }, 'Checksheet berhasil disubmit.')

  return (
    <div className="space-y-4">
      <BackLink to={`/c/${id}`}>Daftar Material</BackLink>
      <Card>
        <div className="flex items-start justify-between gap-2"><h1 className="text-xl font-bold">{group?.group_name ?? 'Checksheet'}</h1><StatusBadge status={status} /></div>
        <div className="mt-3"><ProgressBar value={c.checked} total={c.total} /><p className="mt-1 text-sm text-slate-600">{c.checked}/{c.total} CHECKED · {c.shortage} shortage · {incomplete} belum lengkap</p></div>
      </Card>

      {status === 'REJECTED' && <Notice tone="error">Checksheet ditolak. Perbaiki sesuai catatan reviewer lalu submit ulang.</Notice>}
      {locked && <Notice tone="info">Checksheet sudah disubmit dan dikunci.</Notice>}

      <div className="space-y-3">
        {rows.map((r, i) => <MaterialCard key={r.material.id} row={r} index={i} editable={editable} />)}
        {rows.length === 0 && <Notice tone="info">Tidak ada material untuk group ini.</Notice>}
      </div>

      {canEditGroup(gid) && !locked && (
        <div className="space-y-2">
          {c.shortage > 0 && <Notice tone="warn">Ada shortage. Checksheet masih bisa disubmit, tetapi tidak dapat di-approve sebelum shortage selesai.</Notice>}
          {!online && <Notice tone="warn">Offline: submit baru bisa dilakukan saat online.</Notice>}
          <Button className="w-full" disabled={!canSubmit || busy || !online} onClick={submit}>Submit Checksheet</Button>
          {!canSubmit && rows.length > 0 && <p className="text-center text-xs text-slate-500">Lengkapi jumlah aktual & foto semua material dulu.</p>}
        </div>
      )}

      {sub && <ApprovalHistory sub={sub} />}

      {sub && (
        <Card>
          <h3 className="mb-2 font-bold">Review & Approval</h3>
          <div className="mb-3"><Notice tone="info">Status COMPLETED butuh <b>1 persetujuan Process Engineer</b> dan <b>1 persetujuan Leader</b>.</Notice></div>
          {!iAmReviewer && <Notice tone="warn">Hanya Process Engineer dan Leader yang bisa menyetujui atau menolak.</Notice>}
          {iAmReviewer && (
            <>
              {reviewReason && <div className="mb-2"><Notice tone="warn">{reviewReason}</Notice></div>}
              {!reviewReason && blockers > 0 && <div className="mb-2"><Notice tone="error">Tidak bisa Setujui: ada {blockers} material shortage/belum lengkap. Kamu masih bisa Tolak dengan alasan.</Notice></div>}
              <textarea className={`${inputCls} py-2`} rows={3} placeholder="Catatan (wajib bila menolak)" value={comment} onChange={(e) => setComment(e.target.value)} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="danger" disabled={busy || !!reviewReason || !comment.trim()} onClick={() => run(() => api.review(sub.id, 'REJECTED', comment), 'Checksheet ditolak & dikembalikan ke PIC.')}>Tolak</Button>
                <Button variant="success" disabled={busy || !!reviewReason || blockers > 0} onClick={() => run(() => api.review(sub.id, 'APPROVED', comment), 'Persetujuan Anda tersimpan. COMPLETED setelah 1 PE + 1 Leader sama-sama setuju.')}>Setujui</Button>
              </div>
            </>
          )}
        </Card>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </div>
  )
}
