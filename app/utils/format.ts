export function formatPrice(amount: number, currency = 'XAF') {
  if (currency === 'USD') return formatUsd(amount)
  const label = currency === 'XAF' || currency === 'XOF' ? 'FCFA' : currency === 'CDF' ? 'FC' : currency
  // Espace insécable classique : toutes les polices l'affichent (contrairement à l'espace fine).
  return `${new Intl.NumberFormat('fr-FR').format(amount).replace(/\u202f/g, '\u00a0')}\u00a0${label}`
}

/** Prix en dollars : « 2,46 $ » (deux décimales, format français). */
export function formatUsd(amount: number | null | undefined) {
  const n = Number(amount) || 0
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n).replace(/\u202f/g, '\u00a0')}\u00a0$`
}

/** Prix d'une offre : en dollars si l'API le fournit, sinon montant en francs CFA. */
export function planPrice(plan: { price: number; currency: string; price_usd?: number | null }) {
  return plan.price_usd ? formatUsd(plan.price_usd) : formatPrice(plan.price, plan.currency)
}

/** Durée lisible d'une offre : « 7 jours », « 1 mois », « 1 an ». */
export function planDuration(days: number) {
  if (days >= 360 && days <= 366) return '1 an'
  if (days >= 28 && days <= 31) return '1 mois'
  if (days % 365 === 0) return `${days / 365} ans`
  return `${days} jours`
}

export function formatDate(value: string | null | undefined, withTime = false) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date)
}

/** 1234 -> « 1,2 k » ; 2500000 -> « 2,5 M ». */
export function formatViews(count: number | undefined | null) {
  const n = Number(count) || 0
  if (n < 1000) return String(n)
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(n).replace(/\u202f/g, '\u00a0')
}

export function viewsLabel(count: number | undefined | null) {
  const n = Number(count) || 0
  return `${formatViews(n)} vue${n > 1 ? 's' : ''}`
}

export function formatClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

export function randomReference() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
