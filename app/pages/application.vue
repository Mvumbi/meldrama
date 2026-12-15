<script setup lang="ts">
import type { SeriesSummary } from '~/utils/types'

/** Page de présentation de l'application mobile, avec les liens App Store et Google Play. */
const api = useApi()
const config = useRuntimeConfig()
const nuxtApp = useNuxtApp()

// Vraies affiches du catalogue pour l'aperçu du téléphone (contenu public, rendu côté serveur).
const { data: posters } = await useAsyncData(
  'app-page-posters',
  async () => {
    const data = await api<SeriesSummary[] | { results: SeriesSummary[] }>('catalog/series')
    const list = Array.isArray(data) ? data : data.results
    return list.filter((s) => s.cover_vertical).slice(0, 3)
  },
  { default: () => [] as SeriesSummary[] },
)
const main = computed(() => posters.value[0])
const free = config.public.freeEpisodesHint

const features = [
  { icon: 'expand', title: 'Plein écran vertical', text: 'Chaque épisode occupe tout l’écran, comme sur les réseaux sociaux. Glisse vers le haut pour passer au suivant.' },
  { icon: 'play', title: 'Les épisodes s’enchaînent', text: 'À la fin d’un épisode, le suivant démarre tout seul. Impossible de décrocher.' },
  { icon: 'refresh', title: 'Reprends où tu t’es arrêté', text: 'L’application se souvient de ton dernier épisode pour chaque série.' },
  { icon: 'fwd10', title: 'Tu gardes le contrôle', text: 'Pause, avance ou recule de 10 secondes, coupe le son, tourne l’écran.' },
  { icon: 'card', title: 'Carte ou Mobile Money', text: 'Abonne-toi en quelques secondes par carte bancaire ou Mobile Money, sur la page sécurisée de nos partenaires de paiement.' },
  { icon: 'user', title: 'Un seul compte', text: 'Le même compte et le même abonnement sur le site et sur l’application.' },
]

const steps = [
  { title: 'Télécharge l’application', text: 'Sur l’App Store pour iPhone ou sur Google Play pour Android.' },
  { title: 'Crée ton compte', text: 'Ou connecte-toi avec le compte que tu utilises déjà sur le site.' },
  { title: 'Lance une série', text: `Les ${free} premiers épisodes de chaque série sont gratuits.` },
]

const faq = [
  { q: 'L’application est-elle gratuite ?', a: `Oui, le téléchargement est gratuit et les ${free} premiers épisodes de chaque série sont offerts. L’abonnement Premium débloque tous les épisodes.` },
  { q: 'Mon abonnement fonctionne-t-il sur l’application ?', a: 'Oui. Connecte-toi avec le même compte : ton abonnement est reconnu partout, sur le site comme sur l’application.' },
  { q: 'Sur quels téléphones puis-je l’installer ?', a: 'Sur les téléphones Android (Google Play) et sur iPhone et iPad (App Store).' },
  { q: 'Comment payer l’abonnement ?', a: 'Par carte bancaire (Visa, Mastercard, American Express) depuis tous les pays, ou par Mobile Money (MTN, Orange, Airtel, Moov, Wave…), sur la page sécurisée de nos partenaires. MelDrama ne voit jamais ton numéro de carte ni ton code secret.' },
]

const phone = ref<HTMLElement | null>(null)
let floatTween: { kill: () => void } | null = null
onMounted(() => {
  const gsap = nuxtApp.$gsap as typeof import('gsap').gsap | undefined
  if (!gsap || !phone.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  gsap.from(phone.value, { y: 40, autoAlpha: 0, rotate: 4, duration: 0.9, ease: 'power3.out' })
  floatTween = gsap.to(phone.value, { y: -12, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 0.9 })
})
onBeforeUnmount(() => floatTween?.kill())

useSeoMeta({
  title: 'Application mobile',
  description: 'Télécharge l’application MelDrama sur l’App Store et Google Play : des séries courtes en plein écran vertical, où que tu sois.',
  ogTitle: 'MelDrama — l’application',
  ogDescription: 'Des séries courtes et intenses, en plein écran vertical. Disponible sur iPhone et Android.',
})
// Données structurées : application mobile + questions fréquentes (peuvent apparaître dans Google).
const site = config.public.siteUrl.replace(/\/+$/, '')
const storeLinks = [config.public.appStoreUrl, config.public.playStoreUrl].filter((u): u is string => typeof u === 'string' && u.startsWith('https://'))
useHead({
  script: [{
    key: 'ld-app',
    type: 'application/ld+json',
    innerHTML: JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'MobileApplication',
          name: 'MelDrama',
          operatingSystem: 'ANDROID, IOS',
          applicationCategory: 'EntertainmentApplication',
          inLanguage: 'fr',
          url: `${site}/application`,
          image: `${site}/icon-512.png`,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'XAF' },
          ...(storeLinks.length ? { sameAs: storeLinks } : {}),
        },
        {
          '@type': 'FAQPage',
          mainEntity: faq.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        },
      ],
    }),
  }],
})
</script>

<template>
  <div class="page app-page">
    <!-- Haut de page -->
    <section class="hero">
      <div class="hero-glow" aria-hidden="true" />
      <div class="container hero-grid">
        <div v-reveal="{ selector: '.r', stagger: 0.08 }" class="hero-text">
          <span class="r eyebrow"><AppIcon name="phone" :size="16" /> Application mobile</span>
          <h1 class="r">MelDrama, <span class="grad">dans ta poche</span></h1>
          <p class="r lead muted">
            Des séries courtes et intenses, pensées pour le téléphone. Plein écran vertical,
            épisodes qui s’enchaînent, et ton abonnement partout avec toi.
          </p>
          <StoreButtons class="r" />
          <ul class="r perks">
            <li><AppIcon name="check" :size="16" /> Téléchargement gratuit</li>
            <li><AppIcon name="check" :size="16" /> {{ free }} épisodes offerts par série</li>
            <li><AppIcon name="check" :size="16" /> Sans engagement</li>
          </ul>
        </div>

        <div class="mockup" aria-hidden="true">
          <div v-if="posters[1]" class="side-poster left"><img :src="posters[1].cover_vertical!" alt=""></div>
          <div v-if="posters[2]" class="side-poster right"><img :src="posters[2].cover_vertical!" alt=""></div>
          <div ref="phone" class="phone">
            <div class="notch" />
            <div class="screen">
              <img v-if="main?.cover_vertical" :src="main.cover_vertical" alt="">
              <div v-else class="screen-empty"><BrandLogo :size="56" :with-name="false" /></div>
              <div class="screen-shade" />
              <div class="screen-side">
                <span><AppIcon name="heart" :size="20" /></span>
                <span><AppIcon name="grid" :size="20" /></span>
                <span><AppIcon name="share" :size="20" /></span>
              </div>
              <div class="screen-info">
                <b>{{ main?.title || 'MelDrama' }}</b>
                <small>Épisode 1 / {{ main?.episodes_count || 12 }}</small>
                <div class="screen-bar"><i /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Fonctionnalités -->
    <section class="container block">
      <div v-reveal class="block-head">
        <h2>Tout ce qu’il faut pour regarder <span class="grad">sans t’arrêter</span></h2>
        <p class="muted">L’expérience MelDrama, optimisée pour ton téléphone.</p>
      </div>
      <div v-reveal="{ selector: '.feature', stagger: 0.07 }" class="features">
        <article v-for="f in features" :key="f.title" class="feature card">
          <span class="f-icon"><AppIcon :name="f.icon" :size="22" /></span>
          <h3>{{ f.title }}</h3>
          <p class="muted">{{ f.text }}</p>
        </article>
      </div>
    </section>

    <!-- Étapes -->
    <section class="container block">
      <div v-reveal class="block-head">
        <h2>Prêt en 3 étapes</h2>
      </div>
      <ol v-reveal="{ selector: '.step', stagger: 0.1 }" class="steps">
        <li v-for="(s, i) in steps" :key="s.title" class="step">
          <span class="step-num">{{ i + 1 }}</span>
          <div>
            <h3>{{ s.title }}</h3>
            <p class="muted">{{ s.text }}</p>
          </div>
        </li>
      </ol>
    </section>

    <!-- Questions -->
    <section class="container block narrow-block">
      <div v-reveal class="block-head">
        <h2>Questions fréquentes</h2>
      </div>
      <div v-reveal="{ selector: '.qa', stagger: 0.06 }" class="faq">
        <details v-for="item in faq" :key="item.q" class="qa card">
          <summary>{{ item.q }}<AppIcon name="chevron-down" :size="18" class="qa-chevron" /></summary>
          <p class="muted">{{ item.a }}</p>
        </details>
      </div>
    </section>

    <!-- Appel final -->
    <section class="container block">
      <div v-reveal class="cta">
        <BrandLogo :size="54" :with-name="false" />
        <h2>Ta prochaine série t’attend</h2>
        <p>Télécharge MelDrama et commence à regarder gratuitement.</p>
        <StoreButtons align="center" />
        <NuxtLink to="/explorer" class="cta-link">Ou continue sur le site <AppIcon name="chevron-right" :size="16" /></NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.app-page { padding-top: var(--header-h); }
.grad { background: var(--brand-gradient); -webkit-background-clip: text; background-clip: text; color: transparent; }

/* ---- Haut de page */
.hero { position: relative; overflow: hidden; padding: clamp(32px, 6vw, 80px) 0 clamp(40px, 6vw, 90px); }
.hero-glow {
  position: absolute; inset: -20% -10% auto; height: 120%; pointer-events: none;
  background: radial-gradient(40% 45% at 78% 45%, rgba(224, 38, 43, .28), transparent 70%), radial-gradient(35% 40% at 15% 20%, rgba(255, 138, 0, .14), transparent 70%);
}
.hero-grid { position: relative; display: grid; gap: clamp(36px, 5vw, 64px); align-items: center; }
.hero-text { display: flex; flex-direction: column; gap: 20px; max-width: 620px; }
.eyebrow {
  align-self: flex-start; display: inline-flex; align-items: center; gap: 8px; padding: 7px 14px; border-radius: 999px;
  background: rgba(224, 38, 43, .12); color: var(--primary); font-weight: 700; font-size: .9rem; border: 1px solid rgba(224, 38, 43, .25);
}
.hero h1 { font-size: clamp(2.2rem, 3.6vw + 1rem, 4rem); line-height: 1.05; letter-spacing: -.03em; }
.lead { font-size: clamp(1.05rem, .4vw + .95rem, 1.25rem); }
.perks { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px 20px; color: var(--muted); font-size: .95rem; }
.perks li { display: inline-flex; align-items: center; gap: 6px; }
.perks :deep(svg) { color: var(--primary); }

/* ---- Téléphone */
.mockup { position: relative; display: grid; place-items: center; min-height: 520px; }
.phone {
  position: relative; z-index: 2; width: min(280px, 72vw); aspect-ratio: 9 / 19; border-radius: 42px; padding: 10px;
  background: linear-gradient(145deg, #2a2a33, #0c0c10); box-shadow: 0 40px 90px rgba(0, 0, 0, .55), inset 0 0 0 2px rgba(255, 255, 255, .08);
}
.notch { position: absolute; z-index: 3; top: 18px; left: 50%; width: 84px; height: 22px; margin-left: -42px; border-radius: 999px; background: #000; }
.screen { position: relative; width: 100%; height: 100%; border-radius: 32px; overflow: hidden; background: #000; }
.screen img { width: 100%; height: 100%; object-fit: cover; }
.screen-empty { width: 100%; height: 100%; display: grid; place-items: center; background: #15151d; }
.screen-shade { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0, 0, 0, .35), transparent 22%, transparent 60%, rgba(0, 0, 0, .8)); }
.screen-side { position: absolute; right: 10px; bottom: 96px; display: flex; flex-direction: column; gap: 12px; color: #fff; }
.screen-side span { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: rgba(0, 0, 0, .4); backdrop-filter: blur(6px); }
.screen-info { position: absolute; left: 14px; right: 14px; bottom: 18px; display: flex; flex-direction: column; gap: 2px; color: #fff; }
.screen-info b { font-size: 1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 48px; }
.screen-info small { font-size: .78rem; opacity: .85; }
.screen-bar { margin-top: 10px; height: 3px; border-radius: 3px; background: rgba(255, 255, 255, .25); overflow: hidden; }
.screen-bar i { display: block; width: 38%; height: 100%; background: var(--brand-gradient); }
.side-poster {
  position: absolute; z-index: 1; width: min(170px, 38vw); aspect-ratio: 3 / 4; border-radius: 18px; overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, .45); opacity: .85;
}
.side-poster img { width: 100%; height: 100%; object-fit: cover; }
.side-poster.left { left: 2%; top: 14%; transform: rotate(-9deg); }
.side-poster.right { right: 2%; bottom: 10%; transform: rotate(8deg); }

/* ---- Blocs */
.block { margin-top: clamp(48px, 7vw, 96px); }
.narrow-block { max-width: 920px; }
.block-head { display: flex; flex-direction: column; gap: 10px; margin-bottom: clamp(22px, 3vw, 36px); text-align: center; align-items: center; }
.block-head h2 { font-size: clamp(1.6rem, 1.6vw + 1rem, 2.4rem); max-width: 760px; }
.features { display: grid; gap: var(--gap); grid-template-columns: 1fr; }
.feature { padding: 26px; display: flex; flex-direction: column; gap: 10px; transition: transform .2s var(--ease), border-color .2s; }
.feature:hover { transform: translateY(-4px); border-color: rgba(224, 38, 43, .35); }
.f-icon { width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; color: #fff; background: var(--brand-gradient); box-shadow: 0 10px 24px rgba(224, 38, 43, .3); margin-bottom: 4px; }

.steps { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--gap); grid-template-columns: 1fr; }
.step { display: flex; gap: 18px; align-items: flex-start; padding: 24px; border-radius: var(--radius-lg); background: var(--surface); border: 1px solid var(--border); }
.step-num { flex-shrink: 0; width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font-weight: 850; font-size: 1.35rem; background: var(--brand-gradient); color: #fff; }
.step h3 { margin-bottom: 6px; }

.faq { display: flex; flex-direction: column; gap: 12px; }
.qa { padding: 0; }
.qa summary { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 22px; font-weight: 700; font-size: 1.05rem; }
.qa summary::-webkit-details-marker { display: none; }
.qa-chevron { flex-shrink: 0; transition: transform .2s var(--ease); color: var(--muted); }
.qa[open] .qa-chevron { transform: rotate(180deg); }
.qa p { padding: 0 22px 20px; }

.cta {
  position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center;
  padding: clamp(36px, 5vw, 64px) clamp(20px, 4vw, 48px); border-radius: 28px; color: #fff;
  background: radial-gradient(60% 80% at 50% 0%, rgba(255, 138, 0, .35), transparent 70%), linear-gradient(135deg, #3a0d12, #12070a 70%);
  border: 1px solid rgba(255, 255, 255, .08);
}
.cta h2 { font-size: clamp(1.6rem, 1.6vw + 1rem, 2.4rem); }
.cta p { opacity: .85; margin-bottom: 8px; }
.cta-link { display: inline-flex; align-items: center; gap: 4px; margin-top: 6px; font-weight: 600; opacity: .85; }
.cta-link:hover { opacity: 1; }

@media (min-width: 700px) {
  .features { grid-template-columns: repeat(2, 1fr); }
  .steps { grid-template-columns: repeat(3, 1fr); }
  .step { flex-direction: column; }
}
@media (min-width: 1100px) {
  .hero-grid { grid-template-columns: 1.1fr .9fr; }
  .features { grid-template-columns: repeat(3, 1fr); }
  .mockup { min-height: 620px; }
  .phone { width: 300px; }
}
@media (max-width: 520px) {
  .mockup { min-height: 460px; }
  .side-poster { width: 120px; }
}
</style>
