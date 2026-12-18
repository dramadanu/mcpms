import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { configured } from './lib/supabase'
import Layout from './components/Layout'
import { Loading, Notice } from './components/ui'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import NewChangeover from './pages/NewChangeover'
import Changeover from './pages/Changeover'
import Checksheet from './pages/Checksheet'
import MaterialForm from './pages/MaterialForm'

function Gate() {
  const { ready, session } = useAuth()
  if (!ready) return <Loading />
  if (!session) return <Login />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/new" element={<NewChangeover />} />
        <Route path="/c/:id" element={<Changeover />} />
        <Route path="/c/:id/add" element={<MaterialForm />} />
        <Route path="/c/:id/material/:mid" element={<MaterialForm />} />
        <Route path="/c/:id/g/:gid" element={<Checksheet />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  if (!configured) return <div className="p-4"><Notice tone="error">VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY belum diisi. Salin .env.example menjadi .env.local lalu isi.</Notice></div>
  return <BrowserRouter><AuthProvider><Gate /></AuthProvider></BrowserRouter>
}
