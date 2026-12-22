<script setup lang="ts">
const { isDark } = useTheme()
const route = useRoute()
const config = useRuntimeConfig()
const site = config.public.siteUrl.replace(/\/+$/, '')

// Adresse officielle de la page (sans paramètres) : évite les doublons dans Google.
const canonical = computed(() => `${site}${route.path === '/' ? '/' : route.path.replace(/\/+$/, '')}`)

useHead({
  htmlAttrs: { class: computed(() => (isDark.value ? 'theme-dark' : 'theme-light')) },
  meta: [{ name: 'theme-color', content: computed(() => (isDark.value ? '#0B0B10' : '#F6F6F9')) }],
  link: [{ rel: 'canonical', href: canonical, key: 'canonical' }],
})

// Valeurs par défaut pour le partage (Facebook, WhatsApp, X…). Chaque page peut les remplacer.
useSeoMeta({
  ogType: 'website',
  ogUrl: canonical,
  ogImage: `${site}/og-image.jpg`,
  ogImageAlt: 'MelDrama — séries courtes à regarder en plein écran vertical',
  twitterCard: 'summary_large_image',
})
</script>

<template>
  <RouteLoader />
  <!-- Confirmation des actions sensibles (voir useConfirm) -->
  <ClientOnly><ConfirmHost /></ClientOnly>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
