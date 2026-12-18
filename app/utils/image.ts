/** Redimensionne une image dans le navigateur (sans l'agrandir) et la convertit en WebP (ou JPEG en secours). */
export async function shrinkImage(file: File, maxW: number, maxH: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const encode = (type: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, 0.86))
  const webp = await encode('image/webp')
  if (webp && webp.type === 'image/webp') return webp
  const jpeg = await encode('image/jpeg')
  if (!jpeg) throw new Error('Image illisible.')
  return jpeg
}

/** Envoi multipart vers une route serveur du site (même origine), avec un message d'erreur lisible. */
export async function postForm<T>(url: string, body: FormData): Promise<T> {
  try {
    return await $fetch<T>(url, { method: 'POST', body, credentials: 'same-origin', timeout: 60_000 })
  } catch (e) {
    const err = e as { status?: number; data?: { detail?: string; errors?: Record<string, string>; statusMessage?: string; message?: string } }
    const first = err.data?.errors ? Object.values(err.data.errors)[0] : ''
    throw new Error(first || err.data?.detail || err.data?.statusMessage || err.data?.message
      || (err.status === 403 ? 'Accès refusé.' : 'Enregistrement impossible. Réessayez.'))
  }
}
