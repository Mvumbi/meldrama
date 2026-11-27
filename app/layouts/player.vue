<template>
  <div class="player-layout">
    <slot />
    <ToastHost />
  </div>
</template>

<style scoped>
.player-layout { min-height: 100dvh; background: #000; color: #fff; }
</style>
