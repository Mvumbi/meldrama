<script setup lang="ts">
import { siAmericanexpress, siMastercard, siVisa } from 'simple-icons'
import type { PaymentCountry, PaymentResult, Plan } from '~/utils/types'

/**
 * Paiement en deux moyens :
 * - Carte bancaire (tous les pays) : type de carte → montant en dollars → page sécurisée MaishaPay.
 * - Mobile Money : pays → montant débité → page sécurisée du partenaire (GeniusPay) : choix de l'opérateur,
 *   numéro et validation sur le téléphone.
 * Le montant est fixé par le serveur ; l'accès n'est ouvert qu'après confirmation par le prestataire.
 * MelDrama ne voit jamais le numéro de carte ni le code secret Mobile Money.
 */
const props = defineProps<{ open: boolean; plan: Plan | null; seriesSlug?: string }>()
const emit = defineEmits<{ close: [] }>()

type Step = 'loading' | 'error' | 'method' | 'card' | 'country' | 'confirm' | 'redirect'
interface CardBrand { code: string; name: string }
const api = useApi()
const route = useRoute()
const LAST_COUNTRY = 'md_pay_country'

const step = ref<Step>('loading')
const countries = ref<PaymentCountry[]>([])
const search = ref('')
const country = ref<PaymentCountry | null>(null)
const error = ref('')
const busy = ref(false)
let clientReference = randomReference()
const lastCode = ref('')
const cardEnabled = ref(false)
const cardBrands = ref<CardBrand[]>([])
// GeniusPay : type de carte et titulaire se saisissent sur sa page ; MaishaPay : demandés ici.
const cardDetails = ref(false)
const cardProvider = ref('')
const cardCurrency = ref('USD')
// Devise débitée en Mobile Money : fixe avec GeniusPay (XOF), sinon celle du pays choisi.
const mmCurrency = ref('')
const mmProvider = ref('')
// Cartes acceptées affichées quand le prestataire ne fournit pas sa liste (vrais logos, jamais d'imitation).
const DEFAULT_BRANDS: CardBrand[] = [{ code: 'VISA', name: 'Visa' }, { code: 'MASTERCARD', name: 'Mastercard' }]
const shownBrands = computed(() => (cardBrands.value.length ? cardBrands.value : DEFAULT_BRANDS))
const cardBrand = ref('')
// Nom du titulaire, tel qu'écrit sur la carte (prérempli avec le nom du compte, modifiable).
const holder = reactive({ first: '', last: '' })
const auth = useAuth()
const NAME_RE = /^[\p{L}][\p{L} '’.-]{0,59}$/u
const holderValid = computed(() => NAME_RE.test(holder.first.trim()) && NAME_RE.test(holder.last.trim()))
// Vrais logos des marques (Simple Icons, licence CC0), jamais d'imitation.
const BRAND_LOGOS: Record<string, { path: string; hex: string }> = {
  VISA: { path: siVisa.path, hex: `#${siVisa.hex}` },
  MASTERCARD: { path: siMastercard.path, hex: `#${siMastercard.hex}` },
  AMEX: { path: siAmericanexpress.path, hex: `#${siAmericanexpress.hex}` },
}

watch(() => props.open, (open) => { if (open) start() })

async function start() {
  step.value = 'loading'
  error.value = ''
  busy.value = false
  clientReference = randomReference()
  try {
    const data = await api<{
      countries: PaymentCountry[]; card?: boolean; card_providers?: CardBrand[]
      card_details_required?: boolean; card_provider?: string; card_currency?: string
      provider?: string; mobile_money_currency?: string | null
    }>('payments/countries')
    mmCurrency.value = (data.mobile_money_currency || '').toUpperCase()
    mmProvider.value = data.provider || ''
    countries.value = data.countries
    cardDetails.value = Boolean(data.card_details_required)
    cardProvider.value = data.card_provider || ''
    cardCurrency.value = (data.card_currency || 'USD').toUpperCase()
    cardEnabled.value = Boolean(data.card && (!cardDetails.value || data.card_providers?.length))
    cardBrands.value = data.card_providers || []
    cardBrand.value = ''
    if (!holder.first && !holder.last) {
      const parts = (auth.user.value?.full_name || '').trim().split(/\s+/).filter(Boolean)
      holder.first = parts[0] || ''
      holder.last = parts.slice(1).join(' ')
    }
    lastCode.value = localStorage.getItem(LAST_COUNTRY) || ''
    step.value = cardEnabled.value ? 'method' : 'country'
  } catch (e) {
    error.value = (e as ApiError).message
    step.value = 'error'
  }
}

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return countries.value.filter((c) => !q || c.name.toLowerCase().includes(q) || c.dial_code.includes(q) || c.code.toLowerCase() === q)
})
const lastCountry = computed(() => countries.value.find((c) => c.code === lastCode.value) || null)

/** Montant débité dans la devise du pays choisi (calculé par le serveur pour chaque devise). */
const amount = computed(() => {
  const plan = props.plan
  const c = country.value
  if (!plan || !c) return null
  const currency = mmCurrency.value || c.currency
  const value = plan.local_prices?.[currency as keyof NonNullable<Plan['local_prices']>]
  if (value) return { value, currency }
  return currency === 'XAF' || currency === 'XOF' ? { value: plan.price, currency } : null
})

function chooseCountry(c: PaymentCountry) {
  country.value = c
  error.value = ''
  localStorage.setItem(LAST_COUNTRY, c.code)
  lastCode.value = c.code
  step.value = 'confirm'
}

const usd = computed(() => props.plan?.price_usd || null)
// Montant réellement débité par carte : dollars (MaishaPay) ou F CFA (GeniusPay).
const cardAmount = computed(() => {
  if (!props.plan) return ''
  if (cardCurrency.value === 'USD') return usd.value ? formatUsd(usd.value) : ''
  const local = props.plan.local_prices?.[cardCurrency.value as 'XAF' | 'XOF']
  return local ? formatPrice(local, cardCurrency.value) : planPrice(props.plan)
})
const partnerName = computed(() => (cardProvider.value === 'maishapay' ? 'MaishaPay (CyberSource)' : 'GeniusPay'))

async function pay(kind: 'mobile_money' | 'card' = 'mobile_money') {
  if (busy.value || !props.plan) return
  if (kind === 'mobile_money' && !country.value) return
  if (kind === 'card' && cardDetails.value && !cardBrand.value) { error.value = 'Choisis le type de ta carte.'; return }
  if (kind === 'card' && cardDetails.value && !holderValid.value) { error.value = 'Saisis le prénom et le nom exactement comme sur ta carte.'; return }
  error.value = ''
  busy.value = true
  try {
    const body: Record<string, string> = {
      plan: props.plan.code,
      method: kind,
      client_reference: clientReference,
      series: props.seriesSlug || '',
    }
    if (kind === 'card' && cardDetails.value) {
      body.card_provider = cardBrand.value
      body.card_first_name = holder.first.trim().replace(/\s+/g, ' ')
      body.card_last_name = holder.last.trim().replace(/\s+/g, ' ')
    }
    if (kind === 'card') {
      if (lastCode.value) body.country = lastCode.value
    } else {
      body.country = country.value!.code
    }
    const result = await api<PaymentResult>('payments/checkout', { method: 'POST', body })
    if (!result.redirect_url || !result.redirect_url.startsWith('https://')) {
      throw new ApiError('La page de paiement n’a pas pu être ouverte. Réessaie.')
    }
    const returnTo = props.seriesSlug ? `/serie/${props.seriesSlug}` : route.fullPath
    savePendingPayment(result.id, returnTo)
    step.value = 'redirect'
    // On quitte MelDrama pour la page de paiement sécurisée du partenaire.
    window.location.assign(result.redirect_url)
  } catch (e) {
    error.value = (e as ApiError).message
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" :title="step === 'country' ? 'Dans quel pays es-tu ?' : step === 'method' ? 'Comment veux-tu payer ?' : step === 'card' ? 'Carte bancaire' : 'Paiement'" :closable="step !== 'redirect'" @close="emit('close')">
    <p v-if="plan && step !== 'country'" class="muted plan-line">{{ plan.name }} · <b>{{ planPrice(plan) }}</b></p>

    <div v-if="step === 'loading'" class="center pad"><span class="spinner" /></div>

    <div v-else-if="step === 'error'" class="stack">
      <p class="alert alert-error">{{ error }}</p>
      <button type="button" class="btn btn-ghost" @click="start">Réessayer</button>
    </div>

    <div v-else-if="step === 'method'" class="stack">
      <button type="button" class="method choice" @click="step = 'card'; error = ''">
        <span class="method-icon"><AppIcon name="card" /></span>
        <span class="grow">
          <b>Carte bancaire</b>
          <small>{{ shownBrands.map((b) => b.name).join(', ') }} · tous les pays</small>
          <span class="brands" aria-hidden="true">
            <svg v-for="b in shownBrands" :key="b.code" viewBox="0 0 24 24" :style="{ color: BRAND_LOGOS[b.code]?.hex }"><path :d="BRAND_LOGOS[b.code]?.path" /></svg>
          </span>
        </span>
        <b v-if="cardAmount" class="price">{{ cardAmount }}</b>
        <AppIcon name="chevron-right" :size="18" />
      </button>
      <button type="button" class="method choice" @click="step = 'country'; error = ''">
        <span class="method-icon"><AppIcon name="phone" /></span>
        <span class="grow">
          <b>Mobile Money</b>
          <small>Airtel, MTN, Orange, M-Pesa… dans ta monnaie locale</small>
        </span>
        <AppIcon name="chevron-right" :size="18" />
      </button>
    </div>

    <div v-else-if="step === 'card'" class="stack">
      <button type="button" class="link-back" @click="step = 'method'"><AppIcon name="arrow-left" :size="16" /> Moyens de paiement</button>
      <template v-if="cardDetails">
      <p class="label">Type de carte</p>
      <div class="brand-grid" role="radiogroup" aria-label="Type de carte">
        <button
          v-for="b in cardBrands" :key="b.code" type="button" role="radio" :aria-checked="cardBrand === b.code"
          class="brand-tile" :class="{ active: cardBrand === b.code }" @click="cardBrand = b.code; error = ''"
        >
          <svg viewBox="0 0 24 24" :style="{ color: BRAND_LOGOS[b.code]?.hex }" aria-hidden="true"><path :d="BRAND_LOGOS[b.code]?.path" /></svg>
          <span>{{ b.name }}</span>
        </button>
      </div>
      <p class="label">Titulaire de la carte</p>
      <div class="holder">
        <div class="field">
          <label for="card-first">Prénom</label>
          <input id="card-first" v-model="holder.first" class="input" autocomplete="cc-given-name" maxlength="60" placeholder="Comme sur la carte">
        </div>
        <div class="field">
          <label for="card-last">Nom</label>
          <input id="card-last" v-model="holder.last" class="input" autocomplete="cc-family-name" maxlength="60" placeholder="Comme sur la carte">
        </div>
      </div>
      </template>
      <div v-else class="accepted" aria-label="Cartes acceptées">
        <span v-for="b in shownBrands" :key="b.code" class="brand-chip">
          <svg viewBox="0 0 24 24" :style="{ color: BRAND_LOGOS[b.code]?.hex }" aria-hidden="true"><path :d="BRAND_LOGOS[b.code]?.path" /></svg>
          {{ b.name }}
        </span>
      </div>
      <div v-if="cardAmount" class="total">
        <span>Montant débité</span>
        <b>{{ cardAmount }}</b>
      </div>
      <p v-if="cardCurrency !== 'USD' && usd" class="muted small-note">Prix de l’offre : {{ formatUsd(usd) }}, débité en francs CFA.</p>
      <p class="secure muted">
        <AppIcon name="lock" :size="16" />
        Tu saisiras ta carte (numéro, date, code et nom du titulaire) sur la page sécurisée de notre partenaire {{ partnerName }}.
        MelDrama ne voit ni ne garde jamais ton numéro de carte. Ta banque peut ajouter des frais de change.
      </p>
      <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>
      <button type="button" class="btn btn-primary btn-block" :disabled="busy || (cardDetails && (!cardBrand || !holderValid))" @click="pay('card')">
        <span v-if="busy" class="spinner small" /> <AppIcon v-else name="lock" :size="18" />
        Payer {{ cardAmount }} par carte
      </button>
    </div>

    <div v-else-if="step === 'country'" class="stack">
      <button v-if="cardEnabled" type="button" class="link-back" @click="step = 'method'"><AppIcon name="arrow-left" :size="16" /> Moyens de paiement</button>
      <input v-model="search" class="input" type="search" placeholder="Rechercher un pays ou un indicatif" aria-label="Rechercher un pays">
      <div class="list">
        <template v-if="!search && lastCountry">
          <p class="label">Ton pays</p>
          <button type="button" class="country selected" @click="chooseCountry(lastCountry)">
            <span class="flag">{{ lastCountry.flag }}</span>
            <span class="grow"><b>{{ lastCountry.name }}</b><small>{{ lastCountry.dial_code }}</small></span>
            <AppIcon name="chevron-right" :size="18" />
          </button>
          <p class="label">Tous les pays</p>
        </template>
        <button v-for="c in filtered" :key="c.code" type="button" class="country" @click="chooseCountry(c)">
          <span class="flag">{{ c.flag }}</span>
          <span class="grow">
            <b>{{ c.name }}</b>
            <small>{{ c.dial_code }} · Mobile Money<template v-if="c.operators.length"> ({{ c.operators.map((o) => o.name).join(', ') }})</template></small>
          </span>
          <AppIcon name="chevron-right" :size="18" />
        </button>
        <p v-if="!filtered.length" class="muted center pad">Aucun pays trouvé.</p>
      </div>
      <p class="field-help">
        Ton pays n’est pas dans la liste ?
        <button v-if="cardEnabled" type="button" class="inline-link" @click="step = 'card'">Paie par carte bancaire</button>
        <template v-else>Le paiement y sera bientôt disponible.</template>
      </p>
    </div>

    <div v-else-if="step === 'confirm' && country" class="stack">
      <button type="button" class="link-back" @click="step = 'country'"><AppIcon name="arrow-left" :size="16" /> {{ country.flag }} {{ country.name }}</button>
      <div class="method static">
        <span class="method-icon"><AppIcon name="phone" /></span>
        <span class="grow">
          <b>Mobile Money</b>
          <small>{{ country.operators.length ? country.operators.map((o) => o.name).join(', ') : 'Opérateurs de ton pays' }}</small>
        </span>
      </div>
      <div v-if="amount" class="total">
        <span>Montant débité</span>
        <b>{{ formatPrice(amount.value, amount.currency) }}</b>
      </div>
      <p v-if="amount && amount.currency !== country.currency && !['XAF', 'XOF'].includes(country.currency)" class="muted small-note">
        Montant fixé en francs CFA ; ton opérateur peut le convertir dans ta monnaie ({{ country.currency }}).
      </p>
      <p class="secure muted">
        <AppIcon name="lock" :size="16" />
        Tu choisiras ton opérateur et valideras le paiement sur ton téléphone, depuis la page sécurisée de notre partenaire {{ mmProvider === 'monerails' ? 'Monerails' : 'GeniusPay' }}.
        MelDrama ne voit jamais ton code secret.
      </p>
      <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>
      <button type="button" class="btn btn-primary btn-block" :disabled="busy" @click="pay('mobile_money')">
        <span v-if="busy" class="spinner small" /> <AppIcon v-else name="lock" :size="18" />
        Payer {{ amount ? formatPrice(amount.value, amount.currency) : '' }}
      </button>
    </div>

    <div v-else-if="step === 'redirect'" class="center pad stack">
      <span class="spinner" />
      <p class="muted">Redirection vers la page de paiement sécurisée…</p>
    </div>
  </AppModal>
</template>

<style scoped>
.plan-line { margin-bottom: 12px; }
.pad { padding: 28px 0; text-align: center; }
.label { font-size: .75rem; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--faint); margin-top: 6px; }
.list { display: flex; flex-direction: column; gap: 4px; max-height: 52dvh; overflow: auto; margin-inline: -6px; padding-inline: 6px; }
.country, .method {
  display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 10px 10px; border-radius: 14px;
  border: 1px solid transparent; background: transparent; cursor: pointer; transition: background .15s;
}
.country:hover, .method:hover { background: var(--surface-2); }
.country.selected { background: rgba(224, 38, 43, .08); border-color: rgba(224, 38, 43, .3); }
.country small, .method small { display: block; color: var(--muted); font-size: .8rem; }
.flag { font-size: 1.6rem; width: 36px; text-align: center; display: grid; place-items: center; }
.method { border-color: var(--border); background: var(--bg-soft); padding: 14px; }
.method.static { cursor: default; border-color: var(--primary); }
.method-icon { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; background: rgba(224, 38, 43, .12); color: var(--primary); }
.link-back { display: inline-flex; align-items: center; gap: 6px; background: none; border: 0; color: var(--muted); font-weight: 600; cursor: pointer; padding: 0; align-self: flex-start; }
.operators { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; }
.operator {
  display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 12px 8px; border-radius: 14px; cursor: pointer;
  border: 1px solid var(--border); background: var(--bg-soft); font-size: .82rem; font-weight: 650; text-align: center;
}
.operator.active { border: 2px solid var(--primary); background: rgba(224, 38, 43, .08); }
.op-logo { width: 44px; height: 44px; border-radius: 12px; object-fit: contain; background: #fff; }
.op-fallback { display: grid; place-items: center; color: #fff; font-weight: 800; }
.phone-input { display: flex; align-items: center; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); overflow: hidden; }
.phone-input:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(224, 38, 43, .2); }
.phone-input.invalid { border-color: var(--primary); }
.dial { padding: 0 12px; font-weight: 700; color: var(--muted); white-space: nowrap; border-right: 1px solid var(--border); min-height: 48px; display: grid; place-items: center; }
.phone-input input { flex: 1; min-width: 0; min-height: 48px; border: 0; background: transparent; color: var(--text); font: inherit; padding: 0 12px; outline: none; }
.secure { display: flex; gap: 8px; font-size: .85rem; line-height: 1.45; }
.total { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 14px; border-radius: 14px; background: var(--surface-2); }
.total b { font-size: 1.35rem; font-weight: 850; }
.method.choice { width: 100%; text-align: left; cursor: pointer; }
.method.choice:hover { border-color: var(--primary); background: var(--bg-soft); }
.price { font-size: .95rem; white-space: nowrap; }
.brands { display: flex; gap: 8px; margin-top: 6px; }
.brands svg { width: 26px; height: 18px; fill: currentColor; }
.brand-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.brand-tile {
  display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 6px; border-radius: 12px; cursor: pointer;
  border: 1px solid var(--border); background: var(--bg-soft); font: inherit; font-size: .78rem; font-weight: 650; color: var(--text); text-align: center;
}
.brand-tile svg { width: 34px; height: 34px; fill: currentColor; }
.brand-tile.active { border: 2px solid var(--primary); background: rgba(224, 38, 43, .06); }
.accepted { display: flex; flex-wrap: wrap; gap: 8px; }
.brand-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg-soft); font-size: .82rem; font-weight: 650; }
.brand-chip svg { width: 22px; height: 22px; fill: currentColor; }
.small-note { font-size: .8rem; margin-top: -6px; }
.holder { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
@media (max-width: 380px) { .holder { grid-template-columns: 1fr; } }
.inline-link { background: none; border: 0; padding: 0; color: var(--primary); font: inherit; font-weight: 700; cursor: pointer; }
.spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--primary); animation: spin .8s linear infinite; display: inline-block; }
.spinner.small { width: 18px; height: 18px; border-width: 2px; border-top-color: #fff; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
