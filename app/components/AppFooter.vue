<script setup lang="ts">
const config = useRuntimeConfig()
const year = new Date().getFullYear()
</script>

<template>
  <!-- Pied de page sur une seule ligne (il passe à la ligne seulement sur petit écran). -->
  <footer class="footer">
    <div class="container line">
      <span class="copy">© {{ year }} MelDrama</span>
      <nav aria-label="Liens utiles">
        <NuxtLink to="/explorer">Explorer</NuxtLink>
        <NuxtLink to="/premium">Premium</NuxtLink>
        <NuxtLink to="/application">Application</NuxtLink>
        <a :href="`mailto:${config.public.contactEmail}`">Contact</a>
        <NuxtLink to="/confidentialite">Confidentialité</NuxtLink>
        <NuxtLink to="/conditions">Conditions</NuxtLink>
        <a v-if="config.public.facebookUrl" :href="config.public.facebookUrl" target="_blank" rel="noopener noreferrer">Facebook</a>
        <a v-if="config.public.tiktokUrl" :href="config.public.tiktokUrl" target="_blank" rel="noopener noreferrer">TikTok</a>
        <a v-if="config.public.instagramUrl" :href="config.public.instagramUrl" target="_blank" rel="noopener noreferrer">Instagram</a>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.footer { margin-top: 40px; padding: 18px 0 calc(var(--bottom-nav-h) + 18px); border-top: 1px solid var(--border); }
.line { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 20px; font-size: .88rem; }
.copy { color: var(--faint); font-weight: 600; }
nav { display: flex; flex-wrap: wrap; gap: 6px 18px; }
nav a { color: var(--muted); font-weight: 600; }
nav a:hover { color: var(--text); }
@media (max-width: 560px) { .line { justify-content: center; text-align: center; } nav { justify-content: center; } }
/* Petits écrans : pas de pied de page (la barre du bas suffit). */
@media (max-width: 899px) { .footer { display: none; } }
@media (min-width: 900px) { .footer { padding-bottom: 18px; } }
</style>
