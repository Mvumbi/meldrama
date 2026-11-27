<!--
  Mise en page des pages de connexion, d'inscription et de mot de passe oublié :
  pas d'en-tête, pas de pied de page, pas de menu du bas. Uniquement le formulaire.
-->
<template>
  <div class="auth-layout">
    <div class="auth-bg" aria-hidden="true" />
    <NuxtLink to="/" class="back" aria-label="Retour à l’accueil">
      <AppIcon name="chevron-left" :size="18" />
      <span>Accueil</span>
    </NuxtLink>
    <main id="contenu" class="auth-main">
      <slot />
    </main>
    <ToastHost />
  </div>
</template>

<style scoped>
.auth-layout { position: relative; min-height: 100dvh; display: flex; flex-direction: column; overflow-x: hidden; }
.auth-bg {
  position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background:
    radial-gradient(60% 45% at 50% 0%, rgba(224, 38, 43, .18), transparent 70%),
    radial-gradient(40% 35% at 100% 100%, rgba(255, 138, 0, .08), transparent 70%);
}
.back {
  position: absolute; top: max(14px, env(safe-area-inset-top)); left: 14px; z-index: 2;
  display: inline-flex; align-items: center; gap: 4px; padding: 8px 14px 8px 10px; border-radius: 999px;
  font-size: .9rem; font-weight: 600; color: var(--muted);
  background: color-mix(in srgb, var(--surface) 80%, transparent); border: 1px solid var(--border);
  transition: color .18s, border-color .18s;
}
.back:hover { color: var(--text); border-color: var(--text); }
.auth-main {
  flex: 1; display: flex; align-items: center; justify-content: center;
  padding: 72px 16px max(28px, env(safe-area-inset-bottom));
}
</style>
