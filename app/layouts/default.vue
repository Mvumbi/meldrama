<template>
  <div class="layout">
    <AppHeader />
    <main id="contenu">
      <slot />
    </main>
    <AppFooter />
    <BottomNav />
    <ToastHost />
  </div>
</template>
