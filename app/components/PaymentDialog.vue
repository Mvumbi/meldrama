<script setup lang="ts">
import type { PaymentCountry, PaymentResult, Plan } from '~/utils/types'

/**
 * Paiement : pays → montant dans la devise du pays → page sécurisée Monerails.
 * Sur la page Monerails, le client choisit son opérateur Mobile Money, saisit son numéro et valide.
 * Le montant est fixé par le serveur ; l'accès n'est ouvert qu'après confirmation par Monerails.
 */
const props = defineProps<{ open: boolean; plan: Plan | null; seriesSlug?: string }>()
const emit = defineEmits<{ close: [] }>()

type Step = 'loading' | 'error' | 'country' | 'confirm' | 'redirect'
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

watch(() => props.open, (open) => { if (open) start() })

async function start() {
  step.value = 'loading'
  error.value = ''
  busy.value = false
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

/** Montant débité dans la devise du pays choisi (calculé par le serveur pour chaque devise). */
const amount = computed(() => {
  const plan = props.plan
  const c = country.value
  if (!plan || !c) return null
  const value = plan.local_prices?.[c.currency as keyof NonNullable<Plan['local_prices']>]
  if (value) return { value, currency: c.currency }
  return c.currency === 'XAF' || c.currency === 'XOF' ? { value: plan.price, currency: c.currency } : null
})

function chooseCountry(c: PaymentCountry) {
  country.value = c
  error.value = ''
  localStorage.setItem(LAST_COUNTRY, c.code)
  lastCode.value = c.code
  step.value = 'confirm'
}

async function pay() {
  if (busy.value || !props.plan || !country.value) return
  error.value = ''
  busy.value = true
  try {
    const result = await api<PaymentResult>('payments/checkout', {
      method: 'POST',
      body: {
        plan: props.plan.code,
        method: 'mobile_money',
        client_reference: clientReference,
        country: country.value.code,
        series: props.seriesSlug || '',
      },
    })
    if (!result.redirect_url || !result.redirect_url.startsWith('https://')) {
      throw new ApiError('La page de paiement n’a pas pu être ouverte. Réessaie.')
    }
    const returnTo = props.seriesSlug ? `/serie/${props.seriesSlug}` : route.fullPath
    savePendingPayment(result.id, returnTo)
    step.value = 'redirect'
    // On quitte MelDrama pour la page de paiement sécurisée Monerails.
    window.location.assign(result.redirect_url)
  } catch (e) {
    error.value = (e as ApiError).message
    busy.value = false
  }
}
</script>

<template>
  <AppModal :open="open" :title="step === 'country' ? 'Dans quel pays es-tu ?' : 'Paiement'" :closable="step !== 'redirect'" @close="emit('close')">
    <p v-if="plan && step !== 'country'" class="muted plan-line">{{ plan.name }} · <b>{{ planPrice(plan) }}</b></p>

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
            <small>{{ c.dial_code }} · Mobile Money<template v-if="c.operators.length"> ({{ c.operators.map((o) => o.name).join(', ') }})</template></small>
          </span>
          <AppIcon name="chevron-right" :size="18" />
        </button>
        <p v-if="!filtered.length" class="muted center pad">Aucun pays trouvé.</p>
      </div>
      <p class="field-help">Ton pays n’est pas dans la liste ? Le paiement y sera bientôt disponible.</p>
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
      <p class="secure muted">
        <AppIcon name="lock" :size="16" />
        Tu choisiras ton opérateur et valideras le paiement sur ton téléphone, depuis la page sécurisée de notre partenaire Monerails.
        MelDrama ne voit jamais ton code secret.
      </p>
      <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>
      <button type="button" class="btn btn-primary btn-block" :disabled="busy" @click="pay">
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
.spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid var(--border); border-top-color: var(--primary); animation: spin .8s linear infinite; display: inline-block; }
.spinner.small { width: 18px; height: 18px; border-width: 2px; border-top-color: #fff; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
