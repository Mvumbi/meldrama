<script setup lang="ts">
const config = useRuntimeConfig()
const year = new Date().getFullYear()
</script>

<template>
  <footer class="footer">
    <div class="container cols">
      <div class="brand-col">
        <BrandLogo :size="36" />
        <p class="faint">Des séries courtes et intenses, à regarder partout. Les 2 premiers épisodes de chaque série sont gratuits.</p>
        <div class="app-box">
          <NuxtLink to="/application" class="app-title"><AppIcon name="phone" :size="18" /> Télécharge l’application</NuxtLink>
          <StoreButtons size="sm" />
        </div>
      </div>
      <nav aria-label="Découvrir">
        <h3>Découvrir</h3>
        <NuxtLink to="/">Accueil</NuxtLink>
        <NuxtLink to="/explorer">Explorer</NuxtLink>
        <NuxtLink to="/premium">Premium</NuxtLink>
        <NuxtLink to="/ma-liste">Ma liste</NuxtLink>
        <NuxtLink to="/application">Application mobile</NuxtLink>
      </nav>
      <nav aria-label="Mon compte">
        <h3>Mon compte</h3>
        <NuxtLink to="/profil">Profil</NuxtLink>
        <NuxtLink to="/connexion">Connexion</NuxtLink>
        <NuxtLink to="/inscription">Créer un compte</NuxtLink>
        <NuxtLink to="/mot-de-passe-oublie">Mot de passe oublié</NuxtLink>
      </nav>
      <nav aria-label="Contact" class="contact">
        <h3>Contact</h3>
        <a :href="`mailto:${config.public.contactEmail}`">{{ config.public.contactEmail }}</a>
        <a v-if="config.public.facebookUrl" :href="config.public.facebookUrl" target="_blank" rel="noopener noreferrer">Facebook</a>
        <a v-if="config.public.tiktokUrl" :href="config.public.tiktokUrl" target="_blank" rel="noopener noreferrer">TikTok</a>
      </nav>
    </div>
    <div class="container bottom faint">© {{ year }} MelDrama. Tous droits réservés.</div>
  </footer>
</template>

<style scoped>
.footer { margin-top: 48px; padding: 40px 0 calc(var(--bottom-nav-h) + 28px); background: var(--bg-soft); border-top: 1px solid var(--border); }
.cols { display: grid; gap: 28px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
/* Sur mobile, le contact prend toute la largeur : l'adresse email tient sur une ligne. */
.contact { grid-column: 1 / -1; }
.brand-col { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 12px; max-width: 420px; }
.app-box { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; }
.app-title { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; font-size: 1rem; color: var(--text); }
.app-title:hover { color: var(--primary); }
nav { display: flex; flex-direction: column; gap: 10px; }
nav h3 { font-size: 1.1rem; margin-bottom: 4px; }
nav a { color: var(--muted); font-size: 1rem; overflow-wrap: break-word; min-width: 0; }
nav a:hover { color: var(--text); }
.bottom { margin-top: 32px; padding-top: 20px; border-top: 1px solid var(--border); font-size: .82rem; text-align: center; }
@media (min-width: 640px) {
  .cols { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .contact { grid-column: auto; }
}
@media (min-width: 1100px) {
  .cols { grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr)); }
  .brand-col { grid-column: auto; }
}
@media (min-width: 900px) { .footer { padding-bottom: 28px; } }
</style>
