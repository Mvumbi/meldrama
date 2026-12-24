<script setup lang="ts">
import { siAmericanexpress, siMastercard, siVisa } from 'simple-icons'
import type { PaymentCountry, PaymentOperator, PaymentResult, Plan } from '~/utils/types'

/**
 * Quand Chariow est actif (annoncé par le serveur) : choix Carte bancaire / Mobile Money.
 * - Mobile Money → message de redirection puis page sécurisée Chariow (opérateur et validation là-bas).
 *   Seul le numéro de téléphone est demandé, une seule fois, si le compte n'en a pas.
 * - Carte bancaire → page sécurisée MaishaPay (parcours carte ci-dessous).
 * Retour sur /paiement/retour, l'accès est ouvert après vérification par le serveur.
 *
 * Sinon, paiement en deux moyens :
 * - Carte bancaire (tous les pays) : type de carte → montant en dollars → page sécurisée MaishaPay.
 * - Mobile Money (Reeserva) : pays → opérateur et numéro → demande de paiement envoyée sur le téléphone,
 *   le client valide avec son code secret, puis la page de retour suit la confirmation.
 * Le montant est fixé par le serveur ; l'accès n'est ouvert qu'après confirmation par le prestataire.
 * MelDrama ne voit jamais le numéro de carte ni le code secret Mobile Money.
 */
const props = defineProps<{ open: boolean; plan: Plan | null; seriesSlug?: string }>()
const emit = defineEmits<{ close: [] }>()

type Step = 'loading' | 'error' | 'method' | 'card' | 'country' | 'confirm' | 'redirect' | 'partner' | 'partner-phone'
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
// MaishaPay : type de carte et titulaire demandés ici, la carte se saisit sur sa page sécurisée.
const cardDetails = ref(false)
const cardProvider = ref('')
const cardCurrency = ref('USD')
// Devise débitée en Mobile Money (celle du pays si le serveur n'en impose pas une autre).
const mmCurrency = ref('')
const mmProvider = ref('')
// "ussd" : opérateur et numéro saisis ici, validation sur le téléphone ; "redirect" : page du partenaire.
const mmFlow = ref<'ussd' | 'redirect'>('ussd')
// "partner" : un clic suffit, le client paie sur la page sécurisée Chariow.
const partnerFlow = ref(false)
const partnerTitle = ref('notre partenaire')
const operator = ref<PaymentOperator | null>(null)
const phone = ref('')
const phoneTouched = ref(false)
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
      provider?: string; mobile_money_currency?: string | null; mobile_money_flow?: 'ussd' | 'redirect'
      checkout_flow?: 'partner' | 'direct'; partner_name?: string | null
    }>('payments/countries')
    partnerFlow.value = data.checkout_flow === 'partner'
    partnerTitle.value = data.partner_name || 'notre partenaire'
    mmCurrency.value = (data.mobile_money_currency || '').toUpperCase()
    mmProvider.value = data.provider || ''
    mmFlow.value = data.mobile_money_flow === 'redirect' ? 'redirect' : 'ussd'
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
    if (partnerFlow.value && !cardEnabled.value) {
      payPartner()
      return
    }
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
  if (country.value?.code !== c.code) {
    phone.value = ''
    phoneTouched.value = false
    operator.value = c.operators.length === 1 ? c.operators[0]! : null
  }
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
const partnerName = computed(() => (cardProvider.value === 'maishapay' ? 'MaishaPay (CyberSource)' : 'notre partenaire'))

/** Numéro national (sans indicatif ni 0 initial en trop), ou '' s'il est incomplet. */
const nationalPhone = computed(() => {
  const c = country.value
  if (!c) return ''
  let digits = phone.value.replace(/\D/g, '')
  const dial = c.dial_code.replace('+', '')
  if (digits.startsWith(`00${dial}`)) digits = digits.slice(2)
  if (digits.startsWith(dial) && digits.length === dial.length + c.phone_digits) digits = digits.slice(dial.length)
  if (digits.length === c.phone_digits + 1 && digits.startsWith('0')) digits = digits.slice(1)
  return digits.length === c.phone_digits ? digits : ''
})
/** Opérateur reconnu d'après le début du numéro (préfixes fournis par le serveur). */
const detectedOperator = computed(() => {
  const n = nationalPhone.value
  if (!n || !country.value) return null
  return country.value.operators.find((o) => o.prefixes.some((p) => n.startsWith(p))) || null
})
watch(detectedOperator, (op) => { if (op && !operator.value) operator.value = op })
const phoneError = computed(() => {
  const c = country.value
  if (!c || !phoneTouched.value || !phone.value.trim()) return ''
  if (!nationalPhone.value) return `Saisis les ${c.phone_digits} chiffres de ton numéro.`
  const op = operator.value
  if (op && op.prefixes.length && !op.prefixes.some((p) => nationalPhone.value.startsWith(p))) {
    return `Ce numéro ne semble pas être un numéro ${op.name}.`
  }
  return ''
})
/**
 * Saisie du numéro : chiffres seulement, longueur limitée au format du pays choisi
 * (ex. 9 chiffres au Congo, plus un 0 en tête toléré). Un numéro collé avec l'indicatif
 * (+242…, 00242…) est ramené au numéro national.
 */
function onPhoneInput(event: Event) {
  const input = event.target as HTMLInputElement
  const c = country.value
  let digits = input.value.replace(/\D/g, '')
  if (c) {
    const dial = c.dial_code.replace('+', '')
    if (digits.startsWith(`00${dial}`)) digits = digits.slice(2 + dial.length)
    else if (digits.startsWith(dial) && digits.length > c.phone_digits + 1) digits = digits.slice(dial.length)
    const max = c.phone_digits + (digits.startsWith('0') ? 1 : 0)
    digits = digits.slice(0, max)
  } else {
    digits = digits.slice(0, 15)
  }
  phone.value = digits
  if (input.value !== digits) input.value = digits
  error.value = ''
}
const phoneMaxDigits = computed(() => (country.value ? country.value.phone_digits : 15))

const mmReady = computed(() => mmFlow.value === 'redirect' || Boolean(operator.value && nationalPhone.value && !phoneError.value))
const phonePlaceholder = computed(() => (country.value ? '0'.repeat(country.value.phone_digits).replace(/(\d{2})(?=\d)/g, '$1 ') : ''))
function initials(name: string) { return name.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() }

// ---------------------------------------------------------------- Page du partenaire (Chariow)
const phoneCountries = computed(() => [...countries.value].sort((a, b) => a.name.localeCompare(b.name, 'fr')))
function selectPhoneCountry(code: string) {
  const c = countries.value.find((x) => x.code === code) || null
  if (c?.code !== country.value?.code) { phone.value = ''; phoneTouched.value = false }
  country.value = c
  error.value = ''
}
const partnerPhoneError = computed(() => {
  const c = country.value
  if (!c || !phoneTouched.value || !phone.value.trim()) return ''
  return nationalPhone.value ? '' : `Saisis les ${c.phone_digits} chiffres de ton numéro.`
})

/** Laisse le message de redirection visible un instant avant de quitter MelDrama. */
function pause(ms: number) { return new Promise((resolve) => setTimeout(resolve, ms)) }

async function payPartner(withPhone = false) {
  if (busy.value || !props.plan) return
  if (withPhone) {
    phoneTouched.value = true
    if (!country.value) { error.value = 'Choisis ton pays.'; return }
    if (!nationalPhone.value) { error.value = partnerPhoneError.value || 'Saisis ton numéro de téléphone.'; return }
  }
  error.value = ''
  busy.value = true
  step.value = 'partner'
  const shown = Date.now()
  try {
    const body: Record<string, string> = {
      plan: props.plan.code,
      method: 'partner',
      client_reference: clientReference,
      series: props.seriesSlug || '',
    }
    if (withPhone && country.value) {
      body.country = country.value.code
      body.phone = nationalPhone.value
      localStorage.setItem(LAST_COUNTRY, country.value.code)
    }
    const result = await api<PaymentResult>('payments/checkout', { method: 'POST', body })
    const returnTo = props.seriesSlug ? `/serie/${props.seriesSlug}` : route.fullPath
    if (result.status === 'completed') {
      // Cas rare (total offert) : déjà confirmé par le serveur.
      savePendingPayment(result.id, returnTo)
      emit('close')
      await navigateTo({ path: '/paiement/retour', query: { tx: result.id, mode: 'partner' } })
      return
    }
    if (!result.redirect_url || !result.redirect_url.startsWith('https://')) {
      throw new ApiError('La page de paiement n’a pas pu être ouverte. Réessaie.')
    }
    savePendingPayment(result.id, returnTo)
    await pause(Math.max(0, 1200 - (Date.now() - shown)))
    window.location.assign(result.redirect_url)
  } catch (e) {
    const err = e as ApiError
    clientReference = randomReference()
    busy.value = false
    if (err.code === 'PHONE_REQUIRED' || err.code === 'BAD_PHONE' || err.fields?.country) {
      // Une seule fois : le numéro est ensuite gardé dans le profil.
      if (!country.value) country.value = countries.value.find((c) => c.code === lastCode.value) || countries.value.find((c) => c.code === 'CG') || null
      error.value = err.code === 'PHONE_REQUIRED' ? '' : err.message
      step.value = 'partner-phone'
      return
    }
    error.value = err.message
    step.value = 'error'
  }
}

async function pay(kind: 'mobile_money' | 'card' = 'mobile_money') {
  if (busy.value || !props.plan) return
  if (kind === 'mobile_money' && !country.value) return
  if (kind === 'mobile_money' && mmFlow.value === 'ussd') {
    phoneTouched.value = true
    if (!operator.value) { error.value = 'Choisis ton opérateur Mobile Money.'; return }
    if (!nationalPhone.value || phoneError.value) { error.value = phoneError.value || 'Saisis ton numéro Mobile Money.'; return }
  }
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
      if (mmFlow.value === 'ussd') {
        body.operator = operator.value!.code
        body.phone = country.value!.dial_code.replace('+', '') + nationalPhone.value
      }
    }
    const result = await api<PaymentResult>('payments/checkout', { method: 'POST', body })
    const returnTo = props.seriesSlug ? `/serie/${props.seriesSlug}` : route.fullPath
    if (result.flow === 'ussd') {
      // Demande envoyée sur le téléphone : la page de retour suit la validation en direct.
      savePendingPayment(result.id, returnTo)
      clientReference = randomReference()
      emit('close')
      await navigateTo({ path: '/paiement/retour', query: { mode: 'ussd', op: result.operator || undefined, tel: result.phone || undefined } })
      return
    }
    if (!result.redirect_url || !result.redirect_url.startsWith('https://')) {
      throw new ApiError('La page de paiement n’a pas pu être ouverte. Réessaie.')
    }
    savePendingPayment(result.id, returnTo)
    step.value = 'redirect'
    // On quitte MelDrama pour la page de paiement sécurisée du partenaire.
    window.location.assign(result.redirect_url)
  } catch (e) {
    error.value = (e as ApiError).message
    // Nouvelle tentative possible après un refus (numéro, solde…) : nouvelle clé anti-doublon.
    clientReference = randomReference()
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" :title="step === 'partner' ? 'Paiement sécurisé' : step === 'partner-phone' ? 'Ton numéro de téléphone' : step === 'country' ? 'Dans quel pays es-tu ?' : step === 'method' ? 'Comment veux-tu payer ?' : step === 'card' ? 'Carte bancaire' : 'Paiement'" :closable="step !== 'redirect' && step !== 'partner'" @close="emit('close')">
    <p v-if="plan && step !== 'country'" class="muted plan-line">{{ plan.name }} · <b>{{ planPrice(plan) }}</b></p>

    <div v-if="step === 'loading'" class="center pad"><BrandLoader :size="64" /></div>

    <div v-else-if="step === 'error'" class="stack">
      <p class="alert alert-error">{{ error }}</p>
      <button type="button" class="btn btn-ghost" @click="start">Réessayer</button>
    </div>

    <div v-else-if="step === 'partner'" class="partner center stack" role="status" aria-live="polite">
      <div class="partner-shield" aria-hidden="true">
        <span class="ring" /><span class="ring" />
        <AppIcon name="lock" :size="30" />
      </div>
      <h3 class="partner-title">Redirection en cours…</h3>
      <p class="muted">
        Tu vas être redirigé vers la page sécurisée de notre partenaire {{ partnerTitle }} pour régler ton abonnement.
      </p>
      <div class="partner-ways" aria-label="Moyens acceptés">
        <span class="brand-chip"><AppIcon name="phone" :size="15" /> Mobile Money</span>
        <template v-if="!cardEnabled">
          <span v-for="b in DEFAULT_BRANDS" :key="b.code" class="brand-chip">
            <svg viewBox="0 0 24 24" :style="{ color: BRAND_LOGOS[b.code]?.hex }" aria-hidden="true"><path :d="BRAND_LOGOS[b.code]?.path" /></svg>
            {{ b.name }}
          </span>
        </template>
      </div>
      <div class="partner-bar" aria-hidden="true"><i /></div>
      <p class="small-note faint">Une fois le paiement validé, tu reviendras automatiquement sur MelDrama et ton accès Premium sera activé.</p>
    </div>

    <div v-else-if="step === 'partner-phone'" class="stack">
      <button v-if="cardEnabled" type="button" class="link-back" @click="step = 'method'; error = ''"><AppIcon name="arrow-left" :size="16" /> Moyens de paiement</button>
      <p class="muted">Indique ton numéro de téléphone une seule fois : il sert à ton reçu et au paiement Mobile Money sur la page sécurisée.</p>
      <div class="field">
        <label for="partner-country">Pays</label>
        <select id="partner-country" class="input" :value="country?.code || ''" @change="selectPhoneCountry(($event.target as HTMLSelectElement).value)">
          <option value="" disabled>Choisis ton pays</option>
          <option v-for="c in phoneCountries" :key="c.code" :value="c.code">{{ c.flag }} {{ c.name }} ({{ c.dial_code }})</option>
        </select>
      </div>
      <div v-if="country" class="field">
        <label for="partner-phone">Numéro de téléphone</label>
        <div class="phone-input" :class="{ invalid: partnerPhoneError }">
          <span class="dial">{{ country.flag }} {{ country.dial_code }}</span>
          <input
            id="partner-phone" :value="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="20"
            :placeholder="phonePlaceholder" @blur="phoneTouched = true" @input="onPhoneInput" @keydown.enter="payPartner(true)"
          >
        </div>
        <p v-if="partnerPhoneError" class="field-error" role="alert">{{ partnerPhoneError }}</p>
      </div>
      <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>
      <button type="button" class="btn btn-primary btn-block" :disabled="busy || !country || !nationalPhone" @click="payPartner(true)">
        <span v-if="busy" class="spinner small" /> <AppIcon v-else name="lock" :size="18" />
        Continuer vers le paiement sécurisé
      </button>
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
      <button type="button" class="method choice" :disabled="busy" @click="partnerFlow ? payPartner() : (step = 'country', error = '')">
        <span class="method-icon"><AppIcon name="phone" /></span>
        <span class="grow">
          <b>Mobile Money</b>
          <small v-if="partnerFlow">Orange, Airtel, MTN, M-Pesa… sur la page sécurisée de {{ partnerTitle }}</small>
          <small v-else>Airtel, MTN, Orange, M-Pesa… dans ta monnaie locale</small>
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
            <small>{{ c.dial_code }}</small>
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
      <div v-if="mmFlow === 'redirect'" class="method static">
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
      <template v-if="mmFlow === 'ussd'">
        <p class="label">Ton opérateur</p>
        <div class="operators" role="radiogroup" aria-label="Opérateur Mobile Money">
          <button
            v-for="op in country.operators" :key="op.code" type="button" role="radio" :aria-checked="operator?.code === op.code"
            class="operator" :class="{ active: operator?.code === op.code }" @click="operator = op; error = ''"
          >
            <img v-if="op.logo" :src="op.logo" :alt="''" class="op-logo" loading="lazy">
            <span v-else class="op-logo op-fallback" :style="{ background: op.color }">{{ initials(op.name) }}</span>
            <span>{{ op.name }}</span>
          </button>
        </div>
        <div class="field">
          <label for="mm-phone">Numéro {{ operator ? operator.name : 'Mobile Money' }}</label>
          <div class="phone-input" :class="{ invalid: phoneError }">
            <span class="dial">{{ country.flag }} {{ country.dial_code }}</span>
            <input
              id="mm-phone" :value="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="20"
              :placeholder="phonePlaceholder" @blur="phoneTouched = true" @input="onPhoneInput"
            >
          </div>
          <p v-if="phoneError" class="field-error" role="alert">{{ phoneError }}</p>
          <p v-else class="field-help">Le numéro qui recevra la demande de paiement ({{ phoneMaxDigits }} chiffres, sans l’indicatif).</p>
        </div>
      </template>
      <p class="secure muted">
        <AppIcon name="lock" :size="16" />
        <template v-if="mmFlow === 'ussd'">
          Une demande de paiement va s’afficher sur ton téléphone : valide-la avec ton code secret Mobile Money.
          MelDrama ne voit jamais ton code secret.
        </template>
        <template v-else>
          Tu choisiras ton opérateur et valideras le paiement sur ton téléphone, depuis la page sécurisée de notre partenaire.
          MelDrama ne voit jamais ton code secret.
        </template>
      </p>
      <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>
      <button type="button" class="btn btn-primary btn-block" :disabled="busy || !mmReady" @click="pay('mobile_money')">
        <span v-if="busy" class="spinner small" /> <AppIcon v-else name="lock" :size="18" />
        Payer {{ amount ? formatPrice(amount.value, amount.currency) : '' }}
      </button>
    </div>

    <div v-else-if="step === 'redirect'" class="center pad stack">
      <BrandLoader :size="64" />
      <p class="muted">Redirection vers la page de paiement sécurisée…</p>
    </div>
  </AppModal>
</template>

<style scoped>
.plan-line { margin-bottom: 12px; }
/* Redirection vers la page du partenaire */
.partner { padding: 10px 0 4px; text-align: center; align-items: center; }
.partner-shield { position: relative; width: 84px; height: 84px; border-radius: 50%; display: grid; place-items: center; color: #fff; background: linear-gradient(135deg, #e0262b, #ff7a1a); box-shadow: 0 12px 28px rgba(224, 38, 43, .3); }
.partner-shield .ring { position: absolute; inset: 0; border-radius: 50%; border: 2px solid rgba(224, 38, 43, .45); animation: partner-ring 1.8s ease-out infinite; }
.partner-shield .ring + .ring { animation-delay: .9s; }
.partner-title { margin: 6px 0 0; font-size: 1.15rem; font-weight: 700; }
.partner p { max-width: 380px; margin: 0 auto; line-height: 1.5; }
.partner-ways { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.partner-bar { width: 100%; max-width: 260px; height: 4px; border-radius: 4px; background: var(--surface-2); overflow: hidden; }
.partner-bar i { display: block; height: 100%; width: 40%; border-radius: 4px; background: var(--primary); animation: partner-bar 1.2s var(--ease, ease) infinite; }
@keyframes partner-ring { from { transform: scale(1); opacity: .9; } to { transform: scale(1.7); opacity: 0; } }
@keyframes partner-bar { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
@media (prefers-reduced-motion: reduce) { .partner-shield .ring, .partner-bar i { animation: none; } }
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
.operators { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 10px; }
.operator {
  display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px 8px; border-radius: 16px; cursor: pointer;
  border: 1px solid var(--border); background: var(--bg-soft); color: var(--text); font: inherit; font-size: .86rem; font-weight: 650; text-align: center;
  transition: border-color .15s, background .15s;
}
.operator:hover { border-color: var(--primary); }
.operator.active { border: 2px solid var(--primary); background: rgba(224, 38, 43, .08); padding: 13px 7px; }
.op-logo { width: 64px; height: 64px; border-radius: 16px; object-fit: contain; background: #fff; padding: 4px; box-shadow: 0 1px 3px rgba(0, 0, 0, .12); }
.op-fallback { display: grid; place-items: center; color: #fff; font-weight: 800; font-size: 1.1rem; padding: 0; }
.phone-input { display: flex; align-items: center; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); overflow: hidden; }
.phone-input:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(224, 38, 43, .2); }
.phone-input.invalid { border-color: var(--primary); }
.dial { padding: 0 12px; font-weight: 700; color: var(--muted); white-space: nowrap; border-right: 1px solid var(--border); min-height: 48px; display: grid; place-items: center; }
.field-error { color: var(--primary); font-size: .8rem; margin-top: 6px; }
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
