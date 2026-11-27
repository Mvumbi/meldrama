/**
 * Session du site : les jetons JWT de Django vivent uniquement dans des cookies httpOnly.
 * Le JavaScript de la page ne peut jamais les lire (protection contre le vol de session par XSS).
 */
import type { H3Event } from 'h3'

export const ACCESS_COOKIE = 'md_at'
export const REFRESH_COOKIE = 'md_rt'
const ACCESS_MAX_AGE = 30 * 60 // 30 min, comme Django
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60 // 30 jours, comme Django

function cookieOptions(event: H3Event, maxAge: number) {
  const config = useRuntimeConfig(event)
  return {
    httpOnly: true,
    secure: Boolean(config.cookieSecure),
    sameSite: 'lax' as const, // bloque l'envoi des cookies sur les requêtes POST d'autres sites
    path: '/',
    maxAge,
  }
}

export function readTokens(event: H3Event) {
  return {
    access: getCookie(event, ACCESS_COOKIE) || '',
    refresh: getCookie(event, REFRESH_COOKIE) || '',
  }
}

export function storeTokens(event: H3Event, access?: string, refresh?: string) {
  if (access) {
    setCookie(event, ACCESS_COOKIE, access, cookieOptions(event, ACCESS_MAX_AGE))
    event.context.mdAccess = access
  }
  if (refresh) {
    setCookie(event, REFRESH_COOKIE, refresh, cookieOptions(event, REFRESH_MAX_AGE))
    event.context.mdRefresh = refresh
  }
}

export function clearTokens(event: H3Event) {
  const options = cookieOptions(event, 0)
  deleteCookie(event, ACCESS_COOKIE, options)
  deleteCookie(event, REFRESH_COOKIE, options)
  event.context.mdAccess = ''
  event.context.mdRefresh = ''
}

/** Date d'expiration d'un JWT (en secondes), sans vérifier la signature (Django le fera). */
export function tokenExpiry(token: string): number {
  try {
    const payload = token.split('.')[1]
    if (!payload) return 0
    const json = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
    return typeof json.exp === 'number' ? json.exp : 0
  } catch {
    return 0
  }
}

/** Adresse IP du visiteur. X-Real-IP n'est lu que derrière un proxy déclaré (Nginx). */
export function clientIp(event: H3Event): string {
  const config = useRuntimeConfig(event)
  if (config.trustProxy) {
    const real = getRequestHeader(event, 'x-real-ip')
    if (real) return real.trim()
  }
  return getRequestIP(event) || ''
}
