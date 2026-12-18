import { db } from '../lib/db'
import { compressImage } from '../lib/image'
import { uuid } from '../lib/uuid'
import { enqueue, syncAll } from './sync'
import type { MaterialWithCheck } from '../types'

// Simpan hasil pengecekan + foto ke IndexedDB, lalu antrikan sinkronisasi.
export async function saveEntry(p: { material: MaterialWithCheck; actual: number | null; remarks?: string; photo?: File | null }) {
  const m = p.material
  const existing = await db.localChecks.get(m.id)
  const checkId = existing?.check_id ?? m.check?.id ?? uuid()

  if (p.photo) {
    const blob = await compressImage(p.photo)
    const id = uuid()
    // 1 foto per material (default): ganti foto lokal yang belum terupload
    await db.photos.where('check_id').equals(checkId).filter((x) => !x.uploaded).delete()
    await db.photos.add({
      id, check_id: checkId, material_id: m.id, changeover_id: m.changeover_id, blob,
      name: p.photo.name || `${id}.jpg`, mime: blob.type || 'image/jpeg', size: blob.size,
      path: `changeovers/${m.changeover_id}/${m.responsibility_group_id}/${checkId}/${id}.jpg`,
      uploaded: false, createdAt: Date.now(),
    })
  }
  await db.localChecks.put({
    material_id: m.id, check_id: checkId, changeover_id: m.changeover_id, group_id: m.responsibility_group_id,
    actual_quantity: p.actual, remarks: p.remarks ?? existing?.remarks ?? '',
    base_version: m.updated_at, sync: 'PENDING', updatedAt: Date.now(),
  })
  await enqueue(m.id)
  void syncAll(true)
}
