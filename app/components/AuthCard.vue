<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <div class="auth-card">
    <h1>{{ title }}</h1>
    <p v-if="subtitle" class="muted sub">{{ subtitle }}</p>
    <slot />
  </div>
</template>

<style scoped>
/* Formulaire à plat, aligné à gauche, toujours contenu dans l'écran. */
.auth-card { width: 100%; max-width: 400px; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.auth-card :deep(form),
.auth-card :deep(.field) { min-width: 0; }
h1 { font-size: clamp(1.5rem, 1vw + 1.15rem, 1.85rem); letter-spacing: -.02em; line-height: 1.2; }
.sub { margin-top: -8px; font-size: .95rem; }
.auth-card :deep(.switch) { text-align: left; padding-top: 16px; border-top: 1px solid var(--border); }
@media (max-width: 400px) {
  .sub { font-size: .9rem; }
}
</style>
