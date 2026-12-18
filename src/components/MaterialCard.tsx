import { useEffect, useRef, useState } from 'react'
import { Camera, ImageUp } from 'lucide-react'
import { Button, Notice, StatusBadge, inputCls } from './ui'
import CameraCapture from './CameraCapture'
import { calcStatus, fmt, overQty, shortageQty } from '../lib/status'
import { saveEntry } from '../offline/localChecks'
import { api } from '../services/api'
import type { Row } from '../hooks/useChangeoverView'

function Thumb({ file, blob, path }: { file: File | null; blob: Blob | null; path: string | null }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const src = file ?? blob
    if (src) { const u = URL.createObjectURL(src); setUrl(u); return () => URL.revokeObjectURL(u) }
    if (path && navigator.onLine) {
      let alive = true
      api.signedUrl(path).then((u) => alive && setUrl(u)).catch(() => {})
      return () => { alive = false }
    }
    setUrl(null)
  }, [file, blob, path])
  if (url) return <img src={url} alt="Bukti foto" className="mt-2 h-40 w-full rounded-xl object-cover" />
  return <p className="mt-2 text-sm text-slate-500">{path ? 'Foto tersimpan di server (tidak bisa ditampilkan offline).' : 'Belum ada foto.'}</p>
}

export default function MaterialCard({ row, editable, index }: { row: Row; editable: boolean; index: number }) {
  const m = row.material
  const initial = row.actual === null ? '' : String(row.actual)
  const [actual, setActual] = useState(initial)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [showCam, setShowCam] = useState(false)
  const cam = useRef<HTMLInputElement>(null)
  const pick = useRef<HTMLInputElement>(null)
  useEffect(() => { setActual(initial) }, [initial])

  const num = actual.trim() === '' ? null : Number(actual)
  const invalid = num !== null && (Number.isNaN(num) || num < 0)
  const draft = calcStatus(m.planning_quantity, invalid ? null : num, m.photo_required, !!file || row.hasPhoto)
  // HP: pakai kamera bawaan; laptop: buka kamera di dalam halaman
  const openCamera = () => (window.matchMedia('(pointer: coarse)').matches ? cam.current?.click() : setShowCam(true))
  const dirty = actual !== initial || !!file

  async function save() {
    setErr(null)
    if (invalid) return setErr('Jumlah aktual harus angka ≥ 0')
    setBusy(true)
    try { await saveEntry({ material: m, actual: num, photo: file }); setFile(null) }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between"><span className="text-xs font-semibold text-slate-400">Material {index + 1}</span><StatusBadge status={draft} /></div>
      <dl className="space-y-3">
        <div><dt className="text-xs text-slate-500">Material Name</dt><dd className="font-semibold">{m.material_name}</dd></div>
        <div><dt className="text-xs text-slate-500">Jumlah Planning</dt><dd className="font-semibold">{fmt(m.planning_quantity)} {m.unit}</dd></div>
        <div>
          <dt className="mb-1 text-xs text-slate-500">Jumlah Aktual di Lapangan</dt>
          <dd><input className={inputCls} inputMode="decimal" type="number" min={0} step="any" disabled={!editable} value={actual} onChange={(e) => setActual(e.target.value)} placeholder={`Isi jumlah (${m.unit})`} /></dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Upload Bukti Foto {m.photo_required && <span className="text-red-600">*wajib</span>}</dt>
          <dd>
            {editable && (
              <div className="mt-1 flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={openCamera}><Camera size={16} />Ambil Foto</Button>
                <Button variant="secondary" className="flex-1" onClick={() => pick.current?.click()}><ImageUp size={16} />Pilih File</Button>
                <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = '' }} />
                <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = '' }} />
              </div>
            )}
            <Thumb file={file} blob={row.localPhoto} path={row.serverPath} />
          </dd>
        </div>
      </dl>

      {draft === 'SHORTAGE' && num !== null && <div className="mt-3"><Notice tone="error">Jumlah kurang <b>{fmt(shortageQty(m.planning_quantity, num))} {m.unit}</b> dari planning.</Notice></div>}
      {draft === 'OVER_QUANTITY' && num !== null && <div className="mt-3"><Notice tone="warn">Lebih <b>{fmt(overQty(m.planning_quantity, num))} {m.unit}</b> dari planning — perlu direview.</Notice></div>}
      {draft === 'INCOMPLETE' && <div className="mt-3"><Notice tone="warn">Foto bukti belum ada.</Notice></div>}
      {row.outdated && <div className="mt-3"><Notice tone="warn">Planning material ini berubah setelah Anda mengisi. Cek ulang jumlah.</Notice></div>}
      {err && <div className="mt-3"><Notice tone="error">{err}</Notice></div>}

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">
          {row.sync === 'PENDING' && 'Tersimpan lokal · menunggu sinkron'}
          {row.sync === 'SYNCING' && 'Sinkronisasi...'}
          {row.sync === 'FAILED' && <span className="text-red-600">Sync gagal: {row.syncError}</span>}
          {row.sync === 'SYNCED' && 'Tersinkron ke server'}
          {dirty && ' · belum disimpan'}
        </span>
        {editable && <Button disabled={!dirty || busy} onClick={save}>{busy ? 'Menyimpan...' : 'Simpan'}</Button>}
      </div>
      {showCam && <CameraCapture onCapture={(f) => setFile(f)} onClose={() => setShowCam(false)} />}
    </div>
  )
}
