import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import type { MaterialStatus, SubmissionStatus, ChangeoverStatus } from '../types'

export function Button({ variant = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'success' }) {
  const v = {
    primary: 'bg-blue-600 text-white active:bg-blue-700',
    secondary: 'bg-white text-slate-700 border border-slate-300 active:bg-slate-100',
    danger: 'bg-red-600 text-white active:bg-red-700',
    success: 'bg-green-600 text-white active:bg-green-700',
  }[variant]
  return <button {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`} />
}
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <div className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>{children}</div>
export const inputCls = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100'
export const Field = ({ label, error, children }: { label: string; error?: string; children: ReactNode }) =>
  <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>{children}{error && <span className="mt-1 block text-sm text-red-600">{error}</span>}</label>
export const Notice = ({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) => {
  const c = { info: 'bg-blue-50 text-blue-800 border-blue-200', warn: 'bg-orange-50 text-orange-800 border-orange-200', error: 'bg-red-50 text-red-800 border-red-200', ok: 'bg-green-50 text-green-800 border-green-200' }[tone]
  return <div className={`rounded-xl border px-3 py-2 text-sm ${c}`}>{children}</div>
}
export const Loading = ({ text = 'Memuat...' }: { text?: string }) => <p className="py-10 text-center text-slate-500">{text}</p>
export const BackLink = ({ to, children }: { to: string; children: ReactNode }) =>
  <Link to={to} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-blue-700"><ChevronLeft size={16} />{children}</Link>
export const ProgressBar = ({ value, total }: { value: number; total: number }) =>
  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-green-500" style={{ width: `${total ? (value / total) * 100 : 0}%` }} /></div>

const tone: Record<string, string> = {
  CHECKED: 'bg-green-100 text-green-800', APPROVED: 'bg-green-100 text-green-800', COMPLETED: 'bg-green-100 text-green-800',
  SHORTAGE: 'bg-red-100 text-red-800', REJECTED: 'bg-red-100 text-red-800', ATTENTION_REQUIRED: 'bg-red-100 text-red-800',
  OVER_QUANTITY: 'bg-orange-100 text-orange-800', INCOMPLETE: 'bg-orange-100 text-orange-800',
  SUBMITTED: 'bg-blue-100 text-blue-800', UNDER_REVIEW: 'bg-blue-100 text-blue-800', PENDING_APPROVAL: 'bg-blue-100 text-blue-800', IN_PROGRESS: 'bg-sky-100 text-sky-800',
  NOT_CHECKED: 'bg-slate-100 text-slate-600', DRAFT: 'bg-slate-100 text-slate-600', PREPARING: 'bg-slate-100 text-slate-700',
}
export function StatusBadge({ status }: { status: MaterialStatus | SubmissionStatus | ChangeoverStatus }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone[status] ?? 'bg-slate-100'}`}>{status.replace('_', ' ')}</span>
}
