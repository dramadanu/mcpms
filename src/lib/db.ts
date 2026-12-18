import Dexie, { type Table } from 'dexie'

export type SyncState = 'PENDING' | 'SYNCING' | 'FAILED' | 'SYNCED'

// Cache hasil baca server (offline read)
export interface CacheRow { key: string; data: unknown; savedAt: number }
// Hasil pengecekan lokal, per material
export interface LocalCheck {
  material_id: string; check_id: string; changeover_id: string; group_id: string
  actual_quantity: number | null; remarks: string
  base_version: string // updated_at material saat PIC mengisi (deteksi planning berubah)
  sync: SyncState; error?: string; updatedAt: number; syncedAt?: number
}
export interface LocalPhoto {
  id: string; check_id: string; material_id: string; changeover_id: string
  blob: Blob; name: string; mime: string; size: number; path: string; uploaded: boolean; createdAt: number
}
export interface QueueItem { id?: number; material_id: string; attempts: number; lastError?: string; lastTryAt?: number; createdAt: number }

class McpmsDb extends Dexie {
  cache!: Table<CacheRow, string>
  localChecks!: Table<LocalCheck, string>
  photos!: Table<LocalPhoto, string>
  syncQueue!: Table<QueueItem, number>
  constructor() {
    super('mcpms')
    this.version(1).stores({
      cache: 'key',
      localChecks: 'material_id, changeover_id, sync',
      photos: 'id, check_id, material_id, changeover_id',
      syncQueue: '++id, &material_id',
    })
  }
}
export const db = new McpmsDb()
