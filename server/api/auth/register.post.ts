import { relay } from '../../utils/django'

export default defineEventHandler(async (event) => {
  assertSafeMutation(event)
  const body = await readBody<{ email?: unknown; password?: unknown; full_name?: unknown; website?: unknown }>(event)
  const payload = {
    email: typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '',
    password: typeof body?.password === 'string' ? body.password.slice(0, 256) : '',
    full_name: typeof body?.full_name === 'string' ? body.full_name.trim().slice(0, 150) : '',
    // Champ piège anti-robots : transmis tel quel, Django l'ignore s'il est vide.
    website: typeof body?.website === 'string' ? body.website.slice(0, 200) : '',
  }
  const result = await callDjango<{ access?: string; refresh?: string; user?: unknown }>(
    event, '/api/auth/register/', { method: 'POST', body: payload, auth: false },
  )
  if (result.status === 201 && result.data?.access) {
    storeTokens(event, result.data.access, result.data.refresh)
    setResponseStatus(event, 201)
    return { user: result.data.user }
  }
  return relay(event, result)
})
