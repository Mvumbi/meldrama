<script setup lang="ts">
import { siMastercard, siVisa } from 'simple-icons'
import type { Plan } from '~/utils/types'

const api = useApi()
const auth = useAuth()
const route = useRoute()
const seriesSlug = computed(() => (typeof route.query.serie === 'string' && /^[-a-z0-9_]{1,170}$/i.test(route.query.serie) ? route.query.serie : undefined))

const { data: plans, status } = await useAsyncData('plans', () => api<Plan[] | { results: Plan[] }>('subscriptions/plans'), {
  transform: (d) => (Array.isArray(d) ? d : d.results),
  default: () => [] as Plan[],
})

const selected = ref<Plan | null>(null)
const open = ref(false)

function perDay(plan: Plan) {
  return (plan.price_usd ?? plan.price) / Math.max(1, plan.duration_days)
}
/** Offre mise en avant : la moins chère par jour (en pratique le Mensuel ou l'Annuel). */
const recommended = computed(() => (plans.value.length > 1 ? [...plans.value].sort((a, b) => perDay(a) - perDay(b))[0]?.code : undefined))

function periodWord(days: number) {
  if (days >= 360) return 'an'
  if (days >= 28) return 'mois'
  return 'semaine'
}
function planText(plan: Plan) {
  if (plan.duration_days >= 360) return 'Une année complète, le meilleur prix sur la durée.'
  if (plan.duration_days >= 28) return 'Un mois entier pour suivre toutes tes séries.'
  return 'Idéal pour découvrir, sans engagement.'
}

const included = [
  'Tous les épisodes débloqués',
  'Nouveautés incluses',
  'Site et application mobile',
  'Aucun prélèvement automatique',
]

const faq = [
  { q: 'L’abonnement se renouvelle-t-il tout seul ?', a: 'Non. Tu paies une fois pour la durée choisie. À la fin, l’accès s’arrête simplement : rien n’est prélevé sans ton accord.' },
  { q: 'Comment payer ?', a: 'Par Mobile Money (MTN, Airtel, Orange, M-Pesa, Wave…, dans la monnaie de ton pays) ou par carte Visa et Mastercard, sur la page sécurisée de nos partenaires.' },
  { q: 'Et si je prolonge avant la fin ?', a: 'Les nouveaux jours s’ajoutent à la suite de ton accès en cours : tu ne perds aucun jour.' },
  { q: 'Quand mon accès est-il ouvert ?', a: 'Dès que le paiement est confirmé, en général quelques secondes après la validation sur ton téléphone.' },
]
const openFaq = ref<number | null>(null)

function choose(plan: Plan) {
  if (!auth.isLoggedIn.value) {
    return navigateTo(`/connexion?redirect=${encodeURIComponent(route.fullPath)}`)
  }
  selected.value = plan
  open.value = true
}

useSeoMeta({ title: 'Premium', description: 'Débloque toutes les séries MelDrama avec un abonnement à la semaine, au mois ou à l’année, sans engagement ni renouvellement automatique.' })
</script>

<template>
  <div class="page container premium">
    <header class="head">
      <span class="tag"><AppIcon name="crown" :size="14" /> MelDrama Premium</span>
      <h1>Choisis ton offre</h1>
      <p class="muted lead">Toutes les séries, tous les épisodes. Sans engagement, sans renouvellement automatique.</p>
      <ClientOnly>
        <p v-if="auth.isSubscribed.value" class="active">
          <AppIcon name="check" :size="16" />
          <span>Premium actif jusqu’au <b>{{ formatDate(auth.user.value?.subscription.end_at, true) }}</b>. Une prolongation s’ajoute à la suite.</span>
        </p>
      </ClientOnly>
    </header>

    <section aria-label="Offres">
      <div v-if="status === 'pending'" class="plans"><div v-for="i in 3" :key="i" class="skeleton plan-skel" /></div>
      <div v-else class="plans">
        <article v-for="plan in plans" :key="plan.code" class="plan" :class="{ reco: plan.code === recommended }">
          <div class="plan-top">
            <h2>{{ plan.name }}</h2>
            <span v-if="plan.code === recommended" class="pill reco-pill">Recommandé</span>
            <span v-else-if="plan.savings_percent" class="pill save-pill">−{{ plan.savings_percent }} %</span>
          </div>
          <p class="plan-text muted">{{ planText(plan) }}</p>

          <div class="price">
            <span class="amount">{{ planPrice(plan) }}</span>
            <span class="per muted">/ {{ periodWord(plan.duration_days) }}</span>
          </div>
          <p v-if="plan.price_usd" class="local muted">
            soit {{ formatPrice(plan.price, plan.currency) }}<template v-if="plan.local_prices?.CDF"> · {{ formatPrice(plan.local_prices.CDF, 'CDF') }}</template>
          </p>
          <p v-if="plan.code === recommended && plan.savings_percent" class="saving">Tu économises {{ plan.savings_percent }} %</p>

          <ul class="included">
            <li v-for="item in included" :key="item"><AppIcon name="check" :size="16" /> {{ item }}</li>
          </ul>

          <button type="button" class="btn btn-block cta" :class="plan.code === recommended ? 'btn-primary' : 'btn-ghost'" @click="choose(plan)">
            {{ auth.isSubscribed.value ? 'Prolonger' : 'Choisir' }}
          </button>
        </article>
      </div>

      <div class="pay">
        <span class="muted"><AppIcon name="lock" :size="14" /> Paiement sécurisé</span>
        <span class="chip"><AppIcon name="phone" :size="14" /> Mobile Money</span>
        <span class="chip"><svg viewBox="0 0 24 24" aria-hidden="true" :style="{ color: `#${siVisa.hex}` }"><path :d="siVisa.path" /></svg> Visa</span>
        <span class="chip"><svg viewBox="0 0 24 24" aria-hidden="true" :style="{ color: `#${siMastercard.hex}` }"><path :d="siMastercard.path" /></svg> Mastercard</span>
      </div>
    </section>

    <section class="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Questions fréquentes</h2>
      <div class="faq-list">
        <div v-for="(item, i) in faq" :key="item.q" class="faq-item">
          <button type="button" class="faq-q" :aria-expanded="openFaq === i" @click="openFaq = openFaq === i ? null : i">
            <span>{{ item.q }}</span>
            <AppIcon name="chevron-down" :size="18" class="faq-icon" :class="{ turned: openFaq === i }" />
          </button>
          <div class="faq-a" :class="{ shown: openFaq === i }">
            <p class="muted">{{ item.a }}</p>
          </div>
        </div>
      </div>
      <p class="fine faint">
        Prix en dollars. Par carte, tu paies en dollars (ta banque peut ajouter des frais de change) ;
        par Mobile Money, le montant affiché est débité dans la monnaie de ton pays.
        <NuxtLink to="/conditions">Conditions d’utilisation</NuxtLink>
      </p>
    </section>

    <PaymentDialog :open="open" :plan="selected" :series-slug="seriesSlug" @close="open = false" />
  </div>
</template>

<style scoped>
.premium { max-width: 1040px; }

/* En-tête */
.head { text-align: center; max-width: 620px; margin: 8px auto 32px; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.tag { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; background: rgba(224, 38, 43, .1); color: var(--primary); font-size: .8rem; font-weight: 700; }
.head h1 { font-weight: 700; }
.lead { margin: 0; font-size: 1rem; line-height: 1.55; }
.active { display: flex; align-items: flex-start; gap: 8px; margin: 6px 0 0; padding: 10px 14px; border-radius: 12px; background: rgba(46, 157, 79, .1); color: var(--text); font-size: .9rem; text-align: left; }
.active :deep(svg) { color: #2e9d4f; flex-shrink: 0; margin-top: 2px; }

/* Offres */
.plans { display: grid; gap: 16px; grid-template-columns: 1fr; }
.plan {
  display: flex; flex-direction: column; padding: 24px; border-radius: var(--radius-lg);
  background: var(--surface); border: 1px solid var(--border);
  transition: border-color .2s, box-shadow .2s;
}
.plan:hover { border-color: rgba(224, 38, 43, .4); }
.plan.reco { border: 2px solid var(--primary); padding: 23px; box-shadow: 0 12px 32px rgba(224, 38, 43, .14); }
.plan-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.plan-top h2 { font-size: 1.15rem; font-weight: 700; }
.pill { padding: 3px 10px; border-radius: 999px; font-size: .75rem; font-weight: 700; white-space: nowrap; }
.reco-pill { background: var(--primary); color: #fff; }
.save-pill { background: rgba(46, 157, 79, .12); color: #2e9d4f; }
.plan-text { margin: 6px 0 18px; font-size: .9rem; line-height: 1.5; min-height: 2.7em; }
.price { display: flex; align-items: baseline; gap: 6px; }
.amount { font-size: 2.25rem; font-weight: 700; letter-spacing: -.02em; line-height: 1; }
.per { font-size: .95rem; font-weight: 500; }
.local { margin: 8px 0 0; font-size: .85rem; }
.saving { margin: 6px 0 0; font-size: .85rem; font-weight: 600; color: #2e9d4f; }
.included { list-style: none; margin: 20px 0 22px; padding: 18px 0 0; border-top: 1px solid var(--border); display: grid; gap: 10px; font-size: .92rem; }
.included li { display: flex; align-items: center; gap: 10px; }
.included :deep(svg) { color: var(--primary); flex-shrink: 0; }
.cta { margin-top: auto; }
.plan-skel { height: 400px; border-radius: var(--radius-lg); }

.pay { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 10px; margin-top: 24px; font-size: .85rem; }
.pay > span:first-child { display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; }
.chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); font-weight: 600; }
.chip svg { width: 16px; height: 16px; fill: currentColor; }

/* Questions */
.faq { margin: 56px auto 0; max-width: 720px; }
.faq h2 { text-align: center; margin-bottom: 18px; font-weight: 700; }
.faq-list { border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); overflow: hidden; }
.faq-item + .faq-item { border-top: 1px solid var(--border); }
.faq-q { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 16px 20px; background: none; border: 0; color: var(--text); font: inherit; font-weight: 600; font-size: .95rem; text-align: left; cursor: pointer; }
.faq-icon { flex-shrink: 0; color: var(--muted); transition: transform .25s var(--ease); }
.faq-icon.turned { transform: rotate(180deg); }
/* Ouverture douce, sans saut de mise en page */
.faq-a { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .28s var(--ease); }
.faq-a.shown { grid-template-rows: 1fr; }
.faq-a > p { overflow: hidden; margin: 0; padding: 0 20px; font-size: .92rem; line-height: 1.6; }
.faq-a.shown > p { padding-bottom: 16px; }
.fine { margin-top: 18px; text-align: center; font-size: .8rem; line-height: 1.6; }
.fine a { color: var(--muted); text-decoration: underline; }

@media (min-width: 820px) {
  .plans { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; align-items: stretch; }
}
@media (min-width: 820px) and (max-width: 1000px) {
  .plan { padding: 20px; }
  .plan.reco { padding: 19px; }
  .amount { font-size: 2rem; }
}
@media (max-width: 480px) {
  .head { margin-bottom: 24px; }
  .plan { padding: 20px; }
  .plan.reco { padding: 19px; }
  .amount { font-size: 2rem; }
  .plan-text { min-height: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .faq-a, .faq-icon { transition: none; }
}
</style>
