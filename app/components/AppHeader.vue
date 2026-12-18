<script setup lang="ts">
const { user, isLoggedIn, isSubscribed } = useAuth()
const header = ref<HTMLElement | null>(null)
const scrolled = ref(false)
const query = ref('')

function search() {
  const q = query.value.trim().slice(0, 100)
  navigateTo({ path: '/explorer', query: q ? { q } : {} })
}

const links = [
  { to: '/', label: 'Accueil' },
  { to: '/explorer', label: 'Explorer' },
  { to: '/ma-liste', label: 'Ma liste' },
  { to: '/premium', label: 'Premium' },
]

const initials = computed(() => {
  const name = user.value?.full_name || user.value?.email || ''
  return name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'M'
})

function onScroll() {
  scrolled.value = window.scrollY > 8
}
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <header ref="header" class="header" :class="{ scrolled }">
    <div class="container header-inner">
      <NuxtLink to="/" class="logo-link" aria-label="MelDrama, accueil">
        <BrandLogo :size="46" />
      </NuxtLink>

      <nav class="desktop-nav" aria-label="Navigation principale">
        <NuxtLink v-for="link in links" :key="link.to" :to="link.to" class="nav-link">
          <AppIcon v-if="link.to === '/premium'" name="crown" :size="16" class="crown" />
          {{ link.label }}
        </NuxtLink>
      </nav>

      <form class="search" role="search" @submit.prevent="search">
        <AppIcon name="search" :size="18" />
        <input v-model="query" type="search" placeholder="Rechercher une série" aria-label="Rechercher une série" maxlength="100" enterkeyhint="search">
      </form>

      <div class="actions">
        <NuxtLink to="/explorer" class="icon-btn mobile-search" aria-label="Rechercher une série">
          <AppIcon name="search" :size="20" />
        </NuxtLink>
        <ThemeToggle class="theme-mobile" />
        <NuxtLink v-if="isLoggedIn" to="/profil" class="avatar" :class="{ premium: isSubscribed }" aria-label="Mon profil">
          {{ initials }}
        </NuxtLink>
        <NuxtLink v-else to="/connexion" class="btn btn-primary btn-sm login-btn">Se connecter</NuxtLink>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header {
  position: fixed; inset: 0 0 auto var(--sidebar-w); z-index: 50; height: var(--header-h);
  transition: background .25s, backdrop-filter .25s, border-color .25s;
  border-bottom: 1px solid transparent;
  background: linear-gradient(to bottom, color-mix(in srgb, var(--bg) 85%, transparent), transparent);
}
.header.scrolled {
  background: color-mix(in srgb, var(--bg) 82%, transparent);
  backdrop-filter: saturate(160%) blur(14px);
  border-bottom-color: var(--border);
}
.header-inner { height: 100%; display: flex; align-items: center; gap: 20px; }
.logo-link { flex-shrink: 0; }
.desktop-nav { display: none; gap: 4px; margin-left: 12px; }
.nav-link {
  display: inline-flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 999px;
  font-weight: 650; font-size: 1.02rem; color: var(--muted); white-space: nowrap; transition: color .18s, background .18s;
}
.nav-link:hover { color: var(--text); }
.nav-link.router-link-exact-active { color: var(--text); background: var(--surface); }
.crown { color: var(--gold); }
.actions { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.avatar {
  width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: .95rem;
  background: var(--surface-2); border: 2px solid var(--border);
}
.avatar.premium { border-color: var(--gold); }
.login-btn { display: none; }
.search {
  display: none; align-items: center; gap: 10px; margin-left: auto; flex: 0 1 400px; min-width: 150px; height: 48px; padding: 0 18px;
  border-radius: 999px; background: color-mix(in srgb, var(--surface) 85%, transparent); border: 1px solid var(--border); color: var(--muted);
}
.search:focus-within { border-color: var(--primary); }
.search input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--text); font: inherit; font-size: 1rem; outline: none; }
/* Téléphones étroits : logo et boutons plus compacts pour que tout tienne sur une ligne. */
@media (max-width: 400px) {
  .header-inner { gap: 10px; }
  .actions { gap: 6px; }
  .avatar { width: 40px; height: 40px; font-size: .85rem; }
  .logo-link :deep(.brand) { gap: 7px; }
  .logo-link :deep(.brand-logo) { width: 36px; height: 36px; }
  .logo-link :deep(.brand-name) { font-size: 1.12rem; }
}
@media (max-width: 330px) {
  .logo-link :deep(.brand-name) { display: none; }
}
/* Ordinateur : le logo et les liens sont dans le menu latéral ; la barre du haut garde la recherche et le compte. */
@media (min-width: 900px) {
  .logo-link, .desktop-nav, .theme-mobile { display: none; }
  .login-btn { display: inline-flex; }
  .search { display: flex; margin-left: 0; flex: 0 1 560px; }
  .search + .actions { margin-left: auto; }
  .mobile-search { display: none; }
}
@media (min-width: 1280px) {
  .search { height: 52px; font-size: 1.02rem; }
  .avatar { width: 50px; height: 50px; }
}
</style>
