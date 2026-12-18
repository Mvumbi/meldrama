/**
 * Envoi d'images du tableau de bord hors séries : bannières (création ou modification) et logos d'opérateurs.
 *
 * Même contrôle que series-save : origine du site, champs connus uniquement, vraie image côté Django.
 */
const BANNER_FIELDS = new Set(['title', 'subtitle', 'series', 'order', 'is_active', 'starts_at', 'ends_at'])
const OPERATOR_FIELDS = new Set(['name', 'prefixes', 'color', 'order', 'is_active', 'remove_logo'])
const IMAGE_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png'])
const MAX_FILE = 3_000_000

export default defineEventHandler(async (event) => {
  assertSameOriginForm(event)
  const parts = (await readMultipartFormData(event)) || []
  const form = new FormData()
  let kind = ''
  let id = ''
  for (const part of parts) {
    if (part.filename === undefined && part.name === 'kind') kind = part.data.toString('utf8')
    if (part.filename === undefined && part.name === 'id') id = part.data.toString('utf8')
  }
  if (!['banner', 'operator'].includes(kind)) throw createError({ statusCode: 400, statusMessage: 'Type inconnu.' })
  if (id && !/^\d{1,9}$/.test(id)) throw createError({ statusCode: 400, statusMessage: 'Identifiant invalide.' })
  if (kind === 'operator' && !id) throw createError({ statusCode: 400, statusMessage: 'Opérateur inconnu.' })
  const fields = kind === 'banner' ? BANNER_FIELDS : OPERATOR_FIELDS
  const fileField = kind === 'banner' ? 'image' : 'logo'

  for (const part of parts) {
    const name = part.name || ''
    if (part.filename !== undefined) {
      if (name !== fileField) continue
      const type = (part.type || '').toLowerCase()
      if (!IMAGE_TYPES.has(type)) throw createError({ statusCode: 400, statusMessage: 'Image JPEG, PNG ou WebP attendue.' })
      if (part.data.length > MAX_FILE) throw createError({ statusCode: 413, statusMessage: 'Image trop lourde (3 Mo maximum).' })
      const ext = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : 'webp'
      form.append(name, new Blob([new Uint8Array(part.data)], { type }), `${name}.${ext}`)
      continue
    }
    if (fields.has(name)) form.append(name, part.data.toString('utf8').slice(0, 1000))
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const path = kind === 'banner' ? (id ? `/api/admin/banners/${id}/` : '/api/admin/banners/') : `/api/admin/operators/${id}/`
  const result = await callDjango(event, path, { method: id ? 'PATCH' : 'POST', body: form })
  return relay(event, result)
})
