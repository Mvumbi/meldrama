/**
 * Création ou modification d'une série depuis le tableau de bord, avec ses affiches.
 *
 * Les images sont déjà réduites en WebP dans le navigateur (quelques centaines de Ko).
 * Ici on vérifie l'origine, on ne garde que les champs connus, puis Django valide tout
 * (permissions « séries », vraie image JPEG/PNG/WebP, taille, catégories existantes).
 */
const FIELDS = new Set(['title', 'synopsis', 'is_published', 'remove_cover_horizontal'])
const FILES = new Set(['cover_vertical', 'cover_horizontal'])
const IMAGE_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png'])
const MAX_FILE = 3_000_000

export default defineEventHandler(async (event) => {
  assertSameOriginForm(event)
  const parts = (await readMultipartFormData(event)) || []
  const form = new FormData()
  let id = ''

  for (const part of parts) {
    const name = part.name || ''
    if (part.filename !== undefined) {
      if (!FILES.has(name)) continue
      const type = (part.type || '').toLowerCase()
      if (!IMAGE_TYPES.has(type)) throw createError({ statusCode: 400, statusMessage: 'Image JPEG, PNG ou WebP attendue.' })
      if (part.data.length > MAX_FILE) throw createError({ statusCode: 413, statusMessage: 'Image trop lourde.' })
      const ext = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : 'webp'
      form.append(name, new Blob([new Uint8Array(part.data)], { type }), `${name}.${ext}`)
      continue
    }
    const value = part.data.toString('utf8').slice(0, 6000)
    if (name === 'id') id = value
    else if (name === 'categories') { if (/^\d{1,9}$/.test(value)) form.append('categories', value) }
    else if (FIELDS.has(name)) form.append(name, value)
  }
  // Toutes les catégories décochées : on l'indique explicitement à Django.
  if (parts.some((p) => p.name === 'categories_sent') && !form.has('categories')) form.append('categories', '')

  if (id && !/^\d{1,9}$/.test(id)) throw createError({ statusCode: 400, statusMessage: 'Série inconnue.' })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const result = id
    ? await callDjango(event, `/api/admin/series/${id}/`, { method: 'PATCH', body: form })
    : await callDjango(event, '/api/admin/series/', { method: 'POST', body: form })
  return relay(event, result)
})
