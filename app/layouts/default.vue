<template>
  <div class="layout">
    <AppSidebar />
    <AppHeader />
    <main id="contenu">
      <slot />
    </main>
    <AppFooter />
    <BottomNav />
    <ToastHost />
  </div>
</template>

<style scoped>
/* Ordinateur : le contenu laisse la place au menu latéral. */
@media (min-width: 900px) {
  .layout > main, .layout > :deep(.footer) { margin-left: var(--sidebar-w); }
}
</style>
