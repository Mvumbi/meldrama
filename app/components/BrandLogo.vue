<script setup lang="ts">
withDefaults(defineProps<{ size?: number; withName?: boolean }>(), { size: 40, withName: true })
</script>

<template>
  <span class="brand">
    <img src="/logo-128.webp" :width="size" :height="size" alt="" class="brand-logo" decoding="async">
    <span v-if="withName" class="brand-name">Mel<span>Drama</span></span>
  </span>
</template>

<style scoped>
.brand { display: inline-flex; align-items: center; gap: 10px; }
.brand-logo { object-fit: contain; }
.brand-name { font-weight: 850; font-size: 1.35rem; letter-spacing: -.02em; }
.brand-name span { background: var(--brand-gradient); -webkit-background-clip: text; background-clip: text; color: transparent; }
</style>
