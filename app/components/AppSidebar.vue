<!--
  Menu latéral du site sur ordinateur (≥ 900 px) : navigation, catégories, Premium, application.
  Sur téléphone, la barre du bas (BottomNav) le remplace.
-->
<script setup lang="ts">
import type { Category } from '~/utils/types'

const { isLoggedIn, isSubscribed } = useAuth()
const route = useRoute()
const api = useApi()

const links = computed(() => [
  { to: '/', label: 'Accueil', icon: 'home' },
  { to: '/explorer', label: 'Explorer', icon: 'compass' },
  { to: '/ma-liste', label: 'Ma liste', icon: 'bookmark' },
  { to: '/premium', label: 'Premium', icon: 'crown' },
  { to: isLoggedIn.value ? '/profil' : '/connexion', label: isLoggedIn.value ? 'Mon profil' : 'Se connecter', icon: 'user' },
])
const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))

// Même clé que les pages Explorer / Catégorie : une seule requête partagée.
const { data: categories } = await useAsyncData('categories', () => api<Category[] | { results: Category[] }>('catalog/categories'), {
  transform: (d) => (Array.isArray(d) ? d : d.results),
  default: () => [] as Category[],
})
const shownCategories = computed(() => (categories.value || []).slice(0, 10))
</script>

<template>
  <aside class="sidebar" aria-label="Menu principal">
    <NuxtLink to="/" class="logo" aria-label="MelDrama, accueil">
      <BrandLogo :size="42" />
    </NuxtLink>

    <nav class="nav">
      <NuxtLink v-for="link in links" :key="link.to" :to="link.to" class="item" :class="{ active: isActive(link.to), gold: link.to === '/premium' }">
        <AppIcon :name="link.icon" :size="22" />
        <span>{{ link.label }}</span>
      </NuxtLink>
    </nav>

    <template v-if="shownCategories.length">
      <p class="label">Catégories</p>
      <nav class="cats" aria-label="Catégories">
        <NuxtLink
          v-for="c in shownCategories" :key="c.slug" :to="`/categorie/${c.slug}`"
          class="cat" :class="{ active: route.path === `/categorie/${c.slug}` }"
        >
          {{ c.name }}
        </NuxtLink>
      </nav>
    </template>

    <div class="bottom">
      <NuxtLink v-if="!isSubscribed" to="/premium" class="promo">
        <AppIcon name="crown" :size="20" />
        <span><b>Passe à Premium</b><small>Tous les épisodes débloqués</small></span>
      </NuxtLink>
      <div class="tools">
        <NuxtLink to="/application" class="app-link"><AppIcon name="phone" :size="18" /> Application</NuxtLink>
        <ThemeToggle />
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar { display: none; }
@media (min-width: 900px) {
  .sidebar {
    position: fixed; inset: 0 auto 0 0; z-index: 60; width: var(--sidebar-w); display: flex; flex-direction: column;
    padding: 14px 14px 18px; background: var(--bg-soft); border-right: 1px solid var(--border); overflow-y: auto; scrollbar-width: thin;
  }
}
.logo { display: flex; align-items: center; height: calc(var(--header-h) - 14px); padding: 0 8px; margin-bottom: 10px; }
.nav { display: flex; flex-direction: column; gap: 4px; }
.item {
  display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 14px;
  color: var(--muted); font-weight: 700; font-size: 1.05rem; transition: background .18s, color .18s;
}
.item:hover { background: var(--surface); color: var(--text); }
.item.active { background: var(--surface-2); color: var(--text); }
.item.active :deep(svg) { color: var(--primary); }
.item.gold :deep(svg) { color: var(--gold); }
.label { margin: 22px 14px 8px; font-size: .74rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
.cats { display: flex; flex-direction: column; gap: 2px; }
.cat { padding: 9px 14px; border-radius: 10px; color: var(--muted); font-weight: 600; font-size: .96rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cat:hover { background: var(--surface); color: var(--text); }
.cat.active { color: var(--text); background: var(--surface-2); }
.bottom { margin-top: auto; padding-top: 18px; display: flex; flex-direction: column; gap: 12px; }
.promo {
  display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 16px; color: #1b1200;
  background: var(--gold-gradient); box-shadow: 0 8px 24px rgba(245, 180, 0, .22);
}
.promo span { display: flex; flex-direction: column; line-height: 1.25; }
.promo small { font-size: .8rem; opacity: .85; }
.tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 4px; }
.app-link { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); font-weight: 650; font-size: .92rem; }
.app-link:hover { color: var(--text); }
</style>
