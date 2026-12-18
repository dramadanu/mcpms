import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { syncAll } from '../offline/sync'
import { useOnline } from '../hooks/useOnline'

export default function SyncIndicator() {
  const online = useOnline()
  const c = useLiveQuery(async () => {
    const all = await db.localChecks.toArray()
    return { pending: all.filter((x) => x.sync === 'PENDING').length, syncing: all.filter((x) => x.sync === 'SYNCING').length, failed: all.filter((x) => x.sync === 'FAILED').length }
  }, [], { pending: 0, syncing: 0, failed: 0 })

  let label = 'ONLINE', cls = 'bg-green-100 text-green-800'
  if (!online) { label = c.pending + c.failed ? `OFFLINE · ${c.pending + c.failed} PENDING` : 'OFFLINE'; cls = 'bg-slate-700 text-white' }
  else if (c.failed) { label = `SYNC FAILED (${c.failed})`; cls = 'bg-red-100 text-red-800' }
  else if (c.syncing) { label = 'SYNCING'; cls = 'bg-blue-100 text-blue-800' }
  else if (c.pending) { label = `PENDING SYNC (${c.pending})`; cls = 'bg-orange-100 text-orange-800' }
  const retry = online && (c.failed || c.pending)
  return (
    <button disabled={!retry} onClick={() => void syncAll(true)} className={`rounded-full px-3 py-1 text-xs font-bold ${cls}`} title={retry ? 'Ketuk untuk sinkron ulang' : ''}>
      {label}
    </button>
  )
}
