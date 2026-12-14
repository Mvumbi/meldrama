/**
 * Protection CSRF : une requête qui modifie quelque chose doit venir du site lui-même.
 * (En plus des cookies SameSite=Lax et du Content-Type JSON obligatoire.)
 */
import type { H3Event } from 'h3'

function sameOrigin(event: H3Event, value: string): boolean {
  try {
    const origin = new URL(value).origin
    const config = useRuntimeConfig(event)
    const allowed = new Set([new URL(config.public.siteUrl).origin])
    const host = getRequestHeader(event, 'host')
    if (host) {
      allowed.add(`https://${host}`)
      if (!config.cookieSecure) allowed.add(`http://${host}`)
    }
    return allowed.has(origin)
  } catch {
    return false
  }
}

export function assertSafeMutation(event: H3Event) {
  const method = event.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD') return
  const origin = getRequestHeader(event, 'origin')
  const referer = getRequestHeader(event, 'referer')
  const ok = origin ? sameOrigin(event, origin) : referer ? sameOrigin(event, referer) : false
  if (!ok) throw createError({ statusCode: 403, statusMessage: 'Origine refusée' })
  const type = getRequestHeader(event, 'content-type') || ''
  if (!type.toLowerCase().startsWith('application/json')) {
    throw createError({ statusCode: 415, statusMessage: 'JSON attendu' })
  }
}

/** Formulaire avec fichiers (affiches) : même contrôle d'origine, mais multipart au lieu de JSON. */
export function assertSameOriginForm(event: H3Event) {
  const origin = getRequestHeader(event, 'origin')
  const referer = getRequestHeader(event, 'referer')
  const ok = origin ? sameOrigin(event, origin) : referer ? sameOrigin(event, referer) : false
  if (!ok) throw createError({ statusCode: 403, statusMessage: 'Origine refusée' })
  const type = getRequestHeader(event, 'content-type') || ''
  if (!type.toLowerCase().startsWith('multipart/form-data')) {
    throw createError({ statusCode: 415, statusMessage: 'Formulaire attendu' })
  }
}
