<script setup lang="ts">
import type { PaymentResult } from '~/utils/types'

/**
 * Suivi d'un paiement au retour de la page sécurisée du partenaire (Chariow pour le Mobile Money,
 * MaishaPay pour la carte) : le serveur reste la seule source de vérité, il revérifie auprès du prestataire.
 */
type State = 'checking' | 'success' | 'failed' | 'timeout' | 'none'
type Gsap = typeof import('gsap').gsap

const api = useApi()
const route = useRoute()
const auth = useAuth()
const state = ref<State>('checking')
const message = ref('')
const returnTo = ref('/')

// Retour de la page sécurisée du partenaire (Chariow) : Mobile Money ou carte réglés là-bas.
const partner = computed(() => route.query.mode === 'partner')

let poll: ReturnType<typeof setInterval> | undefined
let tick: ReturnType<typeof setInterval> | undefined
let startedAt = Date.now()
const startedAtView = ref(Date.now())
const now = ref(Date.now())
let lateUntil = 0 // après l'échec affiché, on vérifie encore quelques secondes (validation de dernière seconde)

// ---------------------------------------------------------------- Animations GSAP
let gsap: Gsap | null = null
const reduced = import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const card = ref<HTMLElement | null>(null)

async function loadGsap() {
  if (gsap || reduced) return gsap
  try {
    gsap = (await import('gsap')).gsap
  } catch { gsap = null }
  return gsap
}

async function animateResult(kind: 'success' | 'failed') {
  const g = await loadGsap()
  await nextTick()
  const el = card.value
  if (!g || !el) return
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

function toFailed(text: string) {
  state.value = 'failed'
  message.value = text
  animateResult('failed')
}

async function check() {
  const pending = pendingInfo()
  if (!pending) { state.value = 'none'; return stop() }
  returnTo.value = pending.returnTo
  if (!auth.ready.value) await auth.refresh()
  if (!auth.isLoggedIn.value) { state.value = 'none'; return stop() }

  // Échec déjà affiché et délai de rattrapage terminé : on arrête de vérifier.
  if (state.value === 'failed' && Date.now() > lateUntil) return stop()
  if (Date.now() - startedAt > (partner.value ? 5 : 3) * 60 * 1000) { state.value = 'timeout'; return stop() }

  try {
    const payment = await api<PaymentResult>(`payments/${pending.id}`)
    if (payment.status === 'completed') {
      await auth.refresh()
      return toSuccess()
    }
    if (!['pending', 'processing'].includes(payment.status) && state.value === 'checking') {
      const text = payment.status === 'expired'
        ? 'Le délai de paiement est dépassé.'
        : payment.status === 'cancelled' ? 'Paiement annulé.' : 'Le paiement n’a pas abouti.'
      lateUntil = Date.now() + 15000
      toFailed(text)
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
  poll = setInterval(check, 4000)
  tick = setInterval(() => { now.value = Date.now() }, 1000)
}

/** Abandon : retour aux offres (une validation tardive chez le partenaire ouvrira quand même l'accès). */
function leave() {
  stop()
  clearPendingPayment()
  return navigateTo('/premium')
}

onMounted(startTracking)
onBeforeUnmount(stop)
useSeoMeta({ title: 'Paiement', robots: 'noindex' })
</script>

<template>
  <div class="page container narrow center">
    <div ref="card" class="box card" :class="state">
      <template v-if="state === 'checking'">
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
        <h1 class="st">Paiement non abouti</h1>
        <p class="st muted">{{ message }} Aucun montant n’a été débité pour cette demande.</p>
        <div class="st actions">
          <NuxtLink to="/premium" class="btn btn-primary">Réessayer</NuxtLink>
          <button type="button" class="btn btn-ghost" @click="leave">Annuler</button>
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
</style>
