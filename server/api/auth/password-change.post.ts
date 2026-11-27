import { relay } from '../../utils/django'

/** Changement de mot de passe : Django renvoie de nouveaux jetons (les autres appareils sont déconnectés). */
export default defineEventHandler(async (event) => {
  assertSafeMutation(event)
  const body = await readBody<{ old_password?: unknown; new_password?: unknown }>(event)
  const payload = {
    old_password: typeof body?.old_password === 'string' ? body.old_password.slice(0, 256) : '',
    new_password: typeof body?.new_password === 'string' ? body.new_password.slice(0, 256) : '',
  }
  const result = await callDjango<{ access?: string; refresh?: string; detail?: string }>(
    event, '/api/auth/password/change/', { method: 'POST', body: payload },
  )
  if (result.status === 200 && result.data?.access) {
    storeTokens(event, result.data.access, result.data.refresh)
    return { detail: result.data.detail || 'Mot de passe modifié.' }
  }
  return relay(event, result)
})
