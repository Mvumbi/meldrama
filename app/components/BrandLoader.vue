<!--
  Chargement aux couleurs de MelDrama : le logo au centre, un anneau dégradé qui tourne autour et une
  légère pulsation. Remplace les cercles de chargement génériques (pages, lecteur, paiement).
-->
<script setup lang="ts">
withDefaults(defineProps<{ size?: number; label?: string; light?: boolean }>(), { size: 72, label: '', light: false })
</script>

<template>
  <span class="brand-loader" :class="{ light }" role="status" :aria-label="label || 'Chargement'" :style="{ '--s': `${size}px` }">
    <span class="ring" aria-hidden="true" />
    <span class="glow" aria-hidden="true" />
    <img src="/logo-128.webp" alt="" class="logo" width="128" height="128" decoding="async">
    <span v-if="label" class="label">{{ label }}</span>
  </span>
</template>

<style scoped>
.brand-loader { position: relative; display: inline-grid; place-items: center; width: var(--s); height: var(--s); flex-shrink: 0; }
.ring {
  position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(from 0deg, transparent 0 35%, #ff9a3c 55%, var(--primary, #e0262b) 80%, transparent 82%);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - max(3px, var(--s) * .06)), #000 calc(100% - max(3px, var(--s) * .06) + 1px));
  mask: radial-gradient(farthest-side, transparent calc(100% - max(3px, var(--s) * .06)), #000 calc(100% - max(3px, var(--s) * .06) + 1px));
  animation: md-spin 1s linear infinite;
}
.glow { position: absolute; inset: 14%; border-radius: 50%; background: radial-gradient(circle, rgba(224, 38, 43, .35), transparent 70%); animation: md-glow 1.6s ease-in-out infinite; }
.logo { position: relative; width: 62%; height: 62%; object-fit: contain; animation: md-beat 1.6s ease-in-out infinite; filter: drop-shadow(0 4px 12px rgba(0, 0, 0, .25)); }
.label { position: absolute; top: calc(100% + 14px); white-space: nowrap; font-weight: 650; font-size: .92rem; color: var(--muted); }
.light .label { color: rgba(255, 255, 255, .85); }
@keyframes md-spin { to { transform: rotate(360deg); } }
@keyframes md-beat { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08); } }
@keyframes md-glow { 0%, 100% { opacity: .5; transform: scale(.9); } 50% { opacity: 1; transform: scale(1.1); } }
@media (prefers-reduced-motion: reduce) {
  .ring { animation-duration: 2.4s; }
  .logo, .glow { animation: none; }
}
</style>
