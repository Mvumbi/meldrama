import { relay } from '../../utils/django'

/**
 * « Continuer avec Google » : le jeton d'identité reçu de Google est transmis à Django, qui le vérifie
 * (signature, destinataire, expiration, email confirmé). Les jetons MelDrama restent dans des cookies httpOnly.
 */
export default defineEventHandler(async (event) => {
  assertSafeMutation(event)
  const body = await readBody<{ credential?: unknown }>(event)
  const credential = typeof body?.credential === 'string' ? body.credential.trim() : ''
  if (!credential || credential.length > 4096 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(credential)) {
    setResponseStatus(event, 400)
    return { detail: 'La connexion avec Google n’a pas abouti. Réessaie.' }
  }
  const result = await callDjango<{ access?: string; refresh?: string; user?: unknown; created?: boolean }>(
    event, '/api/auth/google/', { method: 'POST', body: { credential }, auth: false },
  )
  if ((result.status === 200 || result.status === 201) && result.data?.access) {
    storeTokens(event, result.data.access, result.data.refresh)
    setResponseStatus(event, result.status)
    return { user: result.data.user, created: Boolean(result.data.created) }
  }
  return relay(event, result)
})
