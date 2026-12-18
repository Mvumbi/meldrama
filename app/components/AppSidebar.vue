<!--
  Menu latéral du site sur ordinateur (≥ 900 px) : navigation par sections, catégories, compte et Premium.
  Sur téléphone, la barre du bas (BottomNav) le remplace.
-->
<script setup lang="ts">
import type { Category } from '~/utils/types'

const { user, isLoggedIn, isSubscribed } = useAuth()
const route = useRoute()
const api = useApi()

const discover = [
  { to: '/', label: 'Accueil', icon: 'home' },
  { to: '/explorer', label: 'Explorer', icon: 'compass' },
  { to: '/premium', label: 'Premium', icon: 'crown', gold: true },
]
const mine = computed(() => [
  { to: '/ma-liste', label: 'Ma liste', icon: 'bookmark' },
  { to: isLoggedIn.value ? '/profil' : '/connexion', label: isLoggedIn.value ? 'Mon profil' : 'Se connecter', icon: 'user' },
])
const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))

// Même clé que les pages Explorer / Catégorie : une seule requête partagée.
const { data: categories } = await useAsyncData('categories', () => api<Category[] | { results: Category[] }>('catalog/categories'), {
  transform: (d) => (Array.isArray(d) ? d : d.results),
  default: () => [] as Category[],
})
const shownCategories = computed(() => (categories.value || []).slice(0, 10))

const initials = computed(() => {
  const name = (user.value?.full_name || user.value?.email || '').trim()
  return name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'
})
</script>

<template>
  <aside class="sidebar" aria-label="Menu principal">
    <NuxtLink to="/" class="logo" aria-label="MelDrama, accueil">
      <BrandLogo :size="42" />
    </NuxtLink>

    <p class="label">Découvrir</p>
    <nav class="nav" aria-label="Découvrir">
      <NuxtLink v-for="link in discover" :key="link.to" :to="link.to" class="item" :class="{ active: isActive(link.to), gold: link.gold }">
        <span class="ico"><AppIcon :name="link.icon" :size="20" /></span>
        <span>{{ link.label }}</span>
      </NuxtLink>
    </nav>

    <p class="label">Mon espace</p>
    <nav class="nav" aria-label="Mon espace">
      <NuxtLink v-for="link in mine" :key="link.to" :to="link.to" class="item" :class="{ active: isActive(link.to) }">
        <span class="ico"><AppIcon :name="link.icon" :size="20" /></span>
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
          <span class="dot" aria-hidden="true" />{{ c.name }}
        </NuxtLink>
      </nav>
    </template>

    <div class="bottom">
      <NuxtLink v-if="!isSubscribed" to="/premium" class="promo">
        <span class="promo-ico"><AppIcon name="crown" :size="20" /></span>
        <span><b>Passe à Premium</b><small>Tous les épisodes débloqués</small></span>
      </NuxtLink>

      <ClientOnly>
        <NuxtLink v-if="isLoggedIn" to="/profil" class="me">
          <span class="avatar" :class="{ premium: isSubscribed }">{{ initials }}</span>
          <span class="me-text">
            <b>{{ user?.full_name || 'Mon compte' }}</b>
            <small :class="{ gold: isSubscribed }">{{ isSubscribed ? 'Membre Premium' : 'Compte gratuit' }}</small>
          </span>
        </NuxtLink>
      </ClientOnly>

      <div class="tools">
        <NuxtLink to="/application" class="app-link"><AppIcon name="phone" :size="17" /> Télécharger l’app</NuxtLink>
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
    padding: 14px 14px 16px; background: var(--bg-soft); border-right: 1px solid var(--border); overflow-y: auto; scrollbar-width: thin;
  }
}
.logo { display: flex; align-items: center; height: calc(var(--header-h) - 14px); padding: 0 10px; margin-bottom: 4px; }
.label { margin: 18px 14px 8px; font-size: .7rem; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: var(--faint); }
.nav { display: flex; flex-direction: column; gap: 2px; }
.item {
  position: relative; display: flex; align-items: center; gap: 12px; padding: 9px 12px; border-radius: 12px;
  color: var(--muted); font-weight: 650; font-size: 1rem; transition: background .18s, color .18s;
}
.ico { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; transition: background .18s, color .18s; flex-shrink: 0; }
.item:hover { background: var(--surface); color: var(--text); }
.item.active { background: var(--surface); color: var(--text); box-shadow: 0 1px 0 var(--border), 0 6px 18px rgba(0, 0, 0, .05); }
.item.active::before { content: ''; position: absolute; left: -14px; top: 10px; bottom: 10px; width: 4px; border-radius: 0 4px 4px 0; background: var(--brand-gradient); }
.item.active .ico { background: var(--brand-gradient); color: #fff; }
.item.gold:not(.active) .ico { color: var(--gold); }
.cats { display: flex; flex-direction: column; gap: 1px; }
.cat { display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-radius: 10px; color: var(--muted); font-weight: 600; font-size: .94rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--border); flex-shrink: 0; transition: background .18s; }
.cat:hover { background: var(--surface); color: var(--text); }
.cat:hover .dot, .cat.active .dot { background: var(--primary); }
.cat.active { color: var(--text); background: var(--surface); }
.bottom { margin-top: auto; padding-top: 18px; display: flex; flex-direction: column; gap: 10px; }
.promo {
  display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 16px; color: #1b1200;
  background: var(--gold-gradient); box-shadow: 0 8px 24px rgba(245, 180, 0, .22); transition: transform .2s var(--ease);
}
.promo:hover { transform: translateY(-2px); }
.promo-ico { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: rgba(255, 255, 255, .35); flex-shrink: 0; }
.promo span:last-child { display: flex; flex-direction: column; line-height: 1.25; }
.promo small { font-size: .78rem; opacity: .85; }
.me { display: flex; align-items: center; gap: 10px; padding: 8px; border-radius: 14px; border: 1px solid var(--border); background: var(--surface); }
.me:hover { border-color: var(--primary); }
.avatar { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: .85rem; background: var(--surface-2); border: 2px solid var(--border); flex-shrink: 0; }
.avatar.premium { border-color: var(--gold); }
.me-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.me-text b { font-size: .9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.me-text small { font-size: .76rem; color: var(--muted); }
.me-text small.gold { color: var(--gold); font-weight: 700; }
.tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 4px; }
.app-link { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); font-weight: 650; font-size: .88rem; }
.app-link:hover { color: var(--text); }
</style>
