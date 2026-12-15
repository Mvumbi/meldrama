<!--
  Mise en page des pages de connexion, d'inscription et de mot de passe oublié :
  pas d'en-tête du site, pas de pied de page, pas de menu du bas.
  Grand écran : affiches des vraies séries à gauche, formulaire à droite.
  Petit écran : formulaire seul, pleine largeur, sur fond uni.
-->
<script setup lang="ts">
import type { HomeData, SeriesSummary } from '~/utils/types'

const api = useApi()

// Affiches publiques du catalogue, chargées après l'affichage (n'ont aucun effet sur le formulaire).
const { data: covers } = useAsyncData(
  'auth-covers',
  async () => {
    const home = await api<HomeData>('catalog/home')
    const seen = new Set<number>()
    const list: SeriesSummary[] = []
    for (const section of home.sections) {
      for (const s of section.series) {
        if (s.cover_vertical && !seen.has(s.id)) { seen.add(s.id); list.push(s) }
      }
    }
    return list.slice(0, 9)
  },
  { server: false, lazy: true, default: () => [] as SeriesSummary[] },
)
const year = new Date().getFullYear()
// Une affiche introuvable laisse simplement une case sombre, jamais une icône d'image cassée.
function hideImage(e: Event) { (e.target as HTMLImageElement).style.visibility = 'hidden' }
</script>

<template>
  <div class="auth-layout">
    <aside class="panel" aria-hidden="true">
      <div class="posters" :class="{ ready: covers.length >= 3 }">
        <div v-for="(s, i) in covers" :key="s.id" class="poster" :style="{ '--d': `${i * 60}ms` }">
          <img :src="s.cover_vertical!" alt="" loading="lazy" decoding="async" @error="hideImage">
        </div>
      </div>
      <div class="panel-shade" />
      <div class="panel-text">
        <BrandLogo :size="40" />
        <p class="panel-title">Des séries courtes, à regarder partout.</p>
        <p class="panel-sub">Épisodes de quelques minutes, en format vertical, sur le web et sur mobile.</p>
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
  .auth-layout { grid-template-columns: minmax(0, 1.05fr) minmax(440px, 1fr); }
  .panel {
    display: block; position: sticky; top: 0; height: 100dvh; overflow: hidden;
    background: #0b0b10; color: #fff;
  }
  .posters {
    position: absolute; inset: -40px -20px; display: grid; grid-template-columns: repeat(3, 1fr);
    gap: 14px; transform: rotate(-4deg); align-content: center;
  }
  .poster {
    aspect-ratio: 2 / 3; border-radius: 12px; overflow: hidden; background: #1a1a22;
    opacity: 0; transition: opacity .5s ease var(--d);
  }
  .posters.ready .poster { opacity: 1; }
  .poster:nth-child(3n + 2) { transform: translateY(48px); }
  .poster img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .panel-shade {
    position: absolute; inset: 0;
    background: linear-gradient(180deg, rgba(11, 11, 16, .35) 0%, rgba(11, 11, 16, .55) 45%, rgba(11, 11, 16, .94) 100%);
  }
  .panel-text { position: absolute; left: 48px; right: 48px; bottom: 48px; display: grid; gap: 10px; }
  .panel-text :deep(.brand-name) { color: #fff; }
  .panel-title { font-size: 1.75rem; font-weight: 800; line-height: 1.2; letter-spacing: -.02em; max-width: 26ch; margin-top: 8px; }
  .panel-sub { color: rgba(255, 255, 255, .72); max-width: 44ch; }
  .home { visibility: hidden; }
}
@media (prefers-reduced-motion: reduce) {
  .poster { transition: none; }
}
</style>
