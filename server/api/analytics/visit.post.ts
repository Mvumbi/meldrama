/**
 * Mesure d'audience du site : une page vue → transmise à Django avec l'origine géographique
 * fournie par Cloudflare (pays, et région/ville si « Add visitor location headers » est activé)
 * et un identifiant de visiteur anonyme.
 *
 * - L'identifiant est un nombre aléatoire dans un cookie httpOnly (aucune donnée personnelle).
 *   Django n'en garde qu'une empreinte irréversible.
 * - La géolocalisation vient des en-têtes de Cloudflare, lus par ce serveur seulement ; Django ne les
 *   accepte qu'avec le secret partagé du proxy (impossible à falsifier depuis le navigateur). Ce n'est
 *   qu'une statistique : rien de sensible ne dépend de ces valeurs.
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
  // Pays du visiteur selon Cloudflare (code ISO à 2 lettres ; « XX » ou « T1 » = inconnu ou Tor).
  const country = (getRequestHeader(event, 'cf-ipcountry') || '').trim().toUpperCase()
  const region = getRequestHeader(event, 'cf-region') || ''
  const city = getRequestHeader(event, 'cf-ipcity') || ''
  if (/^[A-Z]{2}$/.test(country) && country !== 'XX' && country !== 'T1') headers['X-MelDrama-Country'] = country
  if (region) headers['X-MelDrama-Region'] = encodeURIComponent(region.slice(0, 100))
  if (city) headers['X-MelDrama-City'] = encodeURIComponent(city.slice(0, 100))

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
