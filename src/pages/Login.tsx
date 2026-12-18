import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Button, Card, Field, Notice, inputCls } from '../components/ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null)
    if (!navigator.onLine) return setErr('Login pertama kali membutuhkan koneksi internet.')
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setErr(error.message)
    setBusy(false)
  }
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-4">
      <h1 className="text-3xl font-extrabold text-blue-700">MCPMS</h1>
      <p className="mb-6 text-slate-600">Model Change Preparation Monitoring System</p>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email"><input className={inputCls} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          <Field label="Password"><input className={inputCls} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
          {err && <Notice tone="error">{err}</Notice>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Masuk...' : 'Masuk'}</Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-slate-500">Akun dibuat oleh Administrator.</p>
    </div>
  )
}
