/** Paiement en attente : gardé sur l'appareil pour vérifier au retour de la page sécurisée. */
const KEY = 'md_pending_payment'
const MAX_AGE = 24 * 60 * 60 * 1000

export interface PendingPayment { id: string; at: number; returnTo: string }

export function readPendingPayment(): PendingPayment | null {
  if (import.meta.server) return null
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!value || typeof value.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(value.id)) return null
    if (Date.now() - Number(value.at) > MAX_AGE) {
      localStorage.removeItem(KEY)
      return null
    }
    const returnTo = typeof value.returnTo === 'string' && value.returnTo.startsWith('/') && !value.returnTo.startsWith('//') ? value.returnTo : '/'
    return { id: value.id, at: Number(value.at), returnTo }
  } catch {
    return null
  }
}

export function savePendingPayment(id: string, returnTo: string) {
  localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now(), returnTo }))
}

export function clearPendingPayment() {
  localStorage.removeItem(KEY)
}
