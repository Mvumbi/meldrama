<!--
  Mise en page du tableau de bord d'administration (/admin) :
  menu latéral (tiroir sur mobile) filtré selon les permissions du membre de l'équipe.
-->
<script setup lang="ts">
const admin = useAdmin()
const auth = useAuth()
const route = useRoute()
const open = ref(false)

const pages = computed(() => ADMIN_PAGES.filter((p) => admin.can(p.permission)))
const current = computed(() => [...pages.value].reverse().find((p) => route.path === p.to || route.path.startsWith(`${p.to}/`)))
const initials = computed(() => {
  const name = admin.me.value?.full_name || admin.me.value?.email || '?'
  return name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
})

watch(() => route.fullPath, () => { open.value = false })

async function logout() {
  await auth.logout()
  await navigateTo('/connexion')
}

useHead({ title: computed(() => `${current.value?.label || 'Administration'} · Admin`) })
useSeoMeta({ robots: 'noindex, nofollow' })
</script>

<template>
  <div class="admin" :class="{ 'menu-open': open }">
    <aside class="side" aria-label="Menu d'administration">
      <div class="side-head">
        <NuxtLink to="/admin" class="brand-link" aria-label="Tableau de bord">
          <BrandLogo :size="30" />
          <span class="badge-admin">Admin</span>
        </NuxtLink>
        <button type="button" class="icon-btn close-menu" aria-label="Fermer le menu" @click="open = false">
          <AppIcon name="close" :size="20" />
        </button>
      </div>

      <nav class="side-nav">
        <NuxtLink
          v-for="p in pages"
          :key="p.to"
          :to="p.to"
          class="side-link"
          :class="{ active: current?.to === p.to }"
        >
          <AppIcon :name="p.icon" :size="18" />
          <span>{{ p.label }}</span>
        </NuxtLink>
      </nav>

      <div class="side-foot">
        <NuxtLink to="/" class="side-link subtle"><AppIcon name="external" :size="18" /><span>Voir le site</span></NuxtLink>
        <div class="me">
          <span class="avatar">{{ initials }}</span>
          <div class="me-text">
            <b>{{ admin.me.value?.full_name || admin.me.value?.email }}</b>
            <small>{{ admin.me.value?.role }}</small>
          </div>
          <button type="button" class="icon-btn" aria-label="Se déconnecter" title="Se déconnecter" @click="logout">
            <AppIcon name="logout" :size="18" />
          </button>
        </div>
      </div>
    </aside>
    <div class="scrim" aria-hidden="true" @click="open = false" />

    <div class="main">
      <header class="topbar">
        <button type="button" class="icon-btn burger" aria-label="Ouvrir le menu" @click="open = true">
          <AppIcon name="menu" :size="20" />
        </button>
        <h1 class="top-title">{{ current?.label || 'Administration' }}</h1>
        <div class="top-actions">
          <ThemeToggle />
        </div>
      </header>
      <main id="contenu" class="content">
        <slot />
      </main>
    </div>
    <ToastHost />
  </div>
</template>

<style scoped>
.admin { --side-w: 232px; min-height: 100dvh; display: flex; background: var(--bg); }
.side {
  position: fixed; inset: 0 auto 0 0; z-index: 60; width: var(--side-w); display: flex; flex-direction: column;
  background: var(--surface); border-right: 1px solid var(--border); padding: 14px 12px;
  transform: translateX(-100%); transition: transform .25s var(--ease);
}
.menu-open .side { transform: none; box-shadow: var(--shadow); }
.scrim { position: fixed; inset: 0; z-index: 55; background: rgba(0, 0, 0, .45); opacity: 0; pointer-events: none; transition: opacity .2s; }
.menu-open .scrim { opacity: 1; pointer-events: auto; }
.side-head { display: flex; align-items: center; justify-content: space-between; padding: 0 6px 14px; }
.brand-link { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.brand-link :deep(.brand) { gap: 8px; }
.brand-link :deep(.brand-name) { font-size: 1.08rem; }
.badge-admin {
  flex-shrink: 0; padding: 3px 8px; border-radius: 999px; font-size: .68rem; font-weight: 800; letter-spacing: .04em;
  text-transform: uppercase; color: var(--primary); background: color-mix(in srgb, var(--primary) 12%, transparent);
}
.side-nav { display: flex; flex-direction: column; gap: 2px; flex: 1; overflow-y: auto; }
.side-link {
  display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 0 12px; border-radius: 10px;
  color: var(--muted); font-weight: 650; font-size: .95rem; transition: background .15s, color .15s;
}
.side-link:hover { background: var(--surface-2); color: var(--text); }
.side-link.active { background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary); }
.side-link.subtle { min-height: 34px; font-size: .88rem; }
.side-foot { display: flex; flex-direction: column; gap: 10px; padding-top: 14px; border-top: 1px solid var(--border); }
.me { display: flex; align-items: center; gap: 10px; padding: 4px 4px 0; }
.avatar {
  flex-shrink: 0; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center;
  background: var(--brand-gradient); color: #fff; font-weight: 800; font-size: .85rem;
}
.me-text { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
.me-text b { font-size: .92rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.me-text small { color: var(--muted); font-size: .8rem; }

.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.topbar {
  position: sticky; top: 0; z-index: 40; display: flex; align-items: center; gap: 10px; height: 56px;
  padding: 0 clamp(14px, 3vw, 32px); background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(12px); border-bottom: 1px solid var(--border);
}
.top-title { font-size: 1.05rem; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.content { padding: clamp(14px, 2.2vw, 26px); max-width: 1440px; width: 100%; margin: 0 auto; }

@media (min-width: 1024px) {
  .side { transform: none; }
  .scrim, .burger, .close-menu { display: none; }
  .main { margin-left: var(--side-w); }
}
</style>

<!-- Styles partagés des pages du tableau de bord -->
<style>
/* Tableau de bord : interface plus compacte que le site public (texte de base 14 px). */
html:has(.admin) { font-size: 14px; }
/* html:has(.admin) couvre aussi les fenêtres (modales) affichées en dehors du cadre du tableau de bord. */
html:has(.admin) .btn { min-height: 40px; padding: 0 18px; font-size: .95rem; }
html:has(.admin) .btn-sm { min-height: 34px; padding: 0 13px; font-size: .88rem; gap: 6px; }
html:has(.admin) .icon-btn { width: 36px; height: 36px; }
html:has(.admin) [role='dialog'] h2 { font-size: 1.15rem; }
/* Couleur des graphiques (une seule série) : validée pour le contraste sur fond clair et sombre. */
.admin { --chart-1: #e0262b; }
html.theme-dark .admin { --chart-1: #ff4d52; }
.adm-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; }
.adm-toolbar .grow { flex: 1; }
.adm-grid { display: grid; gap: 16px; }
.adm-kpis { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 760px) { .adm-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1240px) { .adm-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.adm-two { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 1100px) { .adm-two { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.adm-card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px; min-width: 0; }
.adm-card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.adm-card-head h2 { font-size: 1rem; }
.adm-card-head p, .adm-card-head a { color: var(--muted); font-size: .86rem; }
.adm-card-head a:hover { color: var(--text); }
.adm-section { margin-top: 14px; }
.adm-empty { padding: 20px 10px; text-align: center; color: var(--muted); font-size: .95rem; }
.adm-table-wrap { position: relative; overflow-x: auto; margin: 0 -16px; padding: 0 16px; }
.adm-table { width: 100%; border-collapse: collapse; font-size: .88rem; }
.adm-table th {
  text-align: left; font-size: .76rem; font-weight: 700; letter-spacing: .03em; text-transform: uppercase;
  color: var(--muted); padding: 8px 10px; border-bottom: 1px solid var(--border); white-space: nowrap;
}
.adm-table td { padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
.adm-table tr:last-child td { border-bottom: 0; }
.adm-table .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.adm-table tbody tr:hover { background: var(--surface-2); }
.adm-table .clip { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.adm-sub { display: block; color: var(--muted); font-size: .8rem; margin-top: 2px; }
.adm-input { min-height: 38px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: .9rem; }
.adm-input:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 18%, transparent); }
.adm-search { position: relative; flex: 1 1 240px; max-width: 420px; }
.adm-search .adm-input { width: 100%; padding-left: 36px; }
.adm-search svg { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--muted); }
.adm-tag {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px;
  font-size: .75rem; font-weight: 700; white-space: nowrap; background: var(--surface-2); color: var(--muted);
}
.adm-tag.good { background: color-mix(in srgb, #1e8e4f 14%, transparent); color: #1b7f47; }
.adm-tag.bad { background: color-mix(in srgb, #c62828 13%, transparent); color: #b42323; }
.adm-tag.wait { background: color-mix(in srgb, #b26a00 14%, transparent); color: #9a5c00; }
.adm-tag.info { background: color-mix(in srgb, #3d5a80 14%, transparent); color: #3d5a80; }
html.theme-dark .adm-tag.good { color: #5ad08e; }
html.theme-dark .adm-tag.bad { color: #ff7b7b; }
html.theme-dark .adm-tag.wait { color: #f2b24c; }
html.theme-dark .adm-tag.info { color: #9db7dd; }
.adm-pager { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 14px; color: var(--muted); font-size: .88rem; }
.adm-pager div { display: flex; gap: 8px; }
.adm-cover { width: 34px; height: 46px; border-radius: 8px; object-fit: cover; background: var(--surface-2); flex-shrink: 0; }
.adm-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.adm-switch { position: relative; width: 38px; height: 22px; border-radius: 999px; border: 0; background: var(--surface-2); cursor: pointer; transition: background .2s; flex-shrink: 0; box-shadow: inset 0 0 0 1px var(--border); }
.adm-switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, .25); transition: transform .2s; }
.adm-switch[aria-checked='true'] { background: #1e8e4f; }
.adm-switch[aria-checked='true']::after { transform: translateX(16px); }
.adm-switch:disabled { opacity: .5; cursor: not-allowed; }
.adm-field { display: flex; flex-direction: column; gap: 6px; }
.adm-field label { font-size: .88rem; font-weight: 650; color: var(--muted); }
.adm-error { color: #c62828; font-size: .86rem; }
html.theme-dark .adm-error { color: #ff7b7b; }
.adm-select { appearance: none; padding-right: 34px; background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%); background-position: calc(100% - 18px) 50%, calc(100% - 13px) 50%; background-size: 5px 5px; background-repeat: no-repeat; }
</style>
