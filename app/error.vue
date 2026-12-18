<script setup lang="ts">
import type { NuxtError } from '#app'

/**
 * Pages d'erreur HTTP aux couleurs de MelDrama (404, 403, 401, 429, 500, 503…).
 * Le détail technique n'est jamais affiché : seulement un message clair et les bonnes actions.
 */
const props = defineProps<{ error: NuxtError }>()
const { isDark } = useTheme()
const route = useRoute()

interface ErrorInfo { icon: string; title: string; text: string; tone: 'warn' | 'lock' | 'down' | 'lost' }
const INFO: Record<number, ErrorInfo> = {
  400: { icon: 'info', tone: 'warn', title: 'Demande invalide', text: 'Le lien ou le formulaire contient une information incorrecte. Vérifie et réessaie.' },
  401: { icon: 'user', tone: 'lock', title: 'Connexion nécessaire', text: 'Connecte-toi à ton compte pour accéder à cette page.' },
  403: { icon: 'lock', tone: 'lock', title: 'Accès refusé', text: 'Cette page est réservée. Si tu penses que c’est une erreur, contacte-nous.' },
  404: { icon: 'compass', tone: 'lost', title: 'Cette page n’existe pas', text: 'La série a peut-être été retirée ou le lien est incorrect. Découvre plutôt nos nouveautés.' },
  405: { icon: 'info', tone: 'warn', title: 'Action non autorisée', text: 'Cette action n’est pas possible sur cette page.' },
  408: { icon: 'refresh', tone: 'down', title: 'Temps dépassé', text: 'La page a mis trop de temps à répondre. Vérifie ta connexion et réessaie.' },
  410: { icon: 'film', tone: 'lost', title: 'Contenu retiré', text: 'Ce contenu n’est plus disponible sur MelDrama.' },
  413: { icon: 'info', tone: 'warn', title: 'Fichier trop lourd', text: 'Le fichier envoyé dépasse la taille autorisée.' },
  429: { icon: 'history', tone: 'warn', title: 'Trop de demandes', text: 'Tu vas un peu vite ! Patiente une minute avant de réessayer.' },
  500: { icon: 'refresh', tone: 'down', title: 'Une erreur est survenue', text: 'Un problème est survenu de notre côté. Notre équipe est prévenue, réessaie dans un instant.' },
  502: { icon: 'refresh', tone: 'down', title: 'Service momentanément indisponible', text: 'Nos serveurs ne répondent pas pour le moment. Réessaie dans quelques instants.' },
  503: { icon: 'settings', tone: 'down', title: 'Maintenance en cours', text: 'MelDrama est en cours d’amélioration. Reviens dans quelques minutes.' },
  504: { icon: 'refresh', tone: 'down', title: 'Le serveur met trop de temps', text: 'La réponse arrive trop lentement. Réessaie dans un instant.' },
}
const code = computed(() => Number(props.error.statusCode) || 500)
const info = computed<ErrorInfo>(() => INFO[code.value] || (code.value >= 500 ? INFO[500]! : INFO[400]!))
// Un message précis n'est montré que pour les refus volontaires (ex. « réservé à l'équipe »), jamais pour une panne.
const detail = computed(() => (code.value === 403 && props.error.statusMessage && props.error.statusMessage.length < 140 ? props.error.statusMessage : ''))

useSeoMeta({ robots: 'noindex, nofollow' })
useHead({
  htmlAttrs: { class: computed(() => (isDark.value ? 'theme-dark' : 'theme-light')) },
  title: computed(() => `${code.value} · ${info.value.title}`),
})

const retry = () => clearError({ redirect: route.fullPath })
const home = () => clearError({ redirect: '/' })
const login = () => clearError({ redirect: `/connexion?redirect=${encodeURIComponent(route.fullPath)}` })
function back() {
  if (import.meta.client && window.history.length > 1) {
    clearError()
    window.history.back()
  } else {
    home()
  }
}
</script>

<template>
  <div class="error-page" :class="info.tone">
    <div class="glow" aria-hidden="true" />
    <NuxtLink to="/" class="logo" aria-label="MelDrama, accueil" @click.prevent="home"><BrandLogo :size="44" /></NuxtLink>
    <main class="box">
      <div class="badge" aria-hidden="true"><AppIcon :name="info.icon" :size="30" /></div>
      <p class="code">{{ code }}</p>
      <h1>{{ info.title }}</h1>
      <p class="text">{{ detail || info.text }}</p>
      <div class="actions">
        <button v-if="code === 401" type="button" class="btn btn-primary" @click="login">Se connecter</button>
        <button v-else-if="code >= 500 || code === 408 || code === 429" type="button" class="btn btn-primary" @click="retry">
          <AppIcon name="refresh" :size="18" /> Réessayer
        </button>
        <button v-else type="button" class="btn btn-primary" @click="home"><AppIcon name="home" :size="18" /> Retour à l’accueil</button>
        <button type="button" class="btn btn-ghost" @click="back"><AppIcon name="chevron-left" :size="18" /> Page précédente</button>
      </div>
      <nav v-if="code === 404" class="links" aria-label="Pages utiles">
        <NuxtLink to="/explorer" @click.prevent="clearError({ redirect: '/explorer' })">Explorer le catalogue</NuxtLink>
        <NuxtLink to="/premium" @click.prevent="clearError({ redirect: '/premium' })">Premium</NuxtLink>
        <NuxtLink to="/application" @click.prevent="clearError({ redirect: '/application' })">Application</NuxtLink>
      </nav>
    </main>
    <p class="foot">Besoin d’aide ? <a href="mailto:contact@meldrama.com">contact@meldrama.com</a></p>
  </div>
</template>

<style scoped>
.error-page {
  position: relative; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 24px; padding: 32px 20px; text-align: center; overflow: hidden; background: var(--bg);
}
.glow {
  position: absolute; inset: auto; width: min(720px, 120vw); aspect-ratio: 1; border-radius: 50%; z-index: 0;
  background: radial-gradient(circle, rgba(224, 38, 43, .22), transparent 65%); filter: blur(20px); pointer-events: none;
}
.down .glow { background: radial-gradient(circle, rgba(255, 122, 47, .2), transparent 65%); }
.lock .glow { background: radial-gradient(circle, rgba(245, 180, 0, .2), transparent 65%); }
.logo, .box, .foot { position: relative; z-index: 1; }
.box { display: flex; flex-direction: column; align-items: center; gap: 14px; max-width: 560px; }
.badge {
  width: 68px; height: 68px; border-radius: 22px; display: grid; place-items: center; color: #fff;
  background: var(--brand-gradient); box-shadow: 0 14px 34px rgba(224, 38, 43, .35); transform: rotate(-6deg);
}
.lock .badge { background: var(--gold-gradient); color: #1b1200; box-shadow: 0 14px 34px rgba(245, 180, 0, .3); }
.code {
  font-size: clamp(5rem, 16vw, 9rem); font-weight: 900; line-height: .95; letter-spacing: -.04em;
  background: var(--brand-gradient); -webkit-background-clip: text; background-clip: text; color: transparent;
}
h1 { font-size: clamp(1.4rem, 1.5vw + 1rem, 2rem); letter-spacing: -.02em; }
.text { color: var(--muted); font-size: 1.05rem; line-height: 1.6; max-width: 46ch; }
.actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 8px; }
.links { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 20px; margin-top: 6px; }
.links a { color: var(--primary); font-weight: 650; }
.foot { color: var(--faint); font-size: .88rem; }
.foot a { color: var(--muted); font-weight: 600; }
</style>
