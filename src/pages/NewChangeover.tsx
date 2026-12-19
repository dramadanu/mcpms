import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api } from '../services/api'
import { useCached } from '../hooks/useCached'
import { BackLink, Button, Card, Field, Loading, Notice, inputCls } from '../components/ui'
import { useAuth } from '../context/AuthContext'

const schema = z.object({
  model_name: z.string().trim().min(1, 'Isi nama model'),
  work_order_no: z.string().trim().min(1, 'Isi nomor WO'),
  current_model_name: z.string().optional(),
  planned_production_quantity: z.string().optional(),
  planned_start_at: z.string().optional(),
  preparation_deadline: z.string().optional(),
})
type Form = z.infer<typeof schema>

export default function NewChangeover() {
  const [sp] = useSearchParams()
  const lineId = sp.get('line') ?? ''
  const nav = useNavigate()
  const { canManage } = useAuth()
  const masters = useCached('masters', api.getMasters)
  const [err, setErr] = useState<string | null>(null)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) })

  if (!canManage) return <Notice tone="error">Hanya Process Engineer / Leader yang dapat membuat changeover.</Notice>
  if (!masters.data) return <Loading />
  const { lines, models } = masters.data
  const line = lines.find((l) => l.id === lineId)

  async function onSubmit(v: Form) {
    setErr(null)
    if (!navigator.onLine) return setErr('Membuat changeover membutuhkan koneksi internet.')
    try {
      // Nama model diketik manual; kalau belum ada otomatis dibuat.
      const modelId = await api.getOrCreateModel(v.model_name)
      const currentId = v.current_model_name?.trim() ? await api.getOrCreateModel(v.current_model_name) : null
      const co = await api.createChangeover({
        production_line_id: lineId, model_id: modelId, current_model_id: currentId, work_order_no: v.work_order_no,
        planned_production_quantity: v.planned_production_quantity ? Number(v.planned_production_quantity) : null,
        planned_start_at: v.planned_start_at ? new Date(v.planned_start_at).toISOString() : null,
        preparation_deadline: v.preparation_deadline ? new Date(v.preparation_deadline).toISOString() : null,
      })
      await masters.reload()
      nav(`/c/${co.id}`, { replace: true })
    } catch (e) { setErr((e as Error).message) }
  }

  return (
    <div>
      <BackLink to="/">Kembali</BackLink>
      <h1 className="mb-1 text-xl font-bold">Changeover Baru</h1>
      <p className="mb-3 text-sm text-slate-600">Line: <b>{line?.line_name ?? '-'}</b></p>
      <datalist id="model-list">{models.map((m) => <option key={m.id} value={m.model_name} />)}</datalist>
      <Card>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Nama model yang akan jalan (ketik manual)" error={errors.model_name?.message}>
            <input className={inputCls} list="model-list" autoComplete="off" placeholder="Ketik nama model" {...register('model_name')} />
          </Field>
          <Field label="Nomor WO" error={errors.work_order_no?.message}>
            <input className={inputCls} autoComplete="off" placeholder="Contoh: WO-2026-001" {...register('work_order_no')} />
          </Field>
          <Field label="Nama model saat ini (opsional)">
            <input className={inputCls} list="model-list" autoComplete="off" placeholder="Ketik nama model" {...register('current_model_name')} />
          </Field>
          <Field label="Rencana qty produksi (opsional)"><input className={inputCls} type="number" min={0} step="any" {...register('planned_production_quantity')} /></Field>
          <Field label="Rencana mulai produksi (opsional)"><input className={inputCls} type="datetime-local" {...register('planned_start_at')} /></Field>
          <Field label="Deadline persiapan (opsional)"><input className={inputCls} type="datetime-local" {...register('preparation_deadline')} /></Field>
          {err && <Notice tone="error">{err}</Notice>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Menyimpan...' : 'Buat Changeover'}</Button>
        </form>
      </Card>
    </div>
  )
}
