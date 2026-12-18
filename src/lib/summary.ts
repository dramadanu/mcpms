import type { Row } from '../hooks/useChangeoverView'

export interface Counts { total: number; checked: number; shortage: number; over: number; pending: number }
export function summarize(rows: Row[]): Counts {
  const c = { total: rows.length, checked: 0, shortage: 0, over: 0, pending: 0 }
  for (const r of rows) {
    if (r.status === 'CHECKED') c.checked++
    else if (r.status === 'SHORTAGE') c.shortage++
    else if (r.status === 'OVER_QUANTITY') c.over++
    else c.pending++
  }
  return c
}
