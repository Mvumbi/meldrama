/**
 * Téléchargement des rapports du tableau de bord (PDF ou CSV des transactions).
 * Le fichier est produit par Django, qui vérifie les permissions « ventes » et « export ».
 */
const ALLOWED = new Set(['days', 'start', 'end', 'status', 'method', 'country', 'currency', 'series', 'search'])
const TYPES: Record<string, string> = { pdf: 'application/pdf', csv: 'text/csv; charset=utf-8' }

export default defineEventHandler(async (event) => {
  const format = getRouterParam(event, 'format') || ''
  if (!TYPES[format]) throw createError({ statusCode: 404, statusMessage: 'Introuvable' })

  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(getQuery(event))) {
    if (ALLOWED.has(key) && typeof value === 'string') query[key] = value.slice(0, 100)
  }
  const result = await callDjango<ArrayBuffer>(event, `/api/admin/transactions/export.${format}`, { query, raw: true })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (result.status !== 200) {
    let message = 'Export impossible.'
    try {
      message = JSON.parse(new TextDecoder().decode(result.data)).detail || message
    } catch { /* réponse non JSON */ }
    throw createError({ statusCode: result.status === 401 ? 401 : result.status, statusMessage: message })
  }
  const disposition = result.headers.get('content-disposition') || `attachment; filename="meldrama-transactions.${format}"`
  setResponseHeader(event, 'Content-Type', TYPES[format])
  setResponseHeader(event, 'Content-Disposition', disposition)
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  return Buffer.from(result.data)
})
