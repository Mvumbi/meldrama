<!--
  Mise en page des pages de connexion, d'inscription et de mot de passe oublié :
  pas d'en-tête du site, pas de pied de page, pas de menu du bas.
  Grand écran : affiches des vraies séries à gauche, formulaire à droite.
  Petit écran : formulaire seul, pleine largeur, sur fond uni.
-->
<script setup lang="ts">
import type { HomeData, SeriesSummary } from '~/utils/types'

const api = useApi()

// Grande image de série à gauche (catalogue public), chargée après l'affichage du formulaire.
// En attendant (ou sans réseau), l'image de partage du site sert de fond.
interface Feature { title: string; image: string }
const { data: features } = useAsyncData(
  'auth-features',
  async () => {
    const home = await api<HomeData>('catalog/home')
    const seen = new Set<number>()
    const list: Feature[] = []
    for (const section of home.sections) {
      for (const s of section.series as SeriesSummary[]) {
        const image = s.cover_vertical || s.cover_horizontal
        if (image && !seen.has(s.id)) { seen.add(s.id); list.push({ title: s.title, image }) }
      }
    }
    if (!list.length) {
      for (const b of home.banners) if (b.image) list.push({ title: b.title, image: b.image })
    }
    return list.slice(0, 4)
  },
  { server: false, lazy: true, default: () => [] as Feature[] },
)
// Les images défilent doucement (fondu toutes les 7 s) s'il y en a plusieurs.
const current = ref(0)
const loaded = ref<Record<number, boolean>>({})
let rotation: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  rotation = setInterval(() => {
    if (features.value.length > 1) current.value = (current.value + 1) % features.value.length
  }, 7000)
})
onBeforeUnmount(() => clearInterval(rotation))
const featured = computed(() => features.value[current.value] || null)
const year = new Date().getFullYear()
const route = useRoute()
const free = useRuntimeConfig().public.freeEpisodesHint

// Texte du panneau de gauche, adapté à chaque formulaire.
const PANELS: Record<string, { kicker: string; title: string; text: string }> = {
  '/connexion': {
    kicker: 'Bon retour parmi nous',
    title: 'Tes séries t’attendent là où tu les as laissées.',
    text: 'Retrouve ta liste, ta progression et ton abonnement sur le site comme sur l’application.',
  },
  '/inscription': {
    kicker: 'Rejoins MelDrama',
    title: 'Des histoires qui accrochent dès la première minute.',
    text: 'Crée ton compte gratuitement : les premiers épisodes de chaque série sont offerts.',
  },
  '/mot-de-passe-oublie': {
    kicker: 'Compte protégé',
    title: 'On t’aide à retrouver l’accès en toute sécurité.',
    text: 'Un code à 6 chiffres t’est envoyé par email. Il débloque aussi ton compte s’il a été verrouillé.',
  },
}
const panel = computed(() => PANELS[route.path] || PANELS['/connexion']!)
const perks = computed(() => [
  { icon: 'play', text: `${free} premiers épisodes gratuits sur chaque série` },
  { icon: 'phone', text: 'Format vertical, épisodes de quelques minutes' },
  { icon: 'card', text: 'Mobile Money ou carte bancaire, sans engagement' },
])
// Une image introuvable est simplement retirée (le fond reste visible), jamais d'icône cassée.
function hideImage(e: Event) { (e.target as HTMLImageElement).style.display = 'none' }
</script>

<template>
  <div class="auth-layout">
    <aside class="panel" aria-hidden="true">
      <img class="hero-img fallback" src="/og-image.jpg" alt="" decoding="async">
      <img
        v-for="(f, i) in features" :key="f.image" class="hero-img" :class="{ on: i === current && loaded[i] }"
        :src="f.image" alt="" decoding="async" @load="loaded[i] = true" @error="hideImage"
      >
      <div class="panel-shade" />
      <p v-if="featured && loaded[current]" class="now-showing">
        <span class="dot" /> À l’affiche · <b>{{ featured.title }}</b>
      </p>
      <div class="panel-text">
        <BrandLogo :size="44" />
        <p class="panel-kicker">{{ panel.kicker }}</p>
        <p class="panel-title">{{ panel.title }}</p>
        <p class="panel-sub">{{ panel.text }}</p>
        <ul class="perks">
          <li v-for="p in perks" :key="p.text"><span class="perk-icon"><AppIcon :name="p.icon" :size="16" /></span>{{ p.text }}</li>
        </ul>
      </div>
    </aside>

    <div class="side">
      <header class="top">
        <NuxtLink to="/" class="home" aria-label="MelDrama, accueil"><BrandLogo :size="32" /></NuxtLink>
        <NuxtLink to="/" class="back">
          <AppIcon name="chevron-left" :size="16" />
          <span>Retour au site</span>
        </NuxtLink>
      </header>
      <main id="contenu" class="auth-main">
        <slot />
      </main>
      <footer class="foot">
        <span>© {{ year }} MelDrama</span>
        <NuxtLink to="/explorer">Explorer le catalogue</NuxtLink>
      </footer>
    </div>
    <ToastHost />
  </div>
</template>

<style scoped>
.auth-layout { min-height: 100dvh; display: grid; grid-template-columns: 1fr; background: var(--bg); overflow-x: hidden; }

/* Panneau visuel : uniquement sur grand écran. */
.panel { display: none; }

.side { display: flex; flex-direction: column; min-width: 0; min-height: 100dvh; }
.top {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: max(16px, env(safe-area-inset-top)) clamp(16px, 4vw, 40px) 0;
}
.home { display: inline-flex; }
.home :deep(.brand-name) { font-size: 1.15rem; }
.back {
  display: inline-flex; align-items: center; gap: 4px; padding: 6px 2px;
  font-size: .88rem; font-weight: 600; color: var(--muted);
}
.back:hover { color: var(--text); }
.auth-main {
  flex: 1; display: flex; align-items: center; justify-content: center;
  padding: 28px clamp(16px, 5vw, 40px) 32px;
}
.foot {
  display: flex; justify-content: center; gap: 18px;
  padding: 0 16px max(18px, env(safe-area-inset-bottom));
  font-size: .8rem; color: var(--faint);
}
.foot a { color: var(--faint); }
.foot a:hover { color: var(--text); }

/* Boutons sobres : couleur pleine, sans halo. */
.auth-layout :deep(.btn-primary) { background: var(--primary); box-shadow: none; }
.auth-layout :deep(.btn-primary:hover:not([disabled])) { background: var(--primary-strong); box-shadow: none; }

@media (min-width: 960px) {
  /* Grand écran : la page ne défile plus ; l'image reste fixe, seul le formulaire défile s'il est long. */
  .auth-layout { grid-template-columns: minmax(0, 1.05fr) minmax(440px, 1fr); height: 100dvh; overflow: hidden; }
  .side { height: 100dvh; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .panel {
    display: block; position: relative; height: 100dvh; overflow: hidden; color: #fff;
    /* Fond de marque, beau même avant (ou sans) les affiches du catalogue. */
    background:
      radial-gradient(60% 50% at 15% 10%, rgba(224, 38, 43, .55), transparent 70%),
      radial-gradient(50% 45% at 90% 30%, rgba(255, 122, 47, .35), transparent 70%),
      radial-gradient(70% 60% at 50% 110%, rgba(120, 20, 60, .6), transparent 70%),
      #0b0b10;
  }
  .hero-img {
    position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center top;
    opacity: 0; transform: scale(1.06); transition: opacity 1.2s ease, transform 8s ease-out;
  }
  .hero-img.on { opacity: 1; transform: scale(1); }
  .hero-img.fallback { opacity: .55; transform: none; filter: saturate(1.1); }
  .now-showing {
    position: absolute; top: 28px; left: 48px; z-index: 2; margin: 0; display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 14px; border-radius: 999px; background: rgba(11, 11, 16, .55); backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, .14); font-size: .82rem; color: rgba(255, 255, 255, .85);
  }
  .now-showing b { color: #fff; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--primary); box-shadow: 0 0 0 4px rgba(224, 38, 43, .25); }
  .panel-shade {
    position: absolute; inset: 0;
    background: linear-gradient(180deg, rgba(11, 11, 16, .15) 0%, rgba(11, 11, 16, .3) 35%, rgba(11, 11, 16, .88) 62%, #0b0b10 82%);
  }
  .panel-text { position: absolute; left: 48px; right: 48px; bottom: 48px; display: grid; gap: 10px; }
  .panel-text :deep(.brand-name) { color: #fff; }
  .panel-kicker { margin-top: 14px; font-size: .78rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: #ffb347; }
  .panel-title { font-size: clamp(1.7rem, 1.2vw + 1.1rem, 2.3rem); font-weight: 850; line-height: 1.15; letter-spacing: -.025em; max-width: 22ch; }
  .panel-sub { color: rgba(255, 255, 255, .76); max-width: 46ch; font-size: 1.02rem; line-height: 1.55; }
  .perks { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 10px; }
  .perks li { display: flex; align-items: center; gap: 12px; color: rgba(255, 255, 255, .9); font-weight: 600; font-size: .95rem; }
  .perk-icon { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: rgba(255, 255, 255, .12); backdrop-filter: blur(6px); flex-shrink: 0; }
  .home { visibility: hidden; }
}
@media (prefers-reduced-motion: reduce) {
  .hero-img { transition: none; transform: none; }
}
</style>
