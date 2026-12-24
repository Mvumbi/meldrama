// Formes des données renvoyées par l'API Django (mêmes champs que l'application mobile).

export interface Category { id: number; name: string; slug: string }

export interface SeriesSummary {
  id: number
  title: string
  slug: string
  cover_vertical: string | null
  cover_horizontal: string | null
  categories: Category[]
  episodes_count: number
  is_new: boolean
  view_count?: number
}

export interface Episode {
  id: number
  number: number
  title: string
  duration_seconds: number
  thumbnail: string | null
  is_free: boolean
  is_locked: boolean
  view_count?: number
}

export interface SeriesDetail extends SeriesSummary {
  synopsis: string
  episodes: Episode[]
  related: SeriesSummary[]
}

export interface Banner { id: number; title: string; subtitle: string; image: string | null; series_slug: string | null }

export interface HomeSection { key: string; title: string; category_slug: string | null; series: SeriesSummary[] }

export interface HomeData { banners: Banner[]; categories: Category[]; sections: HomeSection[] }

export interface Page<T> { count: number; next: string | null; previous: string | null; results: T[] }

export interface SubscriptionStatus { is_active: boolean; plan: string | null; end_at: string | null }

export interface User {
  id: number
  email: string
  full_name: string
  phone: string
  date_joined: string
  subscription: SubscriptionStatus
  /** Membre de l'équipe : accès au tableau de bord /admin */
  has_dashboard?: boolean
  /** Faux pour un compte créé avec Google (mot de passe à définir via « Mot de passe oublié ») */
  has_password?: boolean
  /** Comptes externes reliés, ex. ["google"] */
  auth_providers?: string[]
}

export interface Plan {
  code: string
  name: string
  /** Montant réellement débité, en francs CFA (même valeur en XAF et en XOF) */
  price: number
  currency: string
  duration_days: number
  /** Prix affiché, en dollars */
  price_usd?: number
  display_currency?: string
  local_prices?: { XAF: number; XOF: number; CDF?: number }
  /** Comparaison entre offres, calculée par le serveur */
  price_per_day_usd?: number
  price_per_month_usd?: number
  /** Économie réelle par rapport à l'offre la plus courte (0 si aucune) */
  savings_percent?: number
}

export interface Playback { episode_id: number; series_slug: string; number: number; duration_seconds: number; hls_url: string; view_token?: string }

export interface PaymentOperator { code: string; name: string; logo: string | null; color: string; prefixes: string[] }

export interface PaymentCountry {
  code: string
  name: string
  flag: string
  dial_code: string
  currency: string
  phone_digits: number
  mobile_money: boolean
  card: boolean
  operators: PaymentOperator[]
}

export interface PaymentResult {
  id: string
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired' | 'refunded'
  method: 'mobile_money' | 'card' | 'partner'
  amount: number
  currency: string
  amount_usd?: number | null
  plan: string
  redirect_url: string | null
  /** "ussd" : validation sur le téléphone (aucune page à ouvrir) ; "redirect" : page sécurisée du partenaire. */
  flow?: 'ussd' | 'redirect'
  /** Page de paiement du partenaire (Chariow) : Mobile Money ou carte, au choix du client. */
  partner?: string | null
  phone?: string | null
  operator?: string | null
  subscription: SubscriptionStatus | null
  /** Mobile Money : secondes restantes pour valider sur le téléphone (calculées par le serveur). */
  validation_seconds?: number | null
  /** Durée totale accordée pour valider (secondes). */
  validation_window?: number | null
  /** Une nouvelle demande Mobile Money peut être renvoyée pour ce paiement. */
  can_retry?: boolean
}
