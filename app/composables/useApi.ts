/**
 * Appels à l'API via le serveur Nuxt (même origine, cookies httpOnly).
 * Côté serveur (rendu SSR), l'appel est anonyme : le contenu personnalisé
 * (cadenas, recommandations) est chargé ensuite dans le navigateur.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = '',
    public fields: Record<string, string> = {},
    public retryAfter = 0,
  ) {
    super(message)
  }
}

const STATUS_MESSAGES: Record<number, string> = {
  0: 'Connexion impossible. Vérifie ta connexion internet.',
  403: 'Accès refusé.',
  404: 'Contenu introuvable.',
  413: 'Données trop volumineuses.',
  429: 'Trop de tentatives. Patiente un peu avant de réessayer.',
  500: 'Une erreur est survenue. Réessaie dans un instant.',
  502: 'Le service de paiement ne répond pas. Réessaie dans un instant.',
  503: 'Service momentanément indisponible. Réessaie dans un instant.',
}

function toApiError(error: unknown): ApiError {
  const e = error as { status?: number; statusCode?: number; data?: Record<string, unknown>; response?: Response }
  const status = e?.status ?? e?.statusCode ?? 0
  const data = (e?.data && typeof e.data === 'object' ? e.data : {}) as Record<string, unknown>
  const fields: Record<string, string> = {}
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value) && typeof value[0] === 'string') fields[key] = value[0]
    else if (typeof value === 'string' && key !== 'detail' && key !== 'code') fields[key] = value
  }
  const detail = typeof data.detail === 'string' ? data.detail : ''
  const message = detail || fields.non_field_errors || Object.values(fields)[0] || STATUS_MESSAGES[status] || STATUS_MESSAGES[500]!
  const retryAfter = Number(e?.response?.headers?.get('retry-after') || data.retry_after || 0)
  return new ApiError(message, status, typeof data.code === 'string' ? data.code : '', fields, retryAfter)
}

export function useApi() {
  return async function api<T>(
    path: string,
    options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; query?: Record<string, string | number | undefined> } = {},
  ): Promise<T> {
    const query: Record<string, string> = {}
    for (const [key, value] of Object.entries(options.query || {})) {
      if (value !== undefined && value !== '') query[key] = String(value)
    }
    const method = options.method || 'GET'
    // Toute action (POST, PATCH, DELETE) part en JSON, même sans contenu : le relais du site refuse
    // les requêtes d'action qui ne sont pas en JSON (protection contre les envois depuis un autre site).
    const body = method === 'GET' ? undefined : (options.body ?? {})
    try {
      return await $fetch<T>(`/api/${path}`, {
        method,
        body: body as Record<string, unknown> | undefined,
        query,
        credentials: 'same-origin',
        retry: options.method && options.method !== 'GET' ? 0 : 1,
        timeout: 25_000,
      })
    } catch (error) {
      throw toApiError(error)
    }
  }
}
