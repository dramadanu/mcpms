import { db, type QueueItem } from '../lib/db'
import { supabase, BUCKET } from '../lib/supabase'

export const syncEvents = new EventTarget()
let running = false

export async function enqueue(materialId: string) {
  const existing = await db.syncQueue.where('material_id').equals(materialId).first()
  if (existing) await db.syncQueue.update(existing.id!, { attempts: 0, lastTryAt: 0 })
  else await db.syncQueue.add({ material_id: materialId, attempts: 0, createdAt: Date.now() })
}

const backoff = (n: number) => Math.min(5000 * 2 ** n, 5 * 60 * 1000)

export async function syncAll(force = false) {
  if (running || !navigator.onLine) return
  running = true
  try {
    const items = await db.syncQueue.toArray()
    let any = false
    for (const it of items) {
      if (!force && it.attempts > 0 && Date.now() - (it.lastTryAt ?? 0) < backoff(it.attempts)) continue
      await syncOne(it)
      any = true
    }
    if (any) syncEvents.dispatchEvent(new Event('synced'))
  } finally {
    running = false
  }
}

// Idempotent: UUID stabil + upsert, jadi aman diulang (retry) tanpa duplikasi.
async function syncOne(it: QueueItem) {
  const lc = await db.localChecks.get(it.material_id)
  if (!lc) { await db.syncQueue.delete(it.id!); return }
  const snapshot = lc.updatedAt
  await db.localChecks.update(lc.material_id, { sync: 'SYNCING', error: undefined })
  try {
    const photos = await db.photos.where('check_id').equals(lc.check_id).toArray()

    // 1) upload foto ke Storage (409 "already exists" dianggap sukses -> idempotent)
    for (const p of photos.filter((x) => !x.uploaded)) {
      const { error } = await supabase.storage.from(BUCKET).upload(p.path, p.blob, { contentType: p.mime })
      if (error && !/already exists|duplicate/i.test(error.message)) throw new Error('Upload foto: ' + error.message)
      await db.photos.update(p.id, { uploaded: true })
    }

    // 2) simpan record check
    const { data: chk, error: e1 } = await supabase.from('material_checks')
      .upsert({ id: lc.check_id, changeover_material_id: lc.material_id, actual_quantity: lc.actual_quantity, remarks: lc.remarks || null }, { onConflict: 'id' })
      .select('id').single()
    if (e1 || !chk) throw new Error('Simpan check: ' + (e1?.message ?? 'tanpa respons'))

    // 3) simpan metadata foto
    if (photos.length) {
      const { error: e2 } = await supabase.from('material_evidence').upsert(
        photos.map((p) => ({ id: p.id, material_check_id: lc.check_id, storage_path: p.path, original_file_name: p.name, mime_type: p.mime, file_size: p.size })),
        { onConflict: 'id', ignoreDuplicates: true },
      )
      if (e2) throw new Error('Simpan foto: ' + e2.message)
    }

    // 4) server sudah konfirmasi -> baru tandai SYNCED (kecuali user mengedit lagi saat sync)
    const fresh = await db.localChecks.get(lc.material_id)
    if (fresh && fresh.updatedAt === snapshot) {
      await db.localChecks.update(lc.material_id, { sync: 'SYNCED', syncedAt: Date.now(), error: undefined })
      await db.syncQueue.delete(it.id!)
    } else {
      await db.localChecks.update(lc.material_id, { sync: 'PENDING' })
      await db.syncQueue.update(it.id!, { attempts: 0 })
    }
  } catch (e) {
    const msg = (e as Error).message
    await db.localChecks.update(lc.material_id, { sync: 'FAILED', error: msg })
    await db.syncQueue.update(it.id!, { attempts: it.attempts + 1, lastError: msg, lastTryAt: Date.now() })
  }
}

// Bersihkan data lokal yang sudah SYNCED > 7 hari (foto + record), data belum sync tidak disentuh.
export async function pruneSynced() {
  const cutoff = Date.now() - 7 * 24 * 3600 * 1000
  const old = await db.localChecks.where('sync').equals('SYNCED').filter((c) => (c.syncedAt ?? 0) < cutoff).toArray()
  for (const c of old) {
    await db.photos.where('check_id').equals(c.check_id).filter((p) => p.uploaded).delete()
    await db.localChecks.delete(c.material_id)
  }
}

export function startSync() {
  const run = () => { void syncAll() }
  window.addEventListener('online', async () => {
    await supabase.auth.getSession() // refresh token bila perlu
    run()
  })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) run() })
  setInterval(run, 20000)
  void pruneSynced()
  run()
}
