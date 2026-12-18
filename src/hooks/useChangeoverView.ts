import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type SyncState } from '../lib/db'
import { calcStatus } from '../lib/status'
import { api } from '../services/api'
import { useCached } from './useCached'
import type { MaterialStatus, MaterialWithCheck } from '../types'

export interface Row {
  material: MaterialWithCheck
  actual: number | null
  hasPhoto: boolean
  status: MaterialStatus
  sync: SyncState | null
  syncError?: string
  outdated: boolean // planning berubah setelah PIC mengisi
  checkId: string | null
  localPhoto: Blob | null
  serverPath: string | null
}

// Menggabungkan data server (cache) + data lokal IndexedDB menjadi satu tampilan.
export function useChangeoverView(id: string) {
  const bundle = useCached(`bundle:${id}`, () => api.getBundle(id))
  const locals = useLiveQuery(() => db.localChecks.where('changeover_id').equals(id).toArray(), [id], [])
  const photos = useLiveQuery(() => db.photos.where('changeover_id').equals(id).toArray(), [id], [])

  const rows: Row[] = useMemo(() => {
    const mats = bundle.data?.materials ?? []
    return mats.map((m) => {
      const lc = locals.find((c) => c.material_id === m.id)
      const sc = m.check
      const lp = photos.filter((p) => p.material_id === m.id).sort((a, b) => b.createdAt - a.createdAt)[0]
      const useLocal = !!lc && (lc.sync !== 'SYNCED' || !sc || bundle.savedAt <= (lc.syncedAt ?? 0))
      const actual = useLocal ? lc!.actual_quantity : (sc?.actual_quantity ?? null)
      const ev = [...(sc?.material_evidence ?? [])].sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))
      const hasPhoto = !!lp || ev.length > 0
      return {
        material: m, actual, hasPhoto,
        status: calcStatus(m.planning_quantity, actual, m.photo_required, hasPhoto),
        sync: lc?.sync ?? null, syncError: lc?.error,
        outdated: !!lc && lc.sync !== 'SYNCED' && lc.base_version !== m.updated_at,
        checkId: lc?.check_id ?? sc?.id ?? null,
        localPhoto: lp?.blob ?? null, serverPath: ev[0]?.storage_path ?? null,
      }
    })
  }, [bundle.data, bundle.savedAt, locals, photos])

  return {
    loading: bundle.loading, error: bundle.error, stale: bundle.stale, reload: bundle.reload,
    changeover: bundle.data?.changeover ?? null, submissions: bundle.data?.submissions ?? [], rows,
  }
}
