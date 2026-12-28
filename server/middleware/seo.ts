/**
 * Référencement : toute adresse autre que celle du site (IP du serveur, ancien domaine de test…)
 * ne doit pas être indexée par Google, sinon elle ferait doublon avec https://meldrama.com.
 */
export default defineEventHandler((event) => {
  const host = (getRequestHeader(event, 'host') || '').toLowerCase()
  if (!host || host.startsWith('localhost') || host.startsWith('127.0.0.1')) return
  let siteHost = ''
  try {
    siteHost = new URL(useRuntimeConfig(event).public.siteUrl).host.toLowerCase()
  } catch {
    return
  }
  if (siteHost && host !== siteHost) setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
})
