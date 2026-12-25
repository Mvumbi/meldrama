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

// Menu mobile : Échap ferme le tiroir, la page derrière ne défile pas quand il est ouvert.
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') open.value = false }
watch(open, (v) => { if (import.meta.client) document.documentElement.classList.toggle('adm-lock', v) })
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.documentElement.classList.remove('adm-lock')
})

async function logout() {
  await auth.logout()
  await navigateTo('/connexion')
}

useHead({ title: computed(() => `${current.value?.label || 'Administration'} · Admin`) })
useSeoMeta({ robots: 'noindex, nofollow' })
</script>

<template>
  <div class="admin" :class="{ 'menu-open': open }">
    <aside id="adm-menu" class="side" aria-label="Menu d'administration">
      <div class="side-head">
        <NuxtLink to="/admin" class="brand-link" aria-label="Tableau de bord">
          <BrandLogo :size="34" />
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
          <AppIcon :name="p.icon" :size="21" />
          <span>{{ p.label }}</span>
        </NuxtLink>
      </nav>

      <div class="side-foot">
        <NuxtLink to="/" class="side-link subtle"><AppIcon name="external" :size="19" /><span>Voir le site</span></NuxtLink>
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
        <button type="button" class="icon-btn burger" aria-label="Ouvrir le menu" aria-controls="adm-menu" :aria-expanded="open" @click="open = true">
          <AppIcon name="menu" :size="20" />
        </button>
        <h1 class="top-title">{{ current?.label || 'Administration' }}</h1>
        <div class="top-actions">
          <AdminSearch />
          <AdminNotifications />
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
.admin { --side-w: 260px; min-height: 100dvh; display: flex; background: var(--bg); }
.side {
  position: fixed; inset: 0 auto 0 0; z-index: 60; width: min(300px, 86vw); display: flex; flex-direction: column;
  background: var(--surface); border-right: 1px solid var(--border);
  padding: max(14px, env(safe-area-inset-top)) 12px max(14px, env(safe-area-inset-bottom));
  transform: translateX(-100%); transition: transform .25s var(--ease); overscroll-behavior: contain;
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
.side-nav { display: flex; flex-direction: column; gap: 4px; flex: 1; overflow-y: auto; }
.side-link {
  position: relative; display: flex; align-items: center; gap: 13px; min-height: 46px; padding: 0 14px; border-radius: 12px;
  color: var(--muted); font-weight: 650; font-size: 1.02rem; transition: background .15s, color .15s;
}
.side-link:hover { background: var(--surface-2); color: var(--text); }
.side-link.active { background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary); font-weight: 750; }
/* Trait rouge à gauche du lien actif */
.side-link.active::before {
  content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 3px; border-radius: 0 3px 3px 0;
  background: var(--brand-gradient);
}
.side-link.subtle { min-height: 42px; font-size: .95rem; }
.side-foot { display: flex; flex-direction: column; gap: 10px; padding-top: 14px; border-top: 1px solid var(--border); }
.me { display: flex; align-items: center; gap: 10px; padding: 4px 4px 0; }
.avatar {
  flex-shrink: 0; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center;
  background: var(--brand-gradient); color: #fff; font-weight: 800; font-size: .85rem;
}
.me-text { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
.me-text b { font-size: .96rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.me-text small { color: var(--muted); font-size: .8rem; }

.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.topbar {
  position: sticky; top: 0; z-index: 40; display: flex; align-items: center; gap: 10px; height: clamp(54px, 4.2vw, 60px);
  padding: 0 clamp(14px, 3vw, 32px); background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(12px); border-bottom: 1px solid var(--border);
}
.top-actions { display: flex; align-items: center; gap: 6px; }
.top-title { font-size: 1.12rem; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.content { padding: clamp(14px, 2.4vw, 30px); max-width: 1520px; width: 100%; margin: 0 auto; }

/* Mobile et tablette : liens plus grands (doigt), titre de page bien lisible. */
@media (max-width: 1023px) {
  .side-link { min-height: 50px; font-size: 1.05rem; }
  .side-link.subtle { min-height: 46px; }
  .topbar { height: 54px; }
}

/* Écrans d'ordinateur peu hauts : menu un peu plus compact pour tout voir sans défiler. */
@media (min-width: 1024px) and (max-height: 760px) {
  .side-link { min-height: 40px; font-size: .97rem; }
  .side-nav { gap: 2px; }
}

@media (min-width: 1024px) {
  .side { width: var(--side-w); transform: none; }
  .scrim, .burger, .close-menu { display: none; }
  .main { margin-left: var(--side-w); }
}
</style>

<!-- Styles partagés des pages du tableau de bord -->
<style>
/* Tableau de bord : texte de base fluide, de 13,5 px (petit téléphone) à 15 px (grand écran).
   Boutons, champs, tableaux et cartes sont en rem : ils suivent la même échelle. */
html:has(.admin) { font-size: clamp(13.5px, 12.4px + 0.2vw, 15px); }
/* html:has(.admin) couvre aussi les fenêtres (modales) affichées en dehors du cadre du tableau de bord. */
html:has(.admin) .btn { min-height: 2.85rem; padding: 0 1.25rem; font-size: .96rem; }
html:has(.admin) .btn-sm { min-height: 2.45rem; padding: 0 .95rem; font-size: .9rem; gap: 6px; }
html:has(.admin) .icon-btn { width: 2.6rem; height: 2.6rem; }
html:has(.admin) [role='dialog'] h2 { font-size: 1.18rem; }
html.adm-lock { overflow: hidden; }

/* Barres de filtres sur petit écran : recherche pleine largeur, listes deux par ligne, boutons qui s'étirent. */
/* Très petits écrans : boutons un peu plus serrés. */
@media (max-width: 380px) {
  html:has(.admin) .btn { padding: 0 1rem; }
  html:has(.admin) .btn-sm { padding: 0 .75rem; }
}

/* Barres de filtres jusqu'à la tablette : recherche pleine largeur, listes deux par ligne. */
@media (max-width: 900px) {
  .adm-toolbar { gap: 8px; }
  .adm-toolbar > .adm-search, .adm-toolbar > .grow { flex: 1 1 100%; }
  .adm-toolbar > select, .adm-toolbar > .adm-select { flex: 1 1 calc(50% - 8px); max-width: none; min-width: 0; }
  .adm-toolbar > .period-wrap { flex: 1 1 100%; }
  .adm-toolbar > .btn, .adm-toolbar > a.btn { flex: 1 1 auto; justify-content: center; }
  .adm-toolbar > .period { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
}

/* Tableaux du tableau de bord : sur petit écran, chaque ligne devient une carte lisible.
   La cellule « principale » occupe toute la largeur en haut, les autres s'affichent avec leur libellé.
   Appliqué jusqu'à la tablette en portrait, pour ne jamais devoir faire défiler un tableau de côté. */
@media (max-width: 900px) {
  .adm-table-wrap:has(.adm-table.cards) { margin: 0; padding: 0; overflow: visible; }
  .adm-table.cards, .adm-table.cards tbody, .adm-table.cards td { display: block; width: 100%; }
  .adm-table.cards thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .adm-table.cards tbody { display: grid; gap: 10px; }
  .adm-table.cards tbody tr {
    position: relative; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px;
    padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface);
  }
  .adm-table.cards tbody tr:hover { background: var(--surface); }
  .adm-table.cards tbody tr.clickable:active { background: var(--surface-2); }
  .adm-table.cards td { padding: 0; border: 0; min-width: 0; text-align: left; white-space: normal; overflow-wrap: anywhere; }
  .adm-table.cards td.num { text-align: left; }
  .adm-table.cards td[data-label]::before {
    content: attr(data-label); display: block; margin-bottom: 2px;
    font-size: .72rem; font-weight: 650; letter-spacing: .04em; text-transform: uppercase; color: var(--muted);
  }
  .adm-table.cards .clip { max-width: none; white-space: normal; }
  .adm-table.cards .nowrap { white-space: normal; }
  .adm-table.cards td.cell-main { grid-column: 1 / -1; order: -2; font-size: .98rem; padding-right: 36px; }
  .adm-table.cards td.cell-main .adm-input { flex: 1 1 auto; width: auto; min-width: 0; }

  .adm-table.cards td.cell-main .adm-sub { white-space: normal; }
  .adm-table.cards td.cell-amount { order: -1; }
  .adm-table.cards td.cell-amount b { font-size: 1.05rem; }
  .adm-table.cards td.cell-wide { grid-column: 1 / -1; }
  .adm-table.cards td.cell-actions { grid-column: 1 / -1; order: 10; padding-top: 10px; border-top: 1px solid var(--border); }
  .adm-table.cards td.cell-actions > .btn { width: 100%; justify-content: center; }
  .adm-table.cards td.cell-corner { position: absolute; top: 8px; right: 8px; width: auto; }
  .adm-table.cards td.cell-hide { display: none; }
  .adm-table.cards td:empty { display: none; }
}

/* Couleur des graphiques (une seule série) : validée pour le contraste sur fond clair et sombre. */
.admin { --chart-1: #e0262b; }
html.theme-dark .admin { --chart-1: #ff4d52; }
.adm-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; }
/* Filtres : les listes partagent la largeur et passent à la ligne proprement, sans jamais déborder. */
.adm-toolbar > .adm-search { flex: 2 1 260px; }
.adm-toolbar > select, .adm-toolbar > .adm-select { flex: 1 1 170px; min-width: 0; text-overflow: ellipsis; }
@media (min-width: 901px) { .adm-toolbar > select, .adm-toolbar > .adm-select { max-width: 260px; } }
.adm-toolbar > .check { display: inline-flex; align-items: center; gap: 8px; min-height: 2.8rem; }
.adm-toolbar .grow { flex: 1; }
.adm-grid { display: grid; gap: clamp(12px, 1.4vw, 18px); }
.adm-kpis { display: grid; gap: clamp(10px, 1.2vw, 14px); grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 760px) { .adm-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1240px) { .adm-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.adm-two { display: grid; gap: clamp(12px, 1.4vw, 18px); grid-template-columns: minmax(0, 1fr); }
@media (min-width: 1100px) { .adm-two { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.adm-card {
  --card-pad: clamp(14px, 1.5vw, 18px);
  background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: var(--card-pad); min-width: 0;
}
/* Rien ne dépasse d'une carte : textes longs coupés proprement, médias et champs limités à la carte. */
.adm-card { overflow-wrap: break-word; }
.adm-card :is(img, svg, video, canvas, iframe) { max-width: 100%; }
.adm-card :is(input, select, textarea) { max-width: 100%; }
.adm-card :is(pre, code) { white-space: pre-wrap; word-break: break-word; }
.adm-card > * { min-width: 0; }
.adm-card-head > * { min-width: 0; }
.adm-card-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 12px; margin-bottom: 12px; }
.adm-card-head h2 { font-size: 1.06rem; }
.adm-card-head p, .adm-card-head a { color: var(--muted); font-size: .88rem; }
.adm-card-head a:hover { color: var(--text); }
.adm-section { margin-top: 16px; }
.adm-empty { padding: 22px 10px; text-align: center; color: var(--muted); font-size: .96rem; }
.adm-table-wrap { position: relative; overflow-x: auto; margin: 0 calc(-1 * var(--card-pad, 16px)); padding: 0 var(--card-pad, 16px); }
.adm-table { width: 100%; border-collapse: collapse; font-size: .92rem; }
.adm-table th {
  text-align: left; font-size: .78rem; font-weight: 700; letter-spacing: .03em; text-transform: uppercase;
  color: var(--muted); padding: .65rem .75rem; border-bottom: 1px solid var(--border); white-space: nowrap;
}
.adm-table td { padding: .7rem .75rem; border-bottom: 1px solid var(--border); vertical-align: middle; }
.adm-table tr:last-child td { border-bottom: 0; }
.adm-table .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.adm-table tbody tr:hover { background: var(--surface-2); }
.adm-table .clip { max-width: clamp(160px, 22vw, 280px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.adm-sub { display: block; color: var(--muted); font-size: .84rem; margin-top: 2px; }
.adm-input { min-height: 2.8rem; padding: 0 .9rem; border-radius: 11px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: .94rem; max-width: 100%; }
.adm-input:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 18%, transparent); }
.adm-search { position: relative; flex: 1 1 240px; max-width: 440px; }
.adm-search .adm-input { width: 100%; padding-left: 2.5rem; }
.adm-search svg { position: absolute; left: .8rem; top: 50%; transform: translateY(-50%); color: var(--muted); }
.adm-tag {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px;
  font-size: .78rem; font-weight: 700; white-space: nowrap; background: var(--surface-2); color: var(--muted);
}
.adm-tag.good { background: color-mix(in srgb, #1e8e4f 14%, transparent); color: #1b7f47; }
.adm-tag.bad { background: color-mix(in srgb, #c62828 13%, transparent); color: #b42323; }
.adm-tag.wait { background: color-mix(in srgb, #b26a00 14%, transparent); color: #9a5c00; }
.adm-tag.info { background: color-mix(in srgb, #3d5a80 14%, transparent); color: #3d5a80; }
html.theme-dark .adm-tag.good { color: #5ad08e; }
html.theme-dark .adm-tag.bad { color: #ff7b7b; }
html.theme-dark .adm-tag.wait { color: #f2b24c; }
html.theme-dark .adm-tag.info { color: #9db7dd; }
.adm-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-top: 14px; color: var(--muted); font-size: .9rem; }
.adm-pager div { display: flex; gap: 8px; }
.adm-cover { width: 36px; height: 48px; border-radius: 8px; object-fit: cover; background: var(--surface-2); flex-shrink: 0; }
.adm-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.adm-switch { position: relative; width: 40px; height: 23px; border-radius: 999px; border: 0; background: var(--surface-2); cursor: pointer; transition: background .2s; flex-shrink: 0; box-shadow: inset 0 0 0 1px var(--border); }
.adm-switch::after { content: ''; position: absolute; top: 3px; left: 3px; width: 17px; height: 17px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, .25); transition: transform .2s; }
.adm-switch[aria-checked='true'] { background: #1e8e4f; }
.adm-switch[aria-checked='true']::after { transform: translateX(17px); }
.adm-switch:disabled { opacity: .5; cursor: not-allowed; }
.adm-field { display: flex; flex-direction: column; gap: 6px; }
.adm-field label { font-size: .9rem; font-weight: 650; color: var(--muted); }
.adm-error { color: #c62828; font-size: .88rem; }
html.theme-dark .adm-error { color: #ff7b7b; }
.adm-select { appearance: none; padding-right: 34px; background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%); background-position: calc(100% - 18px) 50%, calc(100% - 13px) 50%; background-size: 5px 5px; background-repeat: no-repeat; }
/* Très petits écrans : un filtre par ligne (placé en dernier pour primer sur les règles tablette). */
@media (max-width: 380px) {
  .adm-toolbar > select, .adm-toolbar > .adm-select { flex-basis: 100%; }
}
</style>
