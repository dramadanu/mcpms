import { useEffect, useRef, useState } from 'react'
import { Button, Notice } from './ui'

// Membuka kamera langsung di dalam halaman (laptop/HP). Butuh HTTPS atau localhost.
export default function CameraCapture({ onCapture, onClose }: { onCapture: (f: File) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr('Browser ini tidak bisa membuka kamera (butuh HTTPS atau localhost). Pakai tombol "Pilih File".')
      return
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
      .then((s) => {
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s
        if (video.current) { video.current.srcObject = s; void video.current.play() }
        setReady(true)
      })
      .catch((e: Error) => {
        if (e.name === 'NotAllowedError') setErr('Izin kamera ditolak. Klik ikon kamera/gembok di address bar browser, pilih Izinkan, lalu coba lagi.')
        else if (e.name === 'NotFoundError') setErr('Kamera tidak ditemukan di perangkat ini.')
        else setErr('Kamera gagal dibuka: ' + e.message)
      })
    return () => { alive = false; stream.current?.getTracks().forEach((t) => t.stop()) }
  }, [])

  function snap() {
    const v = video.current
    if (!v || !v.videoWidth) return setErr('Kamera belum siap, tunggu sebentar.')
    const c = document.createElement('canvas')
    c.width = v.videoWidth; c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    c.toBlob((b) => {
      if (!b) return setErr('Gagal mengambil gambar.')
      onCapture(new File([b], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }))
      onClose()
    }, 'image/jpeg', 0.9)
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4">
      <div className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-3">
        {err ? <Notice tone="error">{err}</Notice> : (
          <video ref={video} playsInline muted className="w-full rounded-xl bg-black" />
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button disabled={!ready || !!err} onClick={snap}>Ambil Foto</Button>
        </div>
      </div>
    </div>
  )
}
