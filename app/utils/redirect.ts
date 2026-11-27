/** Redirection après connexion : uniquement vers une page du site (jamais un autre domaine). */
export function safeRedirect(value: unknown, fallback = '/') {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\') || value.length > 300) return fallback
  if (/[\r\n]/.test(value) || value.toLowerCase().startsWith('/api')) return fallback
  return value
}
