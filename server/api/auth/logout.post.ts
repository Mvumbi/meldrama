export default defineEventHandler(async (event) => {
  assertSafeMutation(event)
  const { refresh } = readTokens(event)
  if (refresh) {
    // Révocation côté Django (le jeton ne pourra plus jamais servir), sans bloquer la déconnexion.
    await callDjango(event, '/api/auth/logout/', { method: 'POST', body: { refresh } }).catch(() => null)
  }
  clearTokens(event)
  setResponseStatus(event, 204)
  return null
})
