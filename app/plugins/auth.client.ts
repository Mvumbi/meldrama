/**
 * Au chargement : session (via cookies httpOnly), puis vérification d'un paiement laissé en
 * attente (retour de la page de paiement sécurisée, onglet fermé ou rechargé entre-temps).
 */
export default defineNuxtPlugin((nuxtApp) => {
  const auth = useAuth()
  const toast = useToast()
  const api = useApi()
  let timer: ReturnType<typeof setInterval> | undefined
  let tries = 0
  let checking = false

  async function checkPending() {
    const pending = readPendingPayment()
    if (!pending) return stop()
    if (!auth.isLoggedIn.value || checking) return
    if (++tries > 36) return stop() // ~3 minutes
    checking = true
    try {
      const payment = await api<import('~/utils/types').PaymentResult>(`payments/${pending.id}`)
      if (payment.status === 'completed') {
        clearPendingPayment()
        stop()
        await auth.refresh()
        toast.show('Paiement confirmé : bienvenue dans Premium !', 'success')
      } else if (payment.status !== 'pending' && payment.status !== 'processing') {
        clearPendingPayment()
        stop()
        toast.show('Ton paiement n’a pas abouti. Tu peux réessayer depuis Premium.', 'error')
      }
    } catch (error) {
      if ((error as ApiError).status === 404) {
        clearPendingPayment()
        stop()
      }
    } finally {
      checking = false
    }
  }

  function stop() {
    if (timer) clearInterval(timer)
    timer = undefined
  }

  function start() {
    if (!readPendingPayment() || useRoute().path.startsWith('/paiement')) return
    tries = 0
    stop()
    checkPending()
    timer = setInterval(checkPending, 5000)
  }

  // Après l'affichage initial : le rendu serveur et le premier rendu client restent identiques.
  nuxtApp.hook('app:mounted', () => { auth.refresh().then(start) })
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        auth.refresh()
        start()
      }
    })
  }
})
