import { relay } from '../../utils/django'

export default defineEventHandler(async (event) => {
  assertSafeMutation(event)
  const body = await readBody<{ email?: unknown; password?: unknown }>(event)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : ''
  const password = typeof body?.password === 'string' ? body.password.slice(0, 256) : ''
  if (!email || !password) {
    setResponseStatus(event, 400)
    return { detail: 'Email et mot de passe requis.' }
  }
  const result = await callDjango<{ access?: string; refresh?: string; user?: unknown }>(
    event, '/api/auth/login/', { method: 'POST', body: { email, password }, auth: false },
  )
  if (result.status === 200 && result.data?.access) {
    storeTokens(event, result.data.access, result.data.refresh)
    return { user: result.data.user }
  }
  return relay(event, result)
})
