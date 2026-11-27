<script setup lang="ts">
const { isLoggedIn } = useAuth()
const items = computed(() => [
  { to: '/', label: 'Accueil', icon: 'home' },
  { to: '/explorer', label: 'Explorer', icon: 'compass' },
  { to: '/ma-liste', label: 'Ma liste', icon: 'bookmark' },
  { to: '/premium', label: 'Premium', icon: 'crown' },
  { to: isLoggedIn.value ? '/profil' : '/connexion', label: 'Profil', icon: 'user' },
])
const route = useRoute()
const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))
</script>

<template>
  <nav class="bottom-nav" aria-label="Navigation">
    <NuxtLink v-for="item in items" :key="item.label" :to="item.to" class="item" :class="{ active: isActive(item.to) }">
      <AppIcon :name="item.icon" :size="25" />
      <span>{{ item.label }}</span>
    </NuxtLink>
  </nav>
</template>

<style scoped>
.bottom-nav {
  position: fixed; inset: auto 0 0; z-index: 50; display: grid; grid-template-columns: repeat(5, 1fr);
  height: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom);
  background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(16px) saturate(160%);
  border-top: 1px solid var(--border);
}
.item {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  color: var(--faint); font-size: .74rem; font-weight: 700; min-width: 0;
}
.item span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.item.active { color: var(--text); }
.item.active :deep(svg) { color: var(--primary); }
@media (min-width: 900px) { .bottom-nav { display: none; } }
</style>
