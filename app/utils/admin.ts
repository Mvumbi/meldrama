/** Formatage et types du tableau de bord d'administration. */

export interface Point { date: string; value: number }
export interface Money { currency: string; amount: number; fees?: number; net?: number; count?: number }
/** Encaissements d'un canal : Mobile Money (Chariow : devise de la boutique) ou carte (MaishaPay : USD). */
export interface Channel { key: 'mobile_money' | 'card' | 'partner'; label: string; provider: string; count: number; currencies: Money[] }
/** Total depuis le début chez un prestataire (Chariow dans la devise de sa boutique, MaishaPay en dollars). */
export interface ProviderTotal { key: 'partner' | 'card'; label: string; currency: string; count: number; amount: number; fees: number; net: number }
/** Libellé court d'une devise pour l'affichage. */
export function currencyName(code: string) {
  return ({ XAF: 'F CFA · Afrique centrale (XAF)', XOF: 'F CFA · Afrique de l’Ouest (XOF)', CDF: 'Franc congolais (CDF)', USD: 'Dollar américain (USD)' } as Record<string, string>)[code] || code
}
export interface AdminMe {
  id: number
  email: string
  full_name: string
  is_superuser: boolean
  role: string
  permissions: string[]
}
export interface PeriodInfo { start: string; end: string; days: number; granularity: 'day' | 'month' }
export interface Paged<T> { count: number; next: string | null; previous: string | null; results: T[] }

const nf = new Intl.NumberFormat('fr-FR')

/** 12345 -> « 12 345 » (espace insécable classique, lisible partout). */
export function num(value: number | null | undefined) {
  return nf.format(Number(value) || 0).replace(/ /g, ' ')
}

export function money(amount: number | null | undefined, currency = 'XAF') {
  // Cartes bancaires : montants en dollars, avec centimes (0,82 USD).
  if (currency === 'USD') {
    return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount) || 0).replace(/\u202f/g, ' ')} USD`
  }
  const label = currency === 'XAF' || currency === 'XOF' ? 'FCFA' : currency
  return `${num(amount)} ${label}`
}

/** Montant court pour les axes : 1 250 000 -> « 1,3 M ». */
export function compact(value: number) {
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 })
    .format(value).replace(/ /g, ' ')
}

export function moneyList(items: Money[] | null | undefined) {
  if (!items?.length) return money(0)
  return items.map((m) => money(m.amount, m.currency)).join(' + ')
}

/** Évolution en % par rapport à la période précédente (null si pas de base). */
export function delta(current: number, previous: number): number | null {
  if (!previous) return current ? null : 0
  return Math.round(((current - previous) / previous) * 1000) / 10
}

let regionNames: Intl.DisplayNames | null = null
export function countryName(code: string | null | undefined) {
  if (!code) return 'Inconnu'
  try {
    regionNames ??= new Intl.DisplayNames(['fr'], { type: 'region' })
    return regionNames.of(code.toUpperCase()) || code
  } catch {
    return code
  }
}

/** Drapeau emoji à partir du code pays (CG -> 🇨🇬). */
export function flag(code: string | null | undefined) {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return '🌍'
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)))
}

export const DEVICE_LABELS: Record<string, string> = {
  mobile: 'Mobile', tablet: 'Tablette', desktop: 'Ordinateur', other: 'Autre',
}
export const DEVICE_ICONS: Record<string, string> = {
  mobile: 'phone', tablet: 'tablet', desktop: 'monitor', other: 'globe',
}
export const PLATFORM_LABELS: Record<string, string> = { web: 'Site web', app: 'Application' }

export function dateTime(value: string | null | undefined, withTime = true) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(d)
}

export function shortDate(value: string, granularity: 'day' | 'month' = 'day') {
  const d = new Date(`${value}T00:00:00`)
  return new Intl.DateTimeFormat('fr-FR', granularity === 'month'
    ? { month: 'short', year: '2-digit' }
    : { day: 'numeric', month: 'short' }).format(d)
}

export const STATUS_META: Record<string, { label: string; tone: 'good' | 'bad' | 'wait' | 'neutral' | 'info'; icon: string }> = {
  completed: { label: 'Réussi', tone: 'good', icon: 'check' },
  failed: { label: 'Échoué', tone: 'bad', icon: 'close' },
  cancelled: { label: 'Annulé', tone: 'neutral', icon: 'close' },
  expired: { label: 'Expiré', tone: 'neutral', icon: 'history' },
  pending: { label: 'En attente', tone: 'wait', icon: 'history' },
  processing: { label: 'En traitement', tone: 'wait', icon: 'refresh' },
  refunded: { label: 'Remboursé', tone: 'info', icon: 'arrow-left' },
}

export const PERIODS = [
  { days: 1, label: "Aujourd'hui" },
  { days: 7, label: '7 jours' },
  { days: 30, label: '30 jours' },
  { days: 90, label: '90 jours' },
  { days: 365, label: '12 mois' },
]

// ---------------------------------------------------------------- Publication d'une série + notification push
type AskFn = (o: import('~/composables/useConfirm').ConfirmOptions) => Promise<{ option: boolean } | null>

/** Demande confirmation avant de publier / masquer une série. Renvoie null si annulé, sinon { notify }. */
export async function confirmSeriesPublication(
  ask: AskFn,
  opts: { title: string; publishing: boolean; announcement?: string; pushEnabled?: boolean },
): Promise<{ notify: boolean } | null> {
  if (!opts.publishing) {
    const res = await ask({
      title: 'Masquer cette série ?',
      message: `« ${opts.title} » ne sera plus visible par le public (les abonnés ne pourront plus la regarder).`,
      confirmLabel: 'Masquer la série',
      danger: true,
    })
    return res ? { notify: false } : null
  }
  const canAnnounce = opts.pushEnabled !== false && !opts.announcement
  const res = await ask({
    title: 'Publier cette série ?',
    message: `« ${opts.title} » sera visible par tout le monde sur le site et l’application.`,
    confirmLabel: 'Publier',
    option: canAnnounce
      ? {
          label: 'Prévenir les abonnés aux notifications',
          hint: 'Une seule notification par série. Si aucun épisode n’est encore prêt, elle partira dès le premier épisode publié.',
          value: true,
        }
      : undefined,
  })
  return res ? { notify: canAnnounce && res.option } : null
}

/** Message affiché après la demande d'annonce (réponse « push » de l'API). */
export function pushResultMessage(state?: string | null): string {
  if (state === 'sending') return 'Notification envoyée aux abonnés.'
  if (state === 'pending') return 'La notification partira dès qu’un épisode sera prêt et publié.'
  return ''
}
