<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <div v-reveal="{ y: 24 }" class="auth-card card">
    <NuxtLink to="/" class="logo" aria-label="Accueil"><BrandLogo :size="48" :with-name="false" /></NuxtLink>
    <h1>{{ title }}</h1>
    <p v-if="subtitle" class="muted sub">{{ subtitle }}</p>
    <slot />
  </div>
</template>

<style scoped>
/* Carte compacte et toujours contenue dans l'écran, quelle que soit sa largeur. */
.auth-card {
  width: 100%; max-width: 420px; min-width: 0; padding: clamp(20px, 5vw, 32px);
  display: flex; flex-direction: column; gap: 14px; box-shadow: var(--shadow);
}
.auth-card :deep(form),
.auth-card :deep(.field) { min-width: 0; }
.logo { align-self: center; }
h1 { text-align: center; font-size: clamp(1.35rem, 1.2vw + 1rem, 1.7rem); }
.sub { text-align: center; margin-top: -6px; font-size: .95rem; }
@media (max-width: 400px) {
  .auth-card { gap: 12px; border-radius: 18px; }
  .logo :deep(.brand-logo) { width: 42px; height: 42px; }
  .sub { font-size: .9rem; }
}
</style>
