/**
 * Mesure d'audience du site : une page vue → transmise à Django avec l'origine géographique
 * fournie par Vercel (pays, région, ville) et un identifiant de visiteur anonyme.
 *
 * - L'identifiant est un nombre aléatoire dans un cookie httpOnly (aucune donnée personnelle).
 *   Django n'en garde qu'une empreinte irréversible.
 * - La géolocalisation vient des en-têtes de Vercel ; elle n'est acceptée par Django qu'avec
 *   le secret partagé du proxy (impossible à falsifier depuis le navigateur).
 */
import { randomUUID } from 'node:crypto'

const COOKIE = 'md_vid'

export default defineEventHandler(async (event) => {
  assertSafeMutation(event)
  const body = (await readBody(event).catch(() => ({}))) as Record<string, unknown> | null
  const path = typeof body?.path === 'string' ? body.path.slice(0, 200) : ''
  const referrer = typeof body?.referrer === 'string' ? body.referrer.slice(0, 300) : ''
  // Pages de l'équipe : jamais comptées dans l'audience.
  if (!path || path.startsWith('/admin')) return null

  let visitorId = getCookie(event, COOKIE) || ''
  if (!/^[A-Za-z0-9-]{8,64}$/.test(visitorId)) {
    visitorId = randomUUID()
    setCookie(event, COOKIE, visitorId, {
      httpOnly: true, sameSite: 'lax', secure: Boolean(useRuntimeConfig(event).cookieSecure),
      path: '/', maxAge: 60 * 60 * 24 * 365,
    })
  }

  const headers: Record<string, string> = {}
  // En-têtes géographiques uniquement sur Vercel (ailleurs, un visiteur pourrait les inventer).
  const onVercel = Boolean(process.env.VERCEL)
  const country = getRequestHeader(event, 'x-vercel-ip-country')
  const region = getRequestHeader(event, 'x-vercel-ip-country-region')
  const city = getRequestHeader(event, 'x-vercel-ip-city') // déjà encodée en URL par Vercel
  if (onVercel && country) headers['X-MelDrama-Country'] = country.slice(0, 2)
  if (onVercel && region) headers['X-MelDrama-Region'] = region.slice(0, 100)
  if (onVercel && city) headers['X-MelDrama-City'] = city.slice(0, 200)

  try {
    await callDjango(event, '/api/analytics/visit/', {
      method: 'POST', body: { path, referrer, platform: 'web', visitor_id: visitorId }, headers,
    })
  } catch {
    // La mesure d'audience ne doit jamais gêner la navigation.
  }
  setResponseStatus(event, 204)
  return null
})
