import { useCallback, useEffect, useRef, useState } from 'react'
import { cached } from '../lib/cache'
import { syncEvents } from '../offline/sync'

interface State<T> { data: T | null; loading: boolean; error: string | null; stale: boolean; savedAt: number }
const init = { data: null, loading: true, error: null, stale: false, savedAt: 0 }

export function useCached<T>(key: string | null, fetcher: () => Promise<T>) {
  const [s, setS] = useState<State<T>>(init)
  const ref = useRef(fetcher)
  ref.current = fetcher
  const load = useCallback(async () => {
    if (!key) return
    try {
      const r = await cached(key, () => ref.current())
      setS({ data: r.data, loading: false, error: null, stale: r.stale, savedAt: r.savedAt })
    } catch (e) {
      setS((p) => ({ ...p, loading: false, error: (e as Error).message }))
    }
  }, [key])
  useEffect(() => { setS(init); void load() }, [load])
  useEffect(() => {
    const h = () => { void load() }
    window.addEventListener('online', h)
    syncEvents.addEventListener('synced', h)
    return () => { window.removeEventListener('online', h); syncEvents.removeEventListener('synced', h) }
  }, [load])
  return { ...s, reload: load }
}
