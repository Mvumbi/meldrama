<script setup lang="ts">
import type { PaymentCountry, PaymentOperator, PaymentResult, Plan } from '~/utils/types'

/**
 * Paiement : pays (toujours demandé) → moyen → opérateur + numéro → page sécurisée GeniusPay.
 * Les données de carte ne sont jamais saisies sur MelDrama. Le montant est fixé par le serveur.
 * Les contrôles du numéro sont stricts ici, et le serveur applique exactement les mêmes.
 */
const props = defineProps<{ open: boolean; plan: Plan | null; seriesSlug?: string }>()
const emit = defineEmits<{ close: [] }>()

type Step = 'loading' | 'error' | 'country' | 'method' | 'mobile' | 'card' | 'redirect'
const api = useApi()
const route = useRoute()
const LAST_COUNTRY = 'md_pay_country'

const step = ref<Step>('loading')
const countries = ref<PaymentCountry[]>([])
const search = ref('')
const country = ref<PaymentCountry | null>(null)
const chosen = ref(false)
const operator = ref<PaymentOperator | null>(null)
const pickedByHand = ref(false)
const phone = ref('')
const phoneError = ref('')
const error = ref('')
const busy = ref(false)
let clientReference = randomReference()
const lastCode = ref('')

watch(() => props.open, (open) => { if (open) start() })

async function start() {
  step.value = 'loading'
  error.value = ''
  clientReference = randomReference()
  try {
    const data = await api<{ countries: PaymentCountry[] }>('payments/countries')
    countries.value = data.countries
    lastCode.value = localStorage.getItem(LAST_COUNTRY) || ''
    step.value = 'country'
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

function chooseCountry(c: PaymentCountry | null) {
  country.value = c
  chosen.value = true
  operator.value = null
  pickedByHand.value = false
  phone.value = ''
  phoneError.value = ''
  error.value = ''
  if (c) {
    localStorage.setItem(LAST_COUNTRY, c.code)
    lastCode.value = c.code
  }
  const mobile = Boolean(c?.mobile_money)
  const card = !c || c.card
  step.value = mobile && card ? 'method' : mobile ? 'mobile' : 'card'
}

function back() {
  error.value = ''
  phoneError.value = ''
  const both = country.value?.mobile_money && country.value?.card
  step.value = (step.value === 'mobile' || step.value === 'card') && both ? 'method' : 'country'
}

// ---- Numéro : même logique que le serveur
function nationalDigits(input: string, c: PaymentCountry) {
  let digits = input.replace(/\D/g, '')
  const dial = c.dial_code.replace('+', '')
  if (input.trim().startsWith('+') && digits.startsWith(dial)) digits = digits.slice(dial.length)
  if (input.trim().startsWith('00') && digits.startsWith(`00${dial}`)) digits = digits.slice(dial.length + 2)
  if (digits.length === c.phone_digits + 1 && digits.startsWith('0')) digits = digits.slice(1)
  return digits
}
function detect(input: string, c: PaymentCountry) {
  const national = nationalDigits(input, c)
  let best: PaymentOperator | null = null
  let len = 0
  for (const op of c.operators) {
    for (const p of op.prefixes) {
      if (national.startsWith(p) && p.length > len) { best = op; len = p.length }
    }
  }
  return best
}
watch(phone, (value) => {
  phoneError.value = ''
  const c = country.value
  if (!c || pickedByHand.value) return
  const found = detect(value, c)
  if (found) operator.value = found
})
function validatePhone(): string {
  const c = country.value!
  const op = operator.value!
  const national = nationalDigits(phone.value, c)
  const found = detect(phone.value, c)
  if (found && found.code !== op.code) return `Ce numéro est un numéro ${found.name}, pas ${op.name}.`
  if (op.prefixes.length) {
    if (national.length !== c.phone_digits) return `Un numéro ${op.name} a ${c.phone_digits} chiffres après ${c.dial_code}.`
    if (!op.prefixes.some((p) => national.startsWith(p))) return `Ce n’est pas un numéro ${op.name} ${c.name} : il doit commencer par ${op.prefixes.join(', ')}.`
  } else if (national.length < c.phone_digits - 1 || national.length > c.phone_digits + 1) {
    return `Numéro invalide : ${c.phone_digits} chiffres attendus après ${c.dial_code}.`
  }
  return ''
}
const example = computed(() => {
  const c = country.value
  if (!c) return ''
  const prefix = operator.value?.prefixes[0] || ''
  return prefix + '1234567890123'.slice(0, Math.max(0, c.phone_digits - prefix.length))
})

async function pay(method: 'mobile_money' | 'card') {
  if (busy.value || !props.plan) return
  error.value = ''
  let fullPhone = ''
  if (method === 'mobile_money') {
    if (!operator.value) { error.value = 'Choisis ton opérateur.'; return }
    const problem = validatePhone()
    if (problem) { phoneError.value = problem; return }
    fullPhone = `${country.value!.dial_code}${nationalDigits(phone.value, country.value!)}`
  }
  busy.value = true
  try {
    const result = await api<PaymentResult>('payments/checkout', {
      method: 'POST',
      body: {
        plan: props.plan.code,
        method,
        client_reference: clientReference,
        country: country.value?.code || '',
        operator: operator.value?.code || '',
        phone: fullPhone,
        series: props.seriesSlug || '',
      },
    })
    if (!result.redirect_url || !result.redirect_url.startsWith('https://')) {
      throw new ApiError('La page de paiement n’a pas pu être ouverte. Réessaie.')
    }
    const returnTo = props.seriesSlug ? `/serie/${props.seriesSlug}` : route.fullPath
    savePendingPayment(result.id, returnTo)
    step.value = 'redirect'
    // On quitte MelDrama pour la page de paiement sécurisée.
    window.location.assign(result.redirect_url)
  } catch (e) {
    error.value = (e as ApiError).message
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" :title="step === 'country' ? 'Dans quel pays es-tu ?' : 'Paiement'" :closable="step !== 'redirect'" @close="emit('close')">
    <p v-if="plan && step !== 'country'" class="muted plan-line">
      {{ plan.name }} · <b>{{ planPrice(plan) }}</b>
      <template v-if="plan.price_usd"> · débité <b>{{ formatPrice(plan.price, plan.currency) }}</b> (XAF · XOF)</template>
    </p>

    <div v-if="step === 'loading'" class="center pad"><span class="spinner" /></div>

    <div v-else-if="step === 'error'" class="stack">
      <p class="alert alert-error">{{ error }}</p>
      <button type="button" class="btn btn-ghost" @click="start">Réessayer</button>
    </div>

    <div v-else-if="step === 'country'" class="stack">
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
            <small>{{ c.dial_code }} · {{ [c.mobile_money ? 'Mobile Money' : '', c.card ? 'Carte' : ''].filter(Boolean).join(' · ') }}</small>
          </span>
          <AppIcon name="chevron-right" :size="18" />
        </button>
        <p v-if="!filtered.length" class="muted center pad">Aucun pays trouvé.</p>
        <button type="button" class="country" @click="chooseCountry(null)">
          <span class="flag"><AppIcon name="globe" :size="22" /></span>
          <span class="grow"><b>Mon pays n’est pas dans la liste</b><small>Paiement par carte bancaire</small></span>
          <AppIcon name="chevron-right" :size="18" />
        </button>
      </div>
    </div>

    <div v-else-if="step === 'method'" class="stack">
      <button type="button" class="link-back" @click="back"><AppIcon name="arrow-left" :size="16" /> {{ country?.flag }} {{ country?.name }}</button>
      <button type="button" class="method" @click="step = 'mobile'">
        <span class="method-icon"><AppIcon name="phone" /></span>
        <span class="grow"><b>Mobile Money</b><small>{{ country?.operators.map((o) => o.name).join(', ') }}</small></span>
        <AppIcon name="chevron-right" :size="18" />
      </button>
      <button type="button" class="method" @click="step = 'card'">
        <span class="method-icon"><AppIcon name="card" /></span>
        <span class="grow"><b>Carte bancaire</b><small>Visa, Mastercard, Apple Pay, Google Pay</small></span>
        <AppIcon name="chevron-right" :size="18" />
      </button>
    </div>

    <form v-else-if="step === 'mobile' && country" class="stack" novalidate @submit.prevent="pay('mobile_money')">
      <button type="button" class="link-back" @click="back"><AppIcon name="arrow-left" :size="16" /> Mobile Money · {{ country.name }}</button>
      <p class="label">Ton opérateur</p>
      <div class="operators">
        <button
          v-for="op in country.operators"
          :key="op.code"
          type="button"
          class="operator"
          :class="{ active: operator?.code === op.code }"
          :aria-pressed="operator?.code === op.code"
          @click="operator = op; pickedByHand = true; phoneError = ''; error = ''"
        >
          <img v-if="op.logo" :src="op.logo" alt="" class="op-logo" loading="lazy">
          <span v-else class="op-logo op-fallback" :style="{ background: op.color }">{{ op.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('') }}</span>
          <span>{{ op.name }}</span>
        </button>
      </div>
      <div class="field">
        <label for="pay-phone">Numéro Mobile Money</label>
        <div class="phone-input" :class="{ invalid: phoneError }">
          <span class="dial">{{ country.flag }} {{ country.dial_code }}</span>
          <input id="pay-phone" v-model="phone" inputmode="tel" autocomplete="tel-national" maxlength="20" :placeholder="example" aria-describedby="pay-phone-help">
        </div>
        <p v-if="phoneError" class="field-error" role="alert">{{ phoneError }}</p>
        <p v-else id="pay-phone-help" class="field-help">
          <template v-if="operator?.prefixes.length">Numéro {{ operator.name }} : commence par {{ operator.prefixes.join(', ') }}. </template>
          Tu valideras le paiement sur la page sécurisée.
        </p>
      </div>
      <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>
      <button class="btn btn-primary btn-block" :disabled="busy">
        <span v-if="busy" class="spinner small" /> <AppIcon v-else name="lock" :size="18" />
        Payer {{ plan ? formatPrice(plan.price, plan.currency) : '' }}<template v-if="plan?.price_usd"> ({{ formatUsd(plan.price_usd) }})</template>
      </button>
    </form>

    <div v-else-if="step === 'card'" class="stack">
      <button type="button" class="link-back" @click="back"><AppIcon name="arrow-left" :size="16" /> Carte bancaire</button>
      <p v-if="!country?.mobile_money" class="alert alert-info">
        {{ country ? `Le Mobile Money n’est pas disponible en ${country.name}` : 'Le Mobile Money n’est pas proposé pour ton pays' }} : tu peux payer par carte.
      </p>
      <div class="method static">
        <span class="method-icon"><AppIcon name="card" /></span>
        <span class="grow"><b>Visa, Mastercard</b><small>Apple Pay et Google Pay aussi acceptés</small></span>
      </div>
      <p class="secure muted"><AppIcon name="lock" :size="16" /> Tu saisiras ta carte sur la page sécurisée de nos partenaires (GeniusPay, Stripe). MelDrama ne voit ni ne conserve jamais tes données de carte.</p>
      <p v-if="plan" class="field-help">Montant débité en francs CFA : {{ formatPrice(plan.price, plan.currency) }}. Si ta carte est dans une autre devise, ta banque fait la conversion.</p>
      <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>
      <button type="button" class="btn btn-primary btn-block" :disabled="busy" @click="pay('card')">
        <span v-if="busy" class="spinner small" /> <AppIcon v-else name="lock" :size="18" />
        Payer {{ plan ? formatPrice(plan.price, plan.currency) : '' }}<template v-if="plan?.price_usd"> ({{ formatUsd(plan.price_usd) }})</template>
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
.spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--primary); animation: spin .8s linear infinite; display: inline-block; }
.spinner.small { width: 18px; height: 18px; border-width: 2px; border-top-color: #fff; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
