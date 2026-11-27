<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <div class="auth page">
    <div v-reveal="{ y: 30 }" class="auth-card card">
      <NuxtLink to="/" class="logo" aria-label="Accueil"><BrandLogo :size="54" :with-name="false" /></NuxtLink>
      <h1>{{ title }}</h1>
      <p v-if="subtitle" class="muted sub">{{ subtitle }}</p>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.auth { display: grid; place-items: center; padding-inline: 16px; background: radial-gradient(circle at 50% 0%, rgba(224, 38, 43, .16), transparent 55%); }
.auth-card { width: 100%; max-width: 500px; padding: clamp(22px, 4vw, 36px); display: flex; flex-direction: column; gap: 14px; box-shadow: var(--shadow); }
.logo { align-self: center; }
h1 { text-align: center; font-size: clamp(1.4rem, 1vw + 1.1rem, 1.8rem); }
.sub { text-align: center; margin-top: -6px; }
</style>
