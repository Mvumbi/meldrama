<script setup lang="ts">
/**
 * Boutons de téléchargement de l'application (App Store / Google Play).
 * Les liens viennent de la configuration (NUXT_PUBLIC_APP_STORE_URL, NUXT_PUBLIC_PLAY_STORE_URL).
 * Un lien vide ou qui ne pointe pas vers le store officiel affiche « Bientôt disponible ».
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

const stores = computed(() => [
  {
    key: 'ios',
    icon: 'phone',
    small: 'Télécharger dans l’',
    big: 'App Store',
    platform: 'iPhone et iPad',
    url: safeStoreUrl(config.public.appStoreUrl, ['apps.apple.com']),
  },
  {
    key: 'android',
    icon: 'play',
    small: 'Disponible sur',
    big: 'Google Play',
    platform: 'Android',
    url: safeStoreUrl(config.public.playStoreUrl, ['play.google.com']),
  },
])
</script>

<template>
  <div class="stores" :class="[`size-${props.size}`, `align-${props.align}`]">
    <template v-for="store in stores" :key="store.key">
      <a
        v-if="store.url"
        :href="store.url"
        class="store"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="`${store.small} ${store.big} (${store.platform})`"
      >
        <span class="store-icon"><AppIcon :name="store.icon" :size="props.size === 'sm' ? 20 : 24" /></span>
        <span class="store-text"><small>{{ store.small }}</small><b>{{ store.big }}</b></span>
      </a>
      <span
        v-else
        class="store soon"
        role="img"
        :aria-label="`${store.big} (${store.platform}) : bientôt disponible`"
      >
        <span class="store-icon"><AppIcon :name="store.icon" :size="props.size === 'sm' ? 20 : 24" /></span>
        <span class="store-text"><small>Bientôt sur</small><b>{{ store.big }}</b></span>
      </span>
    </template>
  </div>
</template>

<style scoped>
.stores { display: flex; flex-wrap: wrap; gap: 12px; }
.align-center { justify-content: center; }
.store {
  display: inline-flex; align-items: center; gap: 12px; min-width: 190px; min-height: 58px; padding: 8px 20px 8px 14px;
  border-radius: 14px; background: #0a0a0e; color: #fff; border: 1px solid rgba(255, 255, 255, .16);
  transition: transform .18s var(--ease), border-color .18s, box-shadow .18s;
}
a.store:hover { transform: translateY(-2px); border-color: rgba(255, 255, 255, .4); box-shadow: 0 12px 30px rgba(0, 0, 0, .35); }
.store-icon { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--brand-gradient); flex-shrink: 0; }
.store-text { display: flex; flex-direction: column; line-height: 1.15; text-align: left; }
.store-text small { font-size: .74rem; opacity: .8; }
.store-text b { font-size: 1.15rem; font-weight: 750; letter-spacing: -.01em; }
.soon { opacity: .72; cursor: default; }
.soon .store-icon { background: rgba(255, 255, 255, .14); }
.size-sm .store { min-width: 160px; min-height: 50px; padding: 6px 14px 6px 10px; gap: 10px; }
.size-sm .store-icon { width: 30px; height: 30px; border-radius: 8px; }
.size-sm .store-text b { font-size: 1rem; }
.size-sm .store-text small { font-size: .7rem; }
@media (max-width: 420px) {
  .size-md .store { flex: 1 1 100%; }
}
</style>
