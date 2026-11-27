<script setup lang="ts">
/**
 * Badges officiels de téléchargement de l'application (App Store / Google Play).
 * Les liens viennent de la configuration (NUXT_PUBLIC_APP_STORE_URL, NUXT_PUBLIC_PLAY_STORE_URL).
 * Un lien vide ou qui ne pointe pas vers le store officiel affiche le badge avec « Bientôt ».
 */
const props = withDefaults(defineProps<{ size?: 'md' | 'sm'; align?: 'start' | 'center' }>(), { size: 'md', align: 'start' })

const config = useRuntimeConfig()

function safeStoreUrl(raw: unknown, hosts: string[]): string {
  if (typeof raw !== 'string' || !raw) return ''
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && hosts.includes(url.hostname) ? url.toString() : ''
  } catch {
    return ''
  }
}

const appStoreUrl = computed(() => safeStoreUrl(config.public.appStoreUrl, ['apps.apple.com']))
const playStoreUrl = computed(() => safeStoreUrl(config.public.playStoreUrl, ['play.google.com']))
</script>

<template>
  <div class="stores-wrap" :class="[`size-${props.size}`, `align-${props.align}`]">
  <div class="stores">
    <!-- App Store : badge officiel -->
    <component
      :is="appStoreUrl ? 'a' : 'span'"
      class="badge-link"
      :class="{ soon: !appStoreUrl }"
      v-bind="appStoreUrl
        ? { href: appStoreUrl, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Télécharger dans l’App Store (iPhone et iPad)' }
        : { role: 'img', 'aria-label': 'App Store (iPhone et iPad) : bientôt disponible' }"
    >
      <img src="/badges/app-store.webp" alt="" class="badge-img" width="172" height="52" loading="lazy" decoding="async">
    </component>

    <!-- Google Play : logo officiel sur fond noir, au format du badge Google -->
    <component
      :is="playStoreUrl ? 'a' : 'span'"
      class="badge-link play"
      :class="{ soon: !playStoreUrl }"
      v-bind="playStoreUrl
        ? { href: playStoreUrl, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Disponible sur Google Play (Android)' }
        : { role: 'img', 'aria-label': 'Google Play (Android) : bientôt disponible' }"
    >
      <small>DISPONIBLE SUR</small>
      <img src="/badges/google-play-white.webp" alt="" class="play-img" width="110" height="23" loading="lazy" decoding="async">
    </component>
  </div>
  <p v-if="!appStoreUrl || !playStoreUrl" class="soon-note">
    <span class="dot" /> Bientôt disponible{{ !appStoreUrl && !playStoreUrl ? '' : !appStoreUrl ? ' sur l’App Store' : ' sur Google Play' }}
  </p>
  </div>
</template>

<style scoped>
.stores-wrap { --badge-h: 52px; display: flex; flex-direction: column; gap: 10px; }
.stores { display: flex; flex-wrap: wrap; gap: 12px; }
.size-sm { --badge-h: 44px; }
.size-sm .stores { gap: 10px; }
/* Téléphones : badges un peu plus petits pour tenir côte à côte. */
@media (max-width: 420px) {
  .stores-wrap { --badge-h: 46px; }
  .stores { gap: 10px; }
}
.align-center { align-items: center; }
.align-center .stores { justify-content: center; }
.badge-link {
  position: relative; display: inline-flex; height: var(--badge-h); border-radius: calc(var(--badge-h) * .2);
  transition: transform .18s var(--ease), box-shadow .18s;
}
a.badge-link:hover { transform: translateY(-2px); box-shadow: 0 10px 26px rgba(0, 0, 0, .28); }
.badge-img { height: 100%; width: auto; border-radius: inherit; }

/* Badge Google Play : mêmes hauteur, couleurs et arrondis que le badge Apple. */
.play {
  flex-direction: column; justify-content: center; gap: 2px;
  aspect-ratio: 172 / 52; padding: 0 calc(var(--badge-h) * .3);
  background: #000; color: #fff;
}
.play small { font-size: calc(var(--badge-h) * .17); font-weight: 600; letter-spacing: .06em; line-height: 1; }
.play-img { width: 100%; height: auto; }

/* En mode sombre : fin contour gris, comme sur les badges officiels. */
html.theme-dark .badge-link { box-shadow: 0 0 0 1px rgba(255, 255, 255, .28); }

.soon { cursor: default; }
.soon-note { display: inline-flex; align-items: center; gap: 8px; font-size: .85rem; font-weight: 600; color: var(--muted); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--gold); box-shadow: 0 0 0 4px rgba(245, 180, 0, .18); }
</style>
