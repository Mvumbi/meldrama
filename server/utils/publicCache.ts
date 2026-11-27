/**
 * Cache court du catalogue PUBLIC, uniquement pour les visiteurs non connectés.
 *
 * Pourquoi : chaque page affichée interroge l'API Django. Les données publiques (accueil,
 * catégories, séries) sont les mêmes pour tous les visiteurs anonymes : on les garde
 * quelques dizaines de secondes en mémoire pour répondre instantanément et soulager Django.
 *
 * Sécurité : jamais de cache pour un visiteur connecté (cadenas, abonnement, historique
 * sont personnels). Seules les réponses 200 sont gardées.
 */
import type { H3Event } from 'h3'
import type { DjangoResult } from './django'

const TTL_MS = 60_000
const MAX_ENTRIES = 300

// Routes publiques (anonymes) qui peuvent être gardées en cache.
const CACHEABLE = [
  /^catalog\/(home|categories|banners|series)\/$/,
  /^catalog\/series\/[-a-zA-Z0-9_]{1,170}\/$/,
  /^subscriptions\/plans\/$/,
  /^payments\/countries\/$/,
]

interface Entry { expires: number; result: DjangoResult }
const store = new Map<string, Entry>()
const pending = new Map<string, Promise<DjangoResult>>()

export function isAnonymous(event: H3Event): boolean {
  const { access, refresh } = readTokens(event)
  return !access && !refresh
}

export function isCacheable(method: string, path: string): boolean {
  return method === 'GET' && CACHEABLE.some((re) => re.test(path))
}

function cacheKey(path: string, query: Record<string, string>) {
  const q = Object.keys(query).sort().map((k) => `${k}=${query[k]}`).join('&')
  return q ? `${path}?${q}` : path
}

/** Renvoie la réponse en cache si elle est fraîche, sinon appelle Django (un seul appel à la fois par clé). */
export async function cachedCall(
  path: string,
  query: Record<string, string>,
  load: () => Promise<DjangoResult>,
): Promise<DjangoResult> {
  const key = cacheKey(path, query)
  const now = Date.now()
  const hit = store.get(key)
  if (hit && hit.expires > now) return hit.result

  let inFlight = pending.get(key)
  if (!inFlight) {
    inFlight = load()
      .then((result) => {
        if (result.status === 200) {
          if (store.size >= MAX_ENTRIES) {
            const oldest = store.keys().next().value
            if (oldest !== undefined) store.delete(oldest)
          }
          store.set(key, { expires: Date.now() + TTL_MS, result })
        }
        return result
      })
      .finally(() => pending.delete(key))
    pending.set(key, inFlight)
  }
  try {
    return await inFlight
  } catch (error) {
    // Django injoignable : on sert l'ancienne version plutôt qu'une erreur.
    if (hit) return hit.result
    throw error
  }
}
