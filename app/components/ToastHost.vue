<script setup lang="ts">
const { toasts } = useToast()
</script>

<template>
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="toast in toasts" :key="toast.id" class="toast" :class="toast.tone">{{ toast.message }}</div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed; z-index: 200; left: 50%; transform: translateX(-50%);
  bottom: calc(var(--bottom-nav-h) + 16px + env(safe-area-inset-bottom));
  display: flex; flex-direction: column; gap: 8px; width: min(92vw, 420px); pointer-events: none;
}
.toast {
  pointer-events: auto; padding: 12px 16px; border-radius: 14px; font-weight: 600; font-size: .92rem;
  background: var(--surface-2); color: var(--text); border: 1px solid var(--border); box-shadow: var(--shadow);
}
.toast.success { border-color: rgba(63, 185, 80, .45); }
.toast.error { border-color: rgba(224, 38, 43, .55); }
.toast-enter-active, .toast-leave-active { transition: all .25s var(--ease); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(12px); }
@media (min-width: 900px) { .toasts { bottom: 24px; } }
</style>
