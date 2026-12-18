import { db } from './db'

// Coba ambil dari server; bila gagal/offline pakai salinan terakhir di IndexedDB.
export async function cached<T>(key: string, fetcher: () => Promise<T>): Promise<{ data: T; stale: boolean; savedAt: number }> {
  if (navigator.onLine) {
    try {
      const data = await fetcher()
      const savedAt = Date.now()
      await db.cache.put({ key, data, savedAt })
      return { data, stale: false, savedAt }
    } catch (e) {
      const row = await db.cache.get(key)
      if (row) return { data: row.data as T, stale: true, savedAt: row.savedAt }
      throw e
    }
  }
  const row = await db.cache.get(key)
  if (row) return { data: row.data as T, stale: true, savedAt: row.savedAt }
  throw new Error('Offline dan data ini belum pernah diunduh. Buka sekali saat online.')
}
