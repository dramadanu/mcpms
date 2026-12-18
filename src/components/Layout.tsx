import { Link, NavLink, Outlet } from 'react-router-dom'
import { Home, LogOut } from 'lucide-react'
import SyncIndicator from './SyncIndicator'
import { useAuth } from '../context/AuthContext'

export default function Layout() {
  const { signOut, profile } = useAuth()
  return (
    <div className="mx-auto min-h-screen max-w-2xl pb-24">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <Link to="/" className="text-lg font-extrabold text-blue-700">MCPMS</Link>
        <div className="flex items-center gap-2">
          {profile?.full_name && <span className="hidden text-xs text-slate-500 sm:block">{profile.full_name}</span>}
          <SyncIndicator />
        </div>
      </header>
      <main className="p-4"><Outlet /></main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-2xl">
          <NavLink to="/" end className={({ isActive }) => `flex flex-1 flex-col items-center py-2 text-xs ${isActive ? 'font-bold text-blue-700' : 'text-slate-500'}`}><Home size={20} />Beranda</NavLink>
          <button onClick={() => void signOut()} className="flex flex-1 flex-col items-center py-2 text-xs text-slate-500"><LogOut size={20} />Keluar</button>
        </div>
      </nav>
    </div>
  )
}
