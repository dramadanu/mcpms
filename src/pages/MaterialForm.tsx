import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api } from '../services/api'
import { useCached } from '../hooks/useCached'
import { useChangeoverView } from '../hooks/useChangeoverView'
import { BackLink, Button, Card, Field, Loading, Notice, inputCls } from '../components/ui'
import { useAuth } from '../context/AuthContext'

const schema = z.object({
  material_name: z.string().trim().min(1, 'Nama material wajib'),
  planning_quantity: z.coerce.number({ message: 'Isi angka' }).min(0, 'Tidak boleh negatif'),
  unit: z.string().trim().min(1, 'Unit wajib'),
  group_name: z.string().trim().min(1, 'Nama group wajib'),
  photo_required: z.boolean(),
})
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

export default function MaterialForm() {
  const { id = '', mid } = useParams()
  const nav = useNavigate()
  const { canManage } = useAuth()
  const masters = useCached('masters', api.getMasters)
  const view = useChangeoverView(id)
  const [err, setErr] = useState<string | null>(null)
  const editing = view.rows.find((r) => r.material.id === mid)?.material
  const editingGroup = masters.data?.groups.find((g) => g.id === editing?.responsibility_group_id)?.group_name ?? ''
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    values: editing
      ? { material_name: editing.material_name, planning_quantity: editing.planning_quantity, unit: editing.unit, group_name: editingGroup, photo_required: editing.photo_required }
      : undefined,
    defaultValues: { photo_required: true, unit: 'PCS' },
  })

  if (!canManage) return <Notice tone="error">Hanya Process Engineer / Leader yang dapat mengelola daftar material.</Notice>
  if (!masters.data || view.loading) return <Loading />
  const groups = masters.data.groups.filter((g) => g.is_active)

  async function onSubmit(v: FormOut) {
    setErr(null)
    if (!navigator.onLine) return setErr('Mengubah daftar material membutuhkan koneksi internet.')
    try {
      // Use an existing group selected by name; keep the current group for edits if the name cannot be resolved.
      const gid = masters.data?.groups.find(
        (g) => g.group_name.trim().toLowerCase() === v.group_name.trim().toLowerCase(),
      )?.id ?? editing?.responsibility_group_id ?? ''
      await api.saveMaterial({
        id: mid, changeover_id: id, material_name: v.material_name, planning_quantity: v.planning_quantity,
        unit: v.unit, responsibility_group_id: gid, photo_required: v.photo_required,
      })
      await masters.reload()
      await view.reload()
      nav(`/c/${id}`, { replace: true })
    } catch (e) { setErr((e as Error).message) }
  }
  async function remove() {
    if (!mid || !confirm('Hapus material ini?')) return
    try { await api.deleteMaterial(mid); await view.reload(); nav(`/c/${id}`, { replace: true }) } catch (e) { setErr((e as Error).message) }
  }

  return (
    <div>
      <BackLink to={`/c/${id}`}>Kembali</BackLink>
      <h1 className="mb-3 text-xl font-bold">{mid ? 'Ubah Material' : 'Tambah Material'}</h1>
      <datalist id="group-list">{groups.map((g) => <option key={g.id} value={g.group_name} />)}</datalist>
      <datalist id="unit-list">{['PCS', 'SET', 'UNIT', 'KG', 'M', 'ROLL', 'PACK', 'BOX'].map((u) => <option key={u} value={u} />)}</datalist>
      <Card>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Material Name" error={errors.material_name?.message}><input className={inputCls} autoComplete="off" {...register('material_name')} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jumlah Planning" error={errors.planning_quantity?.message}><input className={inputCls} type="number" inputMode="decimal" step="any" min={0} {...register('planning_quantity')} /></Field>
            <Field label="Unit (PCS, SET, KG...)" error={errors.unit?.message}><input className={inputCls} list="unit-list" autoComplete="off" {...register('unit')} /></Field>
          </div>
          <Field label="Group Penanggung Jawab (ketik manual)" error={errors.group_name?.message}>
            <input className={inputCls} list="group-list" autoComplete="off" placeholder="Contoh: Group Leader 2, QC, Gudang" {...register('group_name')} />
          </Field>
          <Notice tone="info">Group baru otomatis dibuat. Agar ada PIC yang bisa mengisi checksheet-nya, user harus didaftarkan ke group itu.</Notice>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" {...register('photo_required')} />Foto bukti wajib</label>
          {err && <Notice tone="error">{err}</Notice>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Menyimpan...' : 'Simpan'}</Button>
          {mid && <Button type="button" variant="danger" className="w-full" onClick={remove}>Hapus Material</Button>}
        </form>
      </Card>
    </div>
  )
}
