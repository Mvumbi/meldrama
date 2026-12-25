/**
 * Téléchargement des rapports du tableau de bord.
 * - ?report=transactions (par défaut) : PDF ou CSV des transactions ;
 * - ?report=users | subscriptions | pricing : PDF des pages Utilisateurs, Abonnements, Tarifs.
 * Le fichier est produit par Django, qui vérifie les permissions de la page et « export ».
 */
const REPORTS: Record<string, { path: string; formats: string[]; query: string[] }> = {
  transactions: {
    path: 'transactions',
    formats: ['pdf', 'csv'],
    query: ['days', 'start', 'end', 'status', 'method', 'country', 'currency', 'series', 'search'],
  },
  users: {
    path: 'users',
    formats: ['pdf'],
    query: ['search', 'filter', 'country', 'joined_days', 'joined_start', 'joined_end', 'ordering'],
  },
  subscriptions: { path: 'subscriptions', formats: ['pdf'], query: ['state', 'source', 'search', 'user', 'started_days'] },
  pricing: { path: 'pricing', formats: ['pdf'], query: [] },
}
const TYPES: Record<string, string> = { pdf: 'application/pdf', csv: 'text/csv; charset=utf-8' }

export default defineEventHandler(async (event) => {
  const format = getRouterParam(event, 'format') || ''
  const raw = getQuery(event)
  const name = typeof raw.report === 'string' ? raw.report : 'transactions'
  const report = REPORTS[name]
  if (!TYPES[format] || !report || !report.formats.includes(format)) {
    throw createError({ statusCode: 404, statusMessage: 'Introuvable' })
  }

  const allowed = new Set(report.query)
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (allowed.has(key) && typeof value === 'string') query[key] = value.slice(0, 100)
  }
  const result = await callDjango<ArrayBuffer>(event, `/api/admin/${report.path}/export.${format}`, { query, raw: true })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (result.status !== 200) {
    let message = 'Export impossible.'
    try {
      message = JSON.parse(new TextDecoder().decode(result.data)).detail || message
    } catch { /* réponse non JSON */ }
    throw createError({ statusCode: result.status === 401 ? 401 : result.status, statusMessage: message })
  }
  const disposition = result.headers.get('content-disposition') || `attachment; filename="meldrama-${name}.${format}"`
  setResponseHeader(event, 'Content-Type', TYPES[format])
  setResponseHeader(event, 'Content-Disposition', disposition)
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  return Buffer.from(result.data)
})
