const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']
const MAX_RAW = 20 * 1024 * 1024
const TARGET = 900 * 1024

// Kompres foto: maks sisi 1600px, JPEG, turunkan kualitas sampai < ~900KB.
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('File harus berupa gambar')
  if (file.size > MAX_RAW) throw new Error('Ukuran foto terlalu besar (maks 20 MB)')
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    let blob: Blob | null = null
    for (const q of [0.8, 0.65, 0.5, 0.4]) {
      blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q))
      if (blob && blob.size <= TARGET) break
    }
    if (!blob) throw new Error('Kompresi gagal')
    return blob
  } catch (e) {
    // Fallback aman: pakai file asli hanya bila format diizinkan dan tidak terlalu besar.
    if (ALLOWED.includes(file.type) && file.size <= 5 * 1024 * 1024) return file
    throw new Error('Foto tidak bisa dikompres. Coba ambil ulang foto. ' + (e as Error).message)
  }
}
