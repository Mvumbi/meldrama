/**
 * Appels du serveur Nuxt vers l'API Django.
 *
 * - Ajoute le jeton d'accès lu dans le cookie httpOnly.
 * - Renouvelle le jeton automatiquement (une seule fois à la fois) quand il expire.
 * - Transmet l'IP réelle du visiteur avec le secret partagé (limites anti-abus de Django).
 */
import type { H3Event } from 'h3'

export interface DjangoResult<T = unknown> {
  status: number
  data: T
  headers: Headers
}

interface CallOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string>
  auth?: boolean
  /** En-têtes supplémentaires (ex. origine géographique transmise avec le secret du proxy). */
  headers?: Record<string, string>
  /** Réponse binaire (PDF, CSV) au lieu de JSON. */
  raw?: boolean
}

// Un renouvellement en cours par refresh token : évite deux rotations simultanées.
const refreshing = new Map<string, Promise<{ access: string; refresh: string } | null>>()

async function rawCall<T>(event: H3Event, path: string, options: CallOptions, access: string): Promise<DjangoResult<T>> {
  const config = useRuntimeConfig(event)
  const headers: Record<string, string> = { Accept: options.raw ? '*/*' : 'application/json' }
  // FormData (envoi d'images) : le Content-Type multipart et sa limite sont ajoutés automatiquement.
  if (options.body !== undefined && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json'
  if (access) headers.Authorization = `Bearer ${access}`
  const ip = clientIp(event)
  if (config.proxySecret && ip) {
    headers['X-MelDrama-Client-IP'] = ip
    headers['X-MelDrama-Proxy-Key'] = String(config.proxySecret)
  }
  const ua = getRequestHeader(event, 'user-agent')
  if (ua) headers['User-Agent'] = `${ua.slice(0, 200)} MelDramaWeb/1.0`
  if (config.proxySecret) Object.assign(headers, options.headers || {})

  const url = new URL(`${config.apiBase}${path}`)
  for (const [key, value] of Object.entries(options.query || {})) url.searchParams.set(key, value)

  try {
    const response = await $fetch.raw<T>(url.toString(), {
      method: options.method || 'GET',
      headers,
      body: options.body as BodyInit | Record<string, unknown> | undefined,
      timeout: options.raw ? 60_000 : 20_000,
      responseType: options.raw ? 'arrayBuffer' : undefined,
      retry: options.method && options.method !== 'GET' ? 0 : 1,
      ignoreResponseError: true,
      redirect: 'manual',
    })
    return { status: response.status, data: response._data as T, headers: response.headers }
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'Service momentanément indisponible' })
  }
}

async function renew(event: H3Event, refresh: string) {
  let pending = refreshing.get(refresh)
  if (!pending) {
    pending = (async () => {
      const result = await rawCall<{ access?: string; refresh?: string }>(
        event, '/api/auth/token/refresh/', { method: 'POST', body: { refresh } }, '',
      )
      if (result.status === 200 && result.data?.access) {
        return { access: result.data.access, refresh: result.data.refresh || refresh }
      }
      return null
    })().finally(() => setTimeout(() => refreshing.delete(refresh), 30_000))
    refreshing.set(refresh, pending)
  }
  const tokens = await pending
  if (tokens) storeTokens(event, tokens.access, tokens.refresh)
  else clearTokens(event)
  return tokens
}

export async function callDjango<T = unknown>(event: H3Event, path: string, options: CallOptions = {}): Promise<DjangoResult<T>> {
  const useAuth = options.auth !== false
  const cookies = readTokens(event)
  let access: string = useAuth ? (event.context.mdAccess ?? cookies.access) : ''
  const refresh: string = useAuth ? (event.context.mdRefresh ?? cookies.refresh) : ''

  // Jeton absent ou presque expiré : renouvellement avant l'appel (évite un aller-retour 401).
  if (useAuth && refresh && (!access || tokenExpiry(access) - 30 < Date.now() / 1000)) {
    const tokens = await renew(event, refresh)
    access = tokens?.access || ''
  }

  let result = await rawCall<T>(event, path, options, access)
  if (result.status === 401 && useAuth && access && refresh) {
    const tokens = await renew(event, refresh)
    result = await rawCall<T>(event, path, options, tokens?.access || '')
  }
  return result
}

/** Renvoie la réponse Django au navigateur (statut, contenu, Retry-After). */
export function relay<T>(event: H3Event, result: DjangoResult<T>) {
  setResponseStatus(event, result.status)
  const retryAfter = result.headers.get('retry-after')
  if (retryAfter && /^\d{1,6}$/.test(retryAfter)) setResponseHeader(event, 'Retry-After', Number(retryAfter))
  return result.status === 204 || result.status === 205 ? null : result.data
}
