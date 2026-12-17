import { relay } from '../../utils/django'

/**
 * Confirmation de l'adresse email après l'inscription (code à 6 chiffres).
 * En cas de succès, Django renvoie les jetons : ils restent ici, dans des cookies httpOnly.
 */
export default defineEventHandler(async (event) => {
  assertSafeMutation(event)
  const body = await readBody<{ email?: unknown; code?: unknown }>(event)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : ''
  const code = typeof body?.code === 'string' ? body.code.replace(/\D/g, '').slice(0, 6) : ''
  if (!email || code.length !== 6) {
    setResponseStatus(event, 400)
    return { detail: 'Saisis le code à 6 chiffres reçu par email.' }
  }
  const result = await callDjango<{ access?: string; refresh?: string; user?: unknown }>(
    event, '/api/auth/register/verify/', { method: 'POST', body: { email, code }, auth: false },
  )
  if (result.status === 200 && result.data?.access) {
    storeTokens(event, result.data.access, result.data.refresh)
    return { user: result.data.user }
  }
  return relay(event, result)
})
