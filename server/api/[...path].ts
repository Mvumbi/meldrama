/**
 * Passerelle vers l'API Django, limitée à une liste blanche de routes et de méthodes.
 * Tout le reste (webhook de paiement, admin Django, rafraîchissement de jeton…) est inaccessible ici.
 */
import { relay } from '../utils/django'

const UUID = '[0-9a-fA-F-]{36}'
const SLUG = '[-a-zA-Z0-9_]{1,170}'

const RULES: Array<{ method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; pattern: RegExp }> = [
  { method: 'GET', pattern: /^catalog\/(home|recommendations|categories|banners|series)\/$/ },
  { method: 'GET', pattern: new RegExp(`^catalog/series/${SLUG}/$`) },
  { method: 'GET', pattern: /^catalog\/episodes\/\d{1,9}\/play\/$/ },
  { method: 'POST', pattern: /^catalog\/episodes\/\d{1,9}\/view\/$/ },
  { method: 'GET', pattern: /^subscriptions\/(plans|me)\/$/ },
  { method: 'GET', pattern: /^payments\/countries\/$/ },
  { method: 'GET', pattern: new RegExp(`^payments/${UUID}/$`) },
  { method: 'POST', pattern: /^payments\/checkout\/$/ },
  { method: 'POST', pattern: new RegExp(`^payments/${UUID}/(cancel|retry)/$`) },
  { method: 'GET', pattern: /^auth\/me\/$/ },
  { method: 'PATCH', pattern: /^auth\/me\/$/ },
  { method: 'POST', pattern: /^auth\/password\/reset\/(verify\/|confirm\/)?$/ },
  // Renvoi du code de confirmation de l'adresse email (réponse toujours identique)
  { method: 'POST', pattern: /^auth\/register\/resend\/$/ },
  // Notifications push : clé publique, abonnement et désabonnement du navigateur
  { method: 'GET', pattern: /^push\/key\/$/ },
  { method: 'POST', pattern: /^push\/(subscribe|unsubscribe)\/$/ },
  // Tableau de bord d'administration (chaque route vérifie aussi les permissions côté Django)
  { method: 'GET', pattern: /^admin\/(me|permissions|overview|audience|series|transactions|users|roles|staff|audit|notifications)\/$/ },
  { method: 'POST', pattern: /^admin\/notifications\/$/ },
  { method: 'GET', pattern: /^admin\/(categories|video\/config|pricing|banners|settings|countries|subscriptions)\/$/ },
  { method: 'GET', pattern: /^admin\/logs\/(webhooks|provider-calls)\/$/ },
  { method: 'GET', pattern: /^admin\/users\/purge-unverified\/$/ },
  // Sections reprises de l'admin Django (catégories, réglages, pays/opérateurs, abonnements)
  { method: 'POST', pattern: /^admin\/(categories|subscriptions|users\/purge-unverified)\/$/ },
  { method: 'PATCH', pattern: /^admin\/(categories|banners|countries|operators|subscriptions)\/\d{1,9}\/$/ },
  { method: 'PATCH', pattern: /^admin\/settings\/$/ },
  { method: 'DELETE', pattern: /^admin\/(categories|banners)\/\d{1,9}\/$/ },
  // Tarifs : taux dollar → F CFA et prix des offres en dollars
  { method: 'PATCH', pattern: /^admin\/pricing\/$/ },
  { method: 'PATCH', pattern: /^admin\/pricing\/plans\/[a-z_]{1,20}\/$/ },
  { method: 'GET', pattern: /^admin\/(series|episodes)\/\d{1,9}\/$/ },
  { method: 'PATCH', pattern: /^admin\/(series|episodes)\/\d{1,9}\/$/ },
  { method: 'DELETE', pattern: /^admin\/episodes\/\d{1,9}\/$/ },
  { method: 'POST', pattern: /^admin\/series\/\d{1,9}\/episodes\/$/ },
  // Vidéos Bunny : autorisation d'envoi (signée par Django), annulation, suivi de l'encodage
  { method: 'POST', pattern: /^admin\/episodes\/\d{1,9}\/(upload|upload-failed|refresh)\/$/ },
  { method: 'GET', pattern: /^admin\/users\/\d{1,9}\/$/ },
  { method: 'PATCH', pattern: /^admin\/users\/\d{1,9}\/$/ },
  { method: 'POST', pattern: /^admin\/users\/$/ },
  { method: 'DELETE', pattern: /^admin\/users\/\d{1,9}\/$/ },
  { method: 'POST', pattern: /^admin\/(roles|staff)\/$/ },
  { method: 'PATCH', pattern: /^admin\/(roles|staff)\/\d{1,9}\/$/ },
  { method: 'DELETE', pattern: /^admin\/(roles|staff)\/\d{1,9}\/$/ },
]

const ALLOWED_QUERY = new Set([
  'page', 'page_size', 'search', 'category', 'watched', 'liked',
  // Filtres du tableau de bord
  'days', 'start', 'end', 'status', 'method', 'country', 'currency', 'series', 'ordering', 'filter', 'action', 'joined_days',
  'state', 'source', 'user', 'failed', 'hours', 'started_days',
])

export default defineEventHandler(async (event) => {
  const method = event.method.toUpperCase()
  let path = getRouterParam(event, 'path') || ''
  if (!path.endsWith('/')) path += '/'
  if (path.includes('..') || path.includes('//')) throw createError({ statusCode: 404 })

  const rule = RULES.find((r) => r.method === method && r.pattern.test(path))
  if (!rule) throw createError({ statusCode: 404, statusMessage: 'Introuvable' })

  assertSafeMutation(event)

  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(getQuery(event))) {
    if (ALLOWED_QUERY.has(key) && typeof value === 'string') query[key] = value.slice(0, 1000)
  }
  const body = method === 'GET' ? undefined : await readBody(event)
  // Données d'administration : jamais gardées en cache.
  if (path.startsWith('admin/')) setResponseHeader(event, 'Cache-Control', 'no-store')
  const load = () => callDjango(event, `/api/${path}`, { method: rule.method, body, query })
  // Visiteur non connecté + données publiques : réponse servie depuis un cache court (plus rapide).
  const result = isCacheable(method, path) && isAnonymous(event)
    ? await cachedCall(path, query, load)
    : await load()
  return relay(event, result)
})
