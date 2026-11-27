/** Utilisateur connecté (ou null). Appelé au chargement du site et après un paiement. */
export default defineEventHandler(async (event) => {
  const { access, refresh } = readTokens(event)
  if (!access && !refresh) return { user: null }
  const result = await callDjango(event, '/api/auth/me/')
  if (result.status === 200) return { user: result.data }
  if (result.status === 401) clearTokens(event)
  return { user: null }
})
