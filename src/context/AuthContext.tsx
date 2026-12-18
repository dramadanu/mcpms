import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useCached } from '../hooks/useCached'
import { api } from '../services/api'
import type { Profile, UserRole } from '../types'

interface Auth {
  ready: boolean; session: Session | null; userId: string | null; profile: Profile | null
  isAdmin: boolean; isPE: boolean; canManage: boolean
  canEditGroup: (gid: string) => boolean; canReview: (gid: string) => boolean
  signOut: () => Promise<void>
}
const Ctx = createContext<Auth>(null!)
export const useAuth = () => useContext(Ctx)

// Saat offline & token kadaluarsa, supabase-js bisa gagal membaca sesi. Fallback: baca sesi tersimpan.
function storedSession(): Session | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!
      if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const v = JSON.parse(localStorage.getItem(k) || 'null')
        if (v?.user?.id) return v as Session
      }
    }
  } catch { /* abaikan */ }
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? (navigator.onLine ? null : storedSession()))
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null
  const me = useCached(userId ? `me:${userId}` : null, () => api.getMe(userId!))
  const roles: UserRole[] = me.data?.roles ?? []

  const value = useMemo<Auth>(() => {
    const isAdmin = roles.some((r) => r.role_name === 'admin')
    const isPE = roles.some((r) => r.role_name === 'process_engineer')
    const isLeader = roles.some((r) => ['group_leader', 'team_leader'].includes(r.role_name))
    return {
      ready: ready && (!userId || !me.loading), session, userId, profile: me.data?.profile ?? null,
      isAdmin, isPE, canManage: isAdmin || isPE || isLeader,
      // UI saja; penegakan sebenarnya oleh RLS di database
      // Semua user login boleh checklist; hanya PE/Leader yang boleh kelola material & review.
      canEditGroup: () => !!userId,
      canReview: () => isPE || isLeader,
      signOut: async () => { await supabase.auth.signOut(); setSession(null) },
    }
  }, [ready, session, userId, me.data, me.loading])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
