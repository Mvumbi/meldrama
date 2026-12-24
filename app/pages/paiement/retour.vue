<script setup lang="ts">
import type { PaymentResult } from '~/utils/types'

/**
 * Suivi d'un paiement : le serveur reste la seule source de vérité.
 * - Mobile Money (push USSD) : 1 minute pour valider sur le téléphone, compte à rebours animé (GSAP).
 *   Passé ce délai : échec, avec « Renvoyer la demande » ou « Annuler ».
 * - Carte : retour de la page sécurisée du partenaire, vérification de l'état.
 */
type State = 'checking' | 'success' | 'failed' | 'timeout' | 'none'
type Gsap = typeof import('gsap').gsap

const api = useApi()
const route = useRoute()
const router = useRouter()
const auth = useAuth()
const state = ref<State>('checking')
const message = ref('')
const returnTo = ref('/')
const paymentId = ref('')
const canRetry = ref(false)
const acting = ref<'' | 'retry' | 'cancel'>('')
const actionError = ref('')

const ussd = computed(() => route.query.mode === 'ussd')
// Retour de la page sécurisée du partenaire (Chariow) : Mobile Money ou carte réglés là-bas.
const partner = computed(() => route.query.mode === 'partner')
const operatorName = computed(() => (typeof route.query.op === 'string' ? route.query.op.slice(0, 40) : ''))
const maskedPhone = ref(typeof route.query.tel === 'string' && /^[0-9•]{4,20}$/.test(route.query.tel) ? `+${route.query.tel}` : '')

let poll: ReturnType<typeof setInterval> | undefined
let tick: ReturnType<typeof setInterval> | undefined
let startedAt = Date.now()
const startedAtView = ref(Date.now())
let lateUntil = 0 // après l'échec affiché, on vérifie encore quelques secondes (validation de dernière seconde)

// ---------------------------------------------------------------- Compte à rebours (heure du serveur)
const windowSeconds = ref(60)
const deadline = ref<number | null>(null)
const now = ref(Date.now())
const remaining = computed(() => (deadline.value === null ? windowSeconds.value : Math.max(0, Math.ceil((deadline.value - now.value) / 1000))))
const countdown = computed(() => `${String(Math.floor(remaining.value / 60)).padStart(2, '0')}:${String(remaining.value % 60).padStart(2, '0')}`)
const low = computed(() => remaining.value > 0 && remaining.value <= 15)
const RING = 2 * Math.PI * 54

function syncDeadline(p: PaymentResult) {
  if (typeof p.validation_window === 'number' && p.validation_window > 0) windowSeconds.value = p.validation_window
  if (typeof p.validation_seconds !== 'number') return
  const target = Date.now() + p.validation_seconds * 1000
  const first = deadline.value === null
  if (first || Math.abs((deadline.value as number) - target) > 2500) {
    deadline.value = target
    animateRing()
  }
}

// ---------------------------------------------------------------- Animations GSAP
let gsap: Gsap | null = null
const reduced = import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const card = ref<HTMLElement | null>(null)
const ringBar = ref<SVGCircleElement | null>(null)
const digits = ref<HTMLElement | null>(null)
let loops: ReturnType<Gsap['to']>[] = []

async function loadGsap() {
  if (gsap || reduced) return gsap
  try {
    gsap = (await import('gsap')).gsap
  } catch { gsap = null }
  return gsap
}

function killLoops() {
  loops.forEach((a) => a.kill())
  loops = []
}

/** Entrée de l'écran d'attente : téléphone, ondes, points du code secret, textes en cascade. */
async function animateWaiting() {
  const g = await loadGsap()
  await nextTick()
  const el = card.value
  if (!g || !el) return
  killLoops()
  const tl = g.timeline({ defaults: { ease: 'power3.out' } })
  tl.from(el.querySelector('.phone'), { y: 30, rotate: -8, scale: 0.85, autoAlpha: 0, duration: 0.7, ease: 'back.out(1.6)' })
    .from(el.querySelectorAll('.st'), { y: 14, autoAlpha: 0, duration: 0.5, stagger: 0.07 }, '-=0.35')
    .from(el.querySelector('.timer'), { scale: 0.6, autoAlpha: 0, duration: 0.6, ease: 'back.out(1.8)' }, '-=0.4')
  loops.push(g.to(el.querySelectorAll('.wave'), {
    scale: 1.9, autoAlpha: 0, duration: 1.8, stagger: 0.6, repeat: -1, ease: 'power1.out', transformOrigin: '50% 50%',
  }))
  loops.push(g.fromTo(el.querySelectorAll('.pin i'), { scale: 0.4, autoAlpha: 0.25 }, {
    scale: 1, autoAlpha: 1, duration: 0.3, stagger: 0.22, repeat: -1, repeatDelay: 0.9, yoyo: false, ease: 'back.out(3)',
  }))
  loops.push(g.to(el.querySelector('.phone'), { y: -5, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' }))
  animateRing()
}

/** Anneau : se vide en continu jusqu'à l'échéance (une seule animation linéaire, fluide). */
function animateRing() {
  const bar = ringBar.value
  if (!bar) return
  const left = remaining.value
  const ratio = Math.min(1, left / Math.max(1, windowSeconds.value))
  if (!gsap) {
    bar.style.strokeDashoffset = String(RING * (1 - ratio))
    return
  }
  gsap.killTweensOf(bar)
  gsap.set(bar, { strokeDashoffset: RING * (1 - ratio) })
  gsap.to(bar, { strokeDashoffset: RING, duration: left, ease: 'none' })
}

/** Chaque seconde : petit rebond du chiffre ; dans les 15 dernières, pulsation rouge. */
watch(remaining, (value, old) => {
  if (!gsap && ringBar.value) {
    // Sans GSAP (animations réduites) : l'anneau suit simplement le temps restant.
    ringBar.value.style.strokeDashoffset = String(RING * (1 - value / Math.max(1, windowSeconds.value)))
  }
  if (!gsap || !digits.value || value === old || state.value !== 'checking') return
  gsap.fromTo(digits.value, { y: -6, autoAlpha: 0.4 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: 'power2.out' })
  if (value > 0 && value <= 15) gsap.fromTo(digits.value, { scale: 1.12 }, { scale: 1, duration: 0.4, ease: 'power2.out' })
})

async function animateResult(kind: 'success' | 'failed') {
  const g = await loadGsap()
  await nextTick()
  const el = card.value
  if (!g || !el) return
  killLoops()
  const tl = g.timeline({ defaults: { ease: 'power3.out' } })
  if (kind === 'success') {
    tl.from(el.querySelector('.medal'), { scale: 0, rotate: -120, duration: 0.9, ease: 'elastic.out(1, 0.55)' })
      .from(el.querySelectorAll('.burst i'), {
        x: 0, y: 0, scale: 0, autoAlpha: 1, duration: 0.9, stagger: 0.015, ease: 'expo.out',
      }, '-=0.75')
      .to(el.querySelectorAll('.burst i'), { autoAlpha: 0, duration: 0.5 }, '-=0.3')
      .from(el.querySelectorAll('.st'), { y: 16, autoAlpha: 0, duration: 0.5, stagger: 0.08 }, '-=0.9')
  } else {
    tl.from(el.querySelector('.medal'), { scale: 0.4, autoAlpha: 0, duration: 0.45, ease: 'back.out(2)' })
      .to(el.querySelector('.medal'), { keyframes: { x: [-10, 10, -7, 7, -3, 0] }, duration: 0.5, ease: 'none' })
      .from(el.querySelectorAll('.st'), { y: 12, autoAlpha: 0, duration: 0.4, stagger: 0.07 }, '-=0.3')
  }
}

// ---------------------------------------------------------------- Vérification de l'état
function pendingInfo() {
  const fromUrl = typeof route.query.tx === 'string' && /^[0-9a-f-]{36}$/i.test(route.query.tx) ? route.query.tx : ''
  return readPendingPayment() || (fromUrl ? { id: fromUrl, at: Date.now(), returnTo: '/' } : null)
}

function stop() {
  if (poll) clearInterval(poll)
  if (tick) clearInterval(tick)
  poll = tick = undefined
}

function toSuccess() {
  clearPendingPayment()
  stop()
  state.value = 'success'
  animateResult('success')
}

function toFailed(text: string, retry: boolean) {
  state.value = 'failed'
  message.value = text
  canRetry.value = retry
  animateResult('failed')
}

async function check() {
  const pending = pendingInfo()
  if (!pending) { state.value = 'none'; return stop() }
  returnTo.value = pending.returnTo
  paymentId.value = pending.id
  if (!auth.ready.value) await auth.refresh()
  if (!auth.isLoggedIn.value) { state.value = 'none'; return stop() }

  // Échec déjà affiché et délai de rattrapage terminé : on arrête de vérifier.
  if (state.value === 'failed' && Date.now() > lateUntil) return stop()
  if (!ussd.value && Date.now() - startedAt > (partner.value ? 5 : 3) * 60 * 1000) { state.value = 'timeout'; return stop() }

  try {
    const payment = await api<PaymentResult>(`payments/${pending.id}`)
    if (payment.phone) maskedPhone.value = `+${payment.phone}`
    syncDeadline(payment)
    if (payment.status === 'completed') {
      await auth.refresh()
      return toSuccess()
    }
    if (!['pending', 'processing'].includes(payment.status) && state.value === 'checking') {
      const text = payment.status === 'expired'
        ? (ussd.value ? 'La demande n’a pas été validée sur ton téléphone dans la minute.' : 'Le délai de paiement est dépassé.')
        : payment.status === 'cancelled'
          ? 'Paiement annulé.'
          : ussd.value ? 'La demande a été refusée ou annulée sur le téléphone (ou solde insuffisant).' : 'Le paiement n’a pas abouti.'
      lateUntil = Date.now() + 15000
      toFailed(text, Boolean(payment.can_retry))
    }
  } catch (e) {
    if ((e as ApiError).status === 404) { clearPendingPayment(); state.value = 'none'; stop() }
  }
}

function startTracking() {
  stop()
  startedAt = Date.now()
  startedAtView.value = startedAt
  check()
  // Mobile Money : vérification toutes les 2 s pour ouvrir l'accès dès la validation.
  poll = setInterval(check, ussd.value ? 2000 : 4000)
  tick = setInterval(() => {
    now.value = Date.now()
    // Fin de la minute : échec affiché tout de suite (une validation de dernière seconde reste rattrapée).
    if (ussd.value && state.value === 'checking' && deadline.value !== null && remaining.value === 0) {
      lateUntil = Date.now() + 15000
      toFailed('La demande n’a pas été validée sur ton téléphone dans la minute.', true)
    }
  }, 250)
}

// ---------------------------------------------------------------- Actions
async function retry() {
  if (acting.value || !paymentId.value) return
  acting.value = 'retry'
  actionError.value = ''
  try {
    const fresh = await api<PaymentResult>(`payments/${paymentId.value}/retry`, { method: 'POST' })
    savePendingPayment(fresh.id, returnTo.value)
    await router.replace({ query: { ...route.query, tx: fresh.id } })
    deadline.value = null
    windowSeconds.value = fresh.validation_window || 60
    syncDeadline(fresh)
    state.value = 'checking'
    canRetry.value = false
    animateWaiting()
    startTracking()
  } catch (e) {
    actionError.value = (e as ApiError).message || 'La demande n’a pas pu être renvoyée.'
  } finally {
    acting.value = ''
  }
}

async function cancel() {
  if (acting.value) return
  if (!paymentId.value || state.value !== 'checking') {
    clearPendingPayment()
    return navigateTo('/premium')
  }
  acting.value = 'cancel'
  try {
    const res = await api<PaymentResult>(`payments/${paymentId.value}/cancel`, { method: 'POST' })
    if (res.status === 'completed') {
      await auth.refresh()
      return toSuccess()
    }
    stop()
    clearPendingPayment()
    await navigateTo('/premium')
  } catch {
    await navigateTo('/premium')
  } finally {
    acting.value = ''
  }
}

onMounted(async () => {
  startTracking()
  if (ussd.value) animateWaiting()
})
onBeforeUnmount(() => {
  stop()
  killLoops()
})
useSeoMeta({ title: 'Paiement', robots: 'noindex' })
</script>

<template>
  <div class="page container narrow center">
    <div ref="card" class="box card" :class="state">
      <!-- Mobile Money : validation sur le téléphone -->
      <template v-if="state === 'checking' && ussd">
        <div class="phone-wrap">
          <span class="wave" /><span class="wave" /><span class="wave" />
          <div class="phone" aria-hidden="true">
            <div class="screen">
              <AppIcon name="lock" :size="16" />
              <small>Code secret</small>
              <div class="pin"><i /><i /><i /><i /></div>
            </div>
          </div>
        </div>
        <h1 class="st">Valide sur ton téléphone</h1>
        <p class="st muted">
          Demande {{ operatorName || 'Mobile Money' }} envoyée<template v-if="maskedPhone"> au <b>{{ maskedPhone }}</b></template>.
          Saisis ton code secret pour confirmer.
        </p>

        <div class="timer" :class="{ low }" role="timer" :aria-label="`Temps restant ${countdown}`">
          <svg viewBox="0 0 124 124" aria-hidden="true">
            <circle class="track" cx="62" cy="62" r="54" />
            <circle ref="ringBar" class="bar" cx="62" cy="62" r="54" :stroke-dasharray="RING" :stroke-dashoffset="0" />
          </svg>
          <div class="timer-text">
            <b ref="digits">{{ countdown }}</b>
            <small>pour valider</small>
          </div>
        </div>

        <p class="st hint">Rien ne s’affiche ? Vérifie le réseau de ton téléphone ou ouvre le menu Mobile Money pour voir la demande.</p>
        <button type="button" class="st btn btn-ghost btn-sm" :disabled="acting !== ''" @click="cancel">
          {{ acting === 'cancel' ? 'Annulation…' : 'Annuler' }}
        </button>
      </template>

      <!-- Carte : vérification -->
      <template v-else-if="state === 'checking'">
        <BrandLoader :size="80" />
        <h1>Vérification du paiement…</h1>
        <p class="muted">Garde cette page ouverte quelques secondes.</p>
        <template v-if="partner && now - startedAtView > 25000">
          <p class="hint">Tu as quitté la page de paiement sans la terminer ? Ton accès s’activera dès que le paiement sera validé.</p>
          <NuxtLink to="/premium" class="btn btn-ghost btn-sm">Revenir aux offres</NuxtLink>
        </template>
      </template>

      <template v-else-if="state === 'success'">
        <div class="medal-wrap">
          <div class="burst" aria-hidden="true">
            <i v-for="n in 14" :key="n" :style="{ '--a': `${n * (360 / 14)}deg` }" />
          </div>
          <div class="medal"><AppIcon name="crown" :size="36" /></div>
        </div>
        <h1 class="st">Bienvenue dans Premium !</h1>
        <p class="st muted">Toutes les séries sont débloquées jusqu’au {{ formatDate(auth.user.value?.subscription.end_at, true) }}.</p>
        <NuxtLink :to="returnTo" class="st btn btn-primary"><AppIcon name="play" :size="18" /> Regarder maintenant</NuxtLink>
      </template>

      <template v-else-if="state === 'failed'">
        <div class="medal bad"><AppIcon name="info" :size="34" /></div>
        <h1 class="st">{{ ussd ? 'Délai dépassé' : 'Paiement non abouti' }}</h1>
        <p class="st muted">{{ message }} Aucun montant n’a été débité pour cette demande.</p>
        <p v-if="actionError" class="st field-error">{{ actionError }}</p>
        <div class="st actions">
          <button v-if="ussd && canRetry" type="button" class="btn btn-primary" :disabled="acting !== ''" @click="retry">
            <AppIcon name="phone" :size="17" /> {{ acting === 'retry' ? 'Envoi…' : 'Renvoyer la demande' }}
          </button>
          <NuxtLink v-else to="/premium" class="btn btn-primary">Réessayer</NuxtLink>
          <button type="button" class="btn btn-ghost" :disabled="acting !== ''" @click="cancel">Annuler</button>
        </div>
      </template>

      <template v-else-if="state === 'timeout'">
        <div class="medal bad"><AppIcon name="info" :size="34" /></div>
        <h1>Toujours en attente</h1>
        <p class="muted">Si tu as été débité, ton accès sera activé automatiquement dans quelques minutes.</p>
        <NuxtLink to="/" class="btn btn-ghost">Retour à l’accueil</NuxtLink>
      </template>

      <template v-else>
        <h1>Aucun paiement en cours</h1>
        <NuxtLink to="/premium" class="btn btn-primary">Voir les offres</NuxtLink>
      </template>
    </div>
  </div>
</template>

<style scoped>
.narrow { max-width: 520px; }
.box { padding: 34px 24px 28px; display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; width: 100%; overflow: hidden; }
.box h1 { font-size: 1.45rem; font-weight: 700; margin: 0; }
.box p { margin: 0; line-height: 1.55; }
.hint { font-size: .82rem; color: var(--faint); max-width: 400px; }

/* Téléphone animé */
.phone-wrap { position: relative; width: 150px; height: 150px; display: grid; place-items: center; }
.wave { position: absolute; inset: 22px; border-radius: 50%; border: 2px solid rgba(224, 38, 43, .35); }
.phone {
  position: relative; width: 70px; height: 122px; border-radius: 16px; background: #15151d; padding: 7px;
  box-shadow: 0 14px 30px rgba(0, 0, 0, .28), inset 0 0 0 2px #2b2b36;
}
.screen {
  width: 100%; height: 100%; border-radius: 11px; background: linear-gradient(180deg, #e0262b, #ff7a1a);
  color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
}
.screen small { font-size: .55rem; font-weight: 700; letter-spacing: .02em; }
.pin { display: flex; gap: 5px; }
.pin i { width: 7px; height: 7px; border-radius: 50%; background: #fff; display: block; }

/* Compte à rebours */
.timer { position: relative; width: 132px; height: 132px; margin: 4px 0; }
.timer svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.timer circle { fill: none; stroke-width: 8; }
.timer .track { stroke: var(--border); }
.timer .bar { stroke: var(--primary); stroke-linecap: round; transition: stroke .3s; }
.timer.low .bar { stroke: #d97706; }
.timer-text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
.timer-text b { display: inline-block; font-size: 1.85rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.timer-text small { font-size: .74rem; color: var(--muted); }
.timer.low .timer-text b { color: #d97706; }

/* Résultats */
.medal-wrap { position: relative; width: 84px; height: 84px; }
.medal { width: 84px; height: 84px; border-radius: 50%; display: grid; place-items: center; background: var(--gold-gradient); color: #1b1200; box-shadow: 0 10px 36px rgba(245, 180, 0, .35); position: relative; z-index: 1; }
.medal.bad { width: 76px; height: 76px; background: rgba(224, 38, 43, .12); color: var(--primary); box-shadow: none; }
.burst { position: absolute; inset: 0; }
.burst i {
  position: absolute; left: 50%; top: 50%; width: 8px; height: 8px; margin: -4px; border-radius: 2px; opacity: 0;
  background: var(--gold-gradient); transform: rotate(var(--a)) translateY(-70px);
}
.burst i:nth-child(odd) { background: var(--primary); width: 6px; height: 10px; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-top: 4px; }
.field-error { color: var(--primary); font-size: .85rem; }
</style>
