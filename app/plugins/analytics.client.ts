/**
 * Mesure d'audience : chaque page vue est signalée au serveur (pays, ville et appareil y sont
 * déterminés). Pages de l'équipe (/admin) et navigateurs automatisés : jamais comptés.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  let first = true
  let lastPath = ''

  function send(path: string) {
    if (path === lastPath || path.startsWith('/admin')) return
    if ((navigator as Navigator & { webdriver?: boolean }).webdriver) return
    lastPath = path
    const referrer = first ? document.referrer : ''
    first = false
    fetch('/api/analytics/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, referrer }),
      credentials: 'same-origin',
      keepalive: true,
    }).catch(() => { /* jamais bloquant */ })
  }

  nuxtApp.hook('app:mounted', () => {
    // Laisse la page s'afficher d'abord.
    setTimeout(() => send(router.currentRoute.value.path), 800)
  })
  router.afterEach((to, from) => {
    if (!first && to.path !== from.path) send(to.path)
  })
})
